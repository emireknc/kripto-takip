"""Shadow model: learns price ranges every night and is compared with the site's own method.

Every night the newest model is also written to model.json. The site's server uses
it for live estimates that are stored but not shown, and the site itself uses a
horizon only while its latest verdict here is a pass. For each finished day both sides learn only from
candles that closed before that day and then estimate the 80% range after each of
its 24 hours. A day is scored once the longest horizon is over.

    python lab/shadow.py nightly <record folder>
    python lab/shadow.py backtest <output folder> [days]

The model, its settings and the rule for a verdict were fixed on 2026-12-29.
Changing any of them means a new VERSION and a new START.
"""

import csv
import io
import json
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
# The address behind data.binance.vision, Binance's public archive.
ARCHIVE = "https://s3-ap-northeast-1.amazonaws.com/data.binance.vision/data/futures/um"
TSX = "tsx@4.23.16"
COINS = ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "ADA", "AVAX"]

VERSION = "lgb-1"
START = pd.Timestamp("2026-12-30")
YEARS = 3
HOUR = pd.Timedelta(hours=1)
DAY = pd.Timedelta(days=1)
COVERAGE = 0.8
CALIBRATE = 8500  # latest hours of a coin that set the width of its range
WARMUP = 500
SETTINGS = dict(
    objective="regression", learning_rate=0.03, num_leaves=15, min_data_in_leaf=400, feature_fraction=0.7,
    bagging_fraction=0.7, bagging_freq=1, lambda_l2=10, seed=1, deterministic=True, force_row_wise=True, verbose=-1,
)
TREES = 200

# A verdict at 60 days and then every 30: looking daily would let luck pass sooner or later.
RULE = dict(first=60, every=30, gain=0.01, held=(0.78, 0.82), coins=6)
# Most days caught up in one run after an interruption.
CATCH_UP = 14


# Candles

def fetch(path: str) -> pd.DataFrame | None:
    """One archive file, or None when Binance has not published it."""
    for attempt in range(4):
        try:
            with urllib.request.urlopen(f"{ARCHIVE}/{path}", timeout=30) as reply:
                archive = zipfile.ZipFile(io.BytesIO(reply.read()))
            return pd.read_csv(archive.open(archive.namelist()[0]))
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            if attempt == 3:
                raise
        except (urllib.error.URLError, TimeoutError, ConnectionError):
            if attempt == 3:
                raise
    return None


def download(coin: str, first: pd.Timestamp, today: pd.Timestamp) -> pd.DataFrame:
    """Hourly futures candles by opening time, without gaps."""
    pair = f"{coin}USDT"
    parts = []
    for month in pd.date_range(first.replace(day=1), today, freq="MS"):
        end = month + pd.offsets.MonthEnd(1)
        whole = fetch(f"monthly/klines/{pair}/1h/{pair}-1h-{month:%Y-%m}.zip") if end < today else None
        if whole is not None:
            parts.append(whole)
            continue
        # The monthly file comes a few days late.
        for day in pd.date_range(month, min(end, today - DAY)):
            part = fetch(f"daily/klines/{pair}/1h/{pair}-1h-{day:%Y-%m-%d}.zip")
            if part is None:
                break
            parts.append(part)
    k = pd.concat(parts).drop_duplicates("open_time").sort_values("open_time")
    k.index = pd.to_datetime(k.open_time, unit="ms")
    if not (np.diff(k.index) == np.timedelta64(1, "h")).all():
        raise ValueError(f"{coin}: candles are missing in the archive")
    return k[["open", "high", "low", "close", "volume", "quote_volume", "count", "taker_buy_volume"]].astype(float)


# The model

def flags(close: pd.DatetimeIndex, h: int, releases: list[dict]) -> np.ndarray:
    """Whether a US figure of each kind is released within the next h hours."""
    out = []
    for kind in ("cpi", "jobs", "fomc"):
        times = np.array([r["time"] for r in releases if r["kind"] == kind], dtype="datetime64[ms]")
        start = close.to_numpy().astype("datetime64[ms]")
        out.append(np.searchsorted(times, start) < np.searchsorted(times, start + np.timedelta64(h, "h")))
    return np.column_stack(out)


def features(k: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """What is known at the close of each candle: for the linear part, and extra for the trees."""
    logs = np.log(k.close)
    square = logs.diff().fillna(0) ** 2
    before = k.close.shift()
    true_range = np.maximum(k.high - k.low, np.maximum((k.high - before).abs(), (k.low - before).abs()))
    size = lambda s, n: 0.5 * np.log(s.rolling(n).mean().clip(lower=0) + 1e-12)
    busy = lambda s: np.log((s.rolling(6).mean() + 1) / (s.rolling(480).mean() + 1))
    base = pd.DataFrame({"atr": np.log(true_range.ewm(alpha=1 / 14, adjust=False).mean() / k.close + 1e-9)})
    for n in (6, 24, 96, 480):
        base[f"size{n}"] = size(square, n)
    more = pd.DataFrame({
        "highlow": size(np.log(k.high / k.low) ** 2, 12), "size168": size(square, 168),
        "volume": busy(k.quote_volume), "trades": busy(k["count"]),
        "buyers": k.taker_buy_volume.rolling(6).sum() / k.volume.rolling(6).sum().clip(lower=1e-9),
    })
    for n in (4, 24, 168):
        more[f"move{n}"] = logs.diff(n)
    close = k.index + HOUR
    more["hour"], more["weekday"] = close.hour, close.dayofweek
    return base, more


def table(k: pd.DataFrame, h: int, releases: list[dict]) -> dict:
    """Inputs and outcomes per candle. Outcomes that are not known yet are NaN."""
    base, more = features(k)
    close = k.index + HOUR
    middle = close + pd.Timedelta(hours=h / 2)
    angle = (middle.hour + middle.minute / 60) / 24 * 2 * np.pi
    clock = np.column_stack([np.sin(angle), np.cos(angle), np.sin(2 * angle), np.cos(2 * angle), middle.dayofweek >= 5])
    event = flags(close, h, releases)
    total = (np.log(k.close).diff().fillna(0) ** 2).cumsum()
    use = slice(WARMUP, None)
    return {
        "close": close[use],
        "linear": np.column_stack([base, clock, event, np.ones(len(k))]).astype(float)[use],
        "trees": np.column_stack([base, more, clock, event]).astype(float)[use],
        "size": (0.5 * np.log(((total.shift(-h) - total) / h).clip(lower=0) + 1e-12)).to_numpy()[use],
        "move": (k.close.shift(-h) / k.close - 1).to_numpy()[use],
    }


class Model:
    """Learns from all coins together, only from outcomes known when `day` starts."""

    def __init__(self, tables: dict[str, dict], h: int, day: pd.Timestamp):
        known = {}
        for coin, t in tables.items():
            ends = t["close"] + h * HOUR
            known[coin] = np.flatnonzero((ends <= day) & (t["close"] > day - pd.DateOffset(years=YEARS)))
        part = lambda name, step=1: np.concatenate([tables[c][name][i[::step]] for c, i in known.items()])
        x, y = part("linear"), part("size")
        self.tables = tables
        self.weights = np.linalg.solve(x.T @ x + np.eye(x.shape[1]), x.T @ y)
        # The trees learn what the linear part leaves over.
        left = part("size", 2) - part("linear", 2) @ self.weights
        self.trees = lgb.train(SETTINGS, lgb.Dataset(part("trees", 2), left), TREES)
        self.edges = {}
        for coin, i in known.items():
            i = i[-CALIBRATE:]
            moves = tables[coin]["move"][i] / self.size(coin, i)
            self.edges[coin] = np.quantile(moves, [(1 - COVERAGE) / 2, (1 + COVERAGE) / 2])

    def size(self, coin: str, i: np.ndarray) -> np.ndarray:
        t = self.tables[coin]
        return np.exp(t["linear"][i] @ self.weights + self.trees.predict(t["trees"][i]))

    def ranges(self, coin: str, i: np.ndarray) -> np.ndarray:
        return 1 + np.outer(self.size(coin, i), self.edges[coin])

    def export(self) -> dict:
        """What src/lib/shadow.ts needs to repeat the estimate. A tree is a leaf value or [input, limit, below, above]."""

        def node(n: dict):
            if "leaf_value" in n:
                return n["leaf_value"]
            if n["decision_type"] != "<=":
                raise ValueError("unknown kind of tree")
            return [n["split_feature"], n["threshold"], node(n["left_child"]), node(n["right_child"])]

        return {
            "weights": self.weights.tolist(),
            "trees": [node(t["tree_structure"]) for t in self.trees.dump_model()["tree_info"]],
            "edges": {f"{coin}USDT": e.tolist() for coin, e in self.edges.items()},
        }


# Comparison

def champion(candles: dict[str, pd.DataFrame], first: pd.Timestamp, last: pd.Timestamp) -> tuple[dict, dict]:
    """The site's own ranges by coin, horizon and closing time."""
    ms = lambda t: str(int(t.timestamp() * 1000))

    def run(coin: str) -> dict:
        with tempfile.TemporaryDirectory() as folder:
            source, target = Path(folder, "in.json"), Path(folder, "out.json")
            k = candles[coin]
            times = k.index.to_numpy().astype("datetime64[ms]").astype("int64")
            source.write_text(json.dumps(np.column_stack([times, k[["open", "high", "low", "close", "volume"]]]).tolist()))
            command = ["npx", "--yes", TSX, "--tsconfig", "tsconfig.json", "lab/champion.ts", str(source), str(target), ms(first), ms(last)]
            subprocess.run(command, cwd=ROOT, check=True)
            return json.loads(target.read_text())

    # The first call installs tsx, so it goes alone.
    head, *rest = candles
    results = {head: run(head)}
    with ThreadPoolExecutor(4) as pool:
        results.update(zip(rest, pool.map(run, rest)))
    info = results[head]
    rows = {coin: {(int(t), int(h)): (low, high) for t, h, low, high in r["rows"]} for coin, r in results.items()}
    return rows, info


def interval_error(end: np.ndarray, ranges: np.ndarray) -> np.ndarray:
    """Width of the range plus a penalty for missing it (interval score); lower is better."""
    low, high = ranges.T
    penalty = 2 / (1 - COVERAGE)
    return (high - low) + penalty * np.maximum(low - end, 0) + penalty * np.maximum(end - high, 0)


def compare(candles: dict[str, pd.DataFrame], first: pd.Timestamp, last: pd.Timestamp, relearn: int = 1) -> list[dict]:
    """One row per day, coin and horizon. `relearn`: days between two lessons of the shadow model."""
    site, info = champion(candles, first, last)
    rows = []
    for h in info["horizons"]:
        tables = {coin: table(k, h, info["releases"]) for coin, k in candles.items()}
        model = None
        for n, day in enumerate(pd.date_range(first, last)):
            if n % relearn == 0:
                model = Model(tables, h, day)
            for coin, t in tables.items():
                i = np.flatnonzero((t["close"] >= day) & (t["close"] < day + DAY))
                end = 1 + t["move"][i]
                if len(i) != 24 or np.isnan(end).any():
                    raise ValueError(f"{coin} {day:%Y-%m-%d}: the day is not complete")
                keys = t["close"][i].to_numpy().astype("datetime64[ms]").astype("int64")
                pair = {"site": np.array([site[coin][int(k), h] for k in keys]), "shadow": model.ranges(coin, i)}
                row = {"day": f"{day:%Y-%m-%d}", "coin": coin, "hours": h, "version": VERSION}
                for name, ranges in pair.items():
                    row[f"{name}_error"] = round(float(interval_error(end, ranges).sum()), 8)
                    row[f"{name}_held"] = int(((end >= ranges[:, 0]) & (end <= ranges[:, 1])).sum())
                rows.append(row)
    return rows


def judge(scores: pd.DataFrame) -> list[dict]:
    """Result per horizon. The range of the gain comes from drawing whole weeks, because hours and coins move together."""
    out = []
    for h, part in scores.groupby("hours"):
        weeks = pd.to_datetime(part.day).dt.to_period("W")
        site = part.pivot_table(index=weeks, columns="coin", values="site_error", aggfunc="sum")
        shadow = part.pivot_table(index=weeks, columns="coin", values="shadow_error", aggfunc="sum")
        gain = 1 - shadow.sum() / site.sum()
        draw = np.random.default_rng(1).integers(0, len(site), (2000, len(site)))
        drawn = 1 - (shadow.to_numpy()[draw].sum(1) / site.to_numpy()[draw].sum(1)).mean(1)
        low, high = np.quantile(drawn, [0.025, 0.975])
        n = 24 * len(part)
        held = part.shadow_held.sum() / n
        passed = gain.mean() >= RULE["gain"] and low > 0 and RULE["held"][0] <= held <= RULE["held"][1] and (gain > 0).sum() >= RULE["coins"]
        out.append(dict(hours=int(h), gain=gain.mean(), low=low, high=high, better=int((gain > 0).sum()),
                        held=held, site_held=part.site_held.sum() / n, passed=bool(passed)))
    return out


def checkpoint(days: int) -> int:
    """Days counted in the latest verdict; 0 before the first."""
    return 0 if days < RULE["first"] else days - (days - RULE["first"]) % RULE["every"]


def exam(scores: pd.DataFrame) -> dict:
    """The latest verdict, which the site follows: only horizons that passed are used there."""
    days = sorted(scores.day.unique()) if len(scores) else []
    counted = checkpoint(len(days))
    results = judge(scores[scores.day.isin(days[:counted])]) if counted else []
    return {
        "days": len(days), "counted": counted, "first": RULE["first"], "every": RULE["every"],
        "results": [{k: v[k] if k in ("hours", "better", "passed") else round(float(v[k]), 5) for k in v} for v in results],
    }


def publish(candles: dict[str, pd.DataFrame], scores: pd.DataFrame, file: Path) -> None:
    """Writes the newest model for the live estimates."""
    _, info = champion({"BTC": candles["BTC"]}, *[candles["BTC"].index[-1].normalize() - DAY] * 2)
    newest = min(k.index[-1] for k in candles.values()) + HOUR
    horizons = {}
    for h in info["horizons"]:
        horizons[h] = Model({c: table(k, h, info["releases"]) for c, k in candles.items()}, h, newest).export()
    data = {"version": VERSION, "trainedTo": int(newest.timestamp()) * 1000, "exam": exam(scores), "horizons": horizons}
    file.write_text(json.dumps(data, separators=(",", ":")))


def number(value: float, digits: int = 1) -> str:
    return f"{value * 100:.{digits}f}".replace(".", ",").replace("-", "−")


def report(scores: pd.DataFrame, backtest: bool = False) -> str:
    """Turkish summary shown on the record branch."""
    days = sorted(scores.day.unique()) if len(scores) else []
    lines = ["# Gölge model karnesi" if not backtest else "# Gölge model: geçmiş veride deneme", ""]
    lines += ["Gölge model fiyatın yönünü değil, **ne kadar oynayabileceğini** tahmin eder. Sitenin bugünkü yöntemiyle karşılaştırılır. Site bir süreyi ancak karar “Geçti” olunca kullanır; sonraki kararda kalırsa eski yönteme döner.", ""]
    if not days:
        return "\n".join(lines + [f"Henüz sonuç yok. İlk gün {START:%d.%m.%Y}; sonucu yaklaşık üç gün sonra gelir.", ""])
    lines += [f"{len(days)} gün, {pd.Timestamp(days[0]):%d.%m.%Y} – {pd.Timestamp(days[-1]):%d.%m.%Y}. Sürüm: `{VERSION}`.", ""]
    counted = len(days) if backtest else checkpoint(len(days))
    verdicts = {v["hours"]: v["passed"] for v in judge(scores[scores.day.isin(days[:counted])])} if counted else {}
    lines += ["| Süre | Hata ne kadar azaldı? (tahmini) | Şans payı (%95) | Daha iyi olduğu coin | Aralık tuttu | Sitenin aralığı tuttu | Karar |", "|---|---|---|---|---|---|---|"]
    for v in judge(scores):
        verdict = "Veri birikiyor" if not counted else "Geçti" if verdicts[v["hours"]] else "Geçemedi"
        lines.append(f"| {v['hours']} saat | %{number(v['gain'], 2)} | %{number(v['low'], 2)} … %{number(v['high'], 2)} | {v['better']}/{len(COINS)} | %{number(v['held'])} | %{number(v['site_held'])} | {verdict} |")
    lines += ["", "Eksi sayı, gölge modelin daha kötü olduğunu gösterir."]
    if not backtest:
        lines.append(f"Karar ilk kez {RULE['first']} günde, sonra her {RULE['every']} günde bir verilir." + (f" Son karar ilk {counted} güne dayanır." if counted else ""))
    lines += [f"Geçmek için: hata en az %{number(RULE['gain'], 0)} azalmalı ve bu şansla açıklanamamalı, aralıklar %{number(RULE['held'][0], 0)}–{number(RULE['held'][1], 0)} tutmalı, en az {RULE['coins']} coinde daha iyi olmalı.", "", "Yatırım tavsiyesi değildir.", ""]
    return "\n".join(lines)


FIELDS = ["day", "coin", "hours", "version", "site_error", "site_held", "shadow_error", "shadow_held"]


def save(rows: list[dict], path: Path) -> None:
    with path.open("w", newline="") as file:
        writer = csv.DictWriter(file, FIELDS, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    mode, folder = sys.argv[1], Path(sys.argv[2])
    folder.mkdir(parents=True, exist_ok=True)
    file = folder / f"scores-{VERSION}.csv"
    today = pd.Timestamp.now("UTC").tz_localize(None).normalize()
    old: list[dict] = []
    if mode == "nightly":
        if file.exists():
            old = pd.read_csv(file).to_dict("records")
        first = pd.Timestamp(old[-1]["day"]) + DAY if old else START
    elif mode == "backtest":
        first = START - pd.Timedelta(days=int(sys.argv[3]) if len(sys.argv) > 3 else 365) - 4 * DAY
    else:
        raise SystemExit(__doc__)

    new: list[dict] = []
    begin = min(first, today) - pd.DateOffset(years=YEARS) - pd.Timedelta(days=31)
    with ThreadPoolExecutor(8) as pool:
        candles = dict(zip(COINS, pool.map(lambda c: download(c, begin, today), COINS)))
    newest = min(k.index[-1] for k in candles.values()) + HOUR
    # The last estimate of a day is made at 23:00 and is over 48 hours later.
    last = min((newest - pd.Timedelta(hours=71)).normalize(), first + (CATCH_UP - 1) * DAY if mode == "nightly" else START - DAY)
    if first <= last:
        new = compare(candles, first, last, 1 if mode == "nightly" else 30)
    scores = old + new
    save(scores, file)
    if mode == "nightly":
        publish(candles, pd.DataFrame(scores, columns=FIELDS), folder / "model.json")
    text = report(pd.DataFrame(scores, columns=FIELDS), mode == "backtest")
    (folder / "README.md").write_text(text)
    print(f"{len(new) // (len(COINS) * 3)} new days\n\n{text}")


if __name__ == "__main__":
    main()
