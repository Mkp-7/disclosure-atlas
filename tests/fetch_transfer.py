"""Verify immutable public source revisions before the transfer test."""

import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

for card in json.loads(Path("data/transfer.json").read_text(encoding="utf8")):
    path = Path("data/raw") / (card["model"] + ".md")
    path.parent.mkdir(exist_ok=True, parents=True)
    if path.exists():
        data = path.read_bytes()
    else:
        with urlopen(card["resolved_url"], timeout=60) as response:
            data = response.read()
    if hashlib.sha256(data).hexdigest() != card["sha256"]:
        raise ValueError("Revision mismatch for " + card["model"])
    if not path.exists():
        path.write_bytes(data)
    print(card["model"], "verified")
