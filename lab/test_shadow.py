"""python -m unittest discover lab"""

import unittest

import numpy as np
import pandas as pd

import shadow


def walk(n=6000, seed=1):
    rng = np.random.default_rng(seed)
    close = 100 * np.exp(np.cumsum(rng.normal(0, 0.005, n)))
    before = np.r_[100, close[:-1]]
    spread = 1 + abs(rng.normal(0, 0.002, n))
    volume = rng.uniform(1, 9, n)
    return pd.DataFrame(
        {"open": before, "high": np.maximum(before, close) * spread, "low": np.minimum(before, close) / spread, "close": close,
         "volume": volume, "quote_volume": volume * close, "count": volume * 100, "taker_buy_volume": volume / 2},
        index=pd.date_range("2025-01-01", periods=n, freq="h"),
    )


RELEASES = [{"kind": k, "time": int(pd.Timestamp("2025-03-01T13:30").timestamp()) * 1000} for k in ("cpi", "jobs", "fomc")]


class Shadow(unittest.TestCase):
    def test_never_sees_the_future(self):
        k = walk()
        day = pd.Timestamp("2025-08-01")
        changed = k.copy()
        changed.loc[changed.index >= day] *= 3  # Everything from that day on is different.
        out = []
        for candles in (k, changed):
            t = {"A": shadow.table(candles, 16, RELEASES)}
            at = np.flatnonzero(t["A"]["close"] == day)
            out.append(shadow.Model(t, 16, day).ranges("A", at))
        np.testing.assert_array_equal(*out)

    def test_range_holds_about_as_often_as_it_says(self):
        k = walk()
        day = pd.Timestamp("2025-07-01")
        t = {"A": shadow.table(k, 4, RELEASES)}
        i = np.flatnonzero((t["A"]["close"] >= day) & ~np.isnan(t["A"]["move"]))
        low, high = shadow.Model(t, 4, day).ranges("A", i).T
        end = 1 + t["A"]["move"][i]
        self.assertAlmostEqual(((end >= low) & (end <= high)).mean(), 0.8, delta=0.06)

    def test_release_counts_only_inside_the_horizon(self):
        close = pd.DatetimeIndex(["2025-03-01T09:00", "2025-03-01T10:00", "2025-03-01T13:00", "2025-03-01T14:00"])
        self.assertEqual(shadow.flags(close, 4, RELEASES)[:, 0].tolist(), [False, True, True, False])

    def test_error_rewards_narrow_ranges_and_punishes_misses(self):
        error = shadow.interval_error(np.array([1.0, 1.2]), np.array([[0.9, 1.1], [0.9, 1.1]]))
        np.testing.assert_allclose(error, [0.2, 0.2 + 10 * 0.1])

    def test_verdict_days_are_fixed(self):
        self.assertEqual([shadow.checkpoint(n) for n in (0, 59, 60, 89, 90, 125)], [0, 0, 60, 60, 90, 120])

    def test_verdict(self):
        days = [f"{d:%Y-%m-%d}" for d in pd.date_range("2027-01-01", periods=60)]

        def scores(ratio, held):
            return pd.DataFrame([dict(day=d, coin=c, hours=4, version="x", site_error=1.0, site_held=19, shadow_error=ratio, shadow_held=held(n))
                                 for n, d in enumerate(days) for c in shadow.COINS])

        good = lambda n: 19 + (n % 5 == 0)
        self.assertTrue(shadow.judge(scores(0.95, good))[0]["passed"])
        self.assertFalse(shadow.judge(scores(0.995, good))[0]["passed"])
        self.assertFalse(shadow.judge(scores(0.95, lambda n: 22))[0]["passed"])
        self.assertIn("Geçti", shadow.report(scores(0.95, good)))
        self.assertIn("Veri birikiyor", shadow.report(scores(0.95, good).query("day < '2027-02-01'")))


if __name__ == "__main__":
    unittest.main()
