"""Dependency-free smoke test for the public release."""

import csv, json, subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
s = (root / "docs/index.html").read_text(encoding="utf8")
d = json.loads(s.split("window.snapshot=", 1)[1].split(";</script>", 1)[0])
assert all("excerpt" not in r and "reviewer" not in r for r in d["records"])
assert "monitor" not in d and "events" not in d
assert len(d["records"]) == len(d["models"]) * len(d["topics"]) == 66
assert len(d["benchmark"]) == len(d["records"])
assert len(d["sources"]) == 16
assert len(
    list(csv.DictReader((root / "reports/screening.csv").open(encoding="utf8")))
) == len(d["records"])
for item in [
    "analysis.pdf",
    "memo.pdf",
    "technical.pdf",
    "benchmark.csv",
    "walkthrough.mp4",
]:
    assert (root / "reports" / item).stat().st_size > 500
for path in subprocess.check_output(["git", "ls-files"], text=True).splitlines():
    assert not path.startswith(("data/derived/", "work/", "data/raw/", ".venv/"))
    assert ".sqlite" not in path and ".env" not in path
print("Public snapshot passes consistency and exclusion checks.")
