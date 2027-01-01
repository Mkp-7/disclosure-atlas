import asyncio
import csv
import json
import os
import sys
from pathlib import Path

from playwright.async_api import async_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "https://mkp-7.github.io/disclosure-atlas/"
with open("data/assessments.csv", encoding="utf8") as source:
    data = list(csv.DictReader(source))


async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(
            channel="msedge" if os.name == "nt" else "chromium"
        )
        sem = asyncio.Semaphore(3)

        async def measure(m):
            async with sem:
                t = await b.new_page()
                await t.goto(base + "#workspace/" + m + "/1")
                await t.wait_for_selector("#focusTopic", timeout=90000)
                out = []
                for d in (v for v in data if v["model"] == m):
                    await t.select_option("#focusTopic", d["topic"])
                    ranks = [
                        int(i.split()[-1])
                        for i in await t.locator("#ranked b").all_text_contents()
                    ]
                    out.append(
                        (int(d["topic"]), d["role"] == "passage", int(d["page"]), ranks)
                    )
                await t.close()
                return out

        results = await asyncio.gather(
            *[measure(r["model"]) for r in data if r["topic"] == "1"]
        )
        allrows = [item for batch in results for item in batch]
        for i in [0, *range(1, 12)]:
            items = [r for r in allrows if not i or r[0] == i]
            pos = [r for r in items if r[1]]
            neg = [r for r in items if not r[1]]
            print(
                i,
                len(pos),
                sum(p[:1] == [n] for _, _, n, p in pos),
                sum(n in p[:5] for _, _, n, p in pos),
                len(neg),
                sum(bool(p) for _, _, n, p in neg),
            )
        actual = [
            [d["model"], i, n if positive else None, leads]
            for d, (i, positive, n, leads) in zip(data, allrows)
        ]
        expected = json.loads(Path("data/browser.json").read_text())
        assert actual == expected, [(a, e) for a, e in zip(actual, expected) if a != e][
            :4
        ]
        await b.close()


asyncio.run(main())
