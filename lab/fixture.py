"""Writes src/lib/shadow.fixture.json, with which the site's copy of the model is checked. Run after changing the inputs."""

import json
from unittest import mock

import numpy as np
import pandas as pd

import shadow
from test_shadow import walk

k = walk(4000).round(4)
releases = [{"kind": kind, "time": int((k.index[-n] + pd.Timedelta(minutes=30)).timestamp()) * 1000} for kind, n in (("cpi", 5), ("jobs", 9), ("fomc", 60))]
with mock.patch.object(shadow, "TREES", 6):
    model = shadow.Model({"A": shadow.table(k, 4, releases)}, 4, k.index[-100])
short = k.iloc[-1500:]
model.tables = {"A": shadow.table(short, 4, releases)}
at = np.arange(len(short) - shadow.WARMUP)[-12:]
times = (short.index.to_numpy().astype("datetime64[ms]").astype("int64")).tolist()
data = {
    "releases": releases,
    "model": {"version": "test", "trainedTo": times[-1], "exam": {"days": 0, "counted": 0, "first": 60, "every": 30, "results": []}, "horizons": {"4": model.export()}},
    "candles": [[t, *row] for t, row in zip(times, short.to_numpy().tolist())],
    "ranges": model.ranges("A", at).tolist(),
}
(shadow.ROOT / "src/lib/shadow.fixture.json").write_text(json.dumps(data, separators=(",", ":")))
