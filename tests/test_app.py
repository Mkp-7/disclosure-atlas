"""Regression checks use an isolated journal and never change real review decisions."""

import sys
import tempfile
import unittest
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
import app
from extract import DATA, REPORTS, rows
from sitebuild import public_html


class TestAtlas(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.old = app.DB
        app.DB = Path(self.tmp.name) / "test.sqlite"
        self.c = app.app.test_client()
        self.headers = {"X-Atlas": "local"}
        self.r = app.lookup["haiku-5-5_10"]

    def tearDown(self):
        app.DB = self.old
        self.tmp.cleanup()

    def save(self, **updates):
        d = {
            "reviewer": "A",
            "grade": "Direct",
            "page": 10,
            "note": "Private note 5347",
        }
        d.update(updates)
        return self.c.post("/save/" + self.r["id"], headers=self.headers, json=d)

    def test_register(self):
        self.assertEqual(len(app.lookup), 66)
        self.assertEqual(sum(map(len, app.pages.values())), 1112)
        self.assertEqual(len(app.study["sources"]), 16)
        self.assertEqual(sum(app.study["counts"].values()), len(app.lookup))

    def test_anchors(self):
        for v in rows(DATA / "assessments.csv") + rows(DATA / "traces.csv"):
            self.assertIn(v["anchor"], app.pages[v["model"]][int(v["page"]) - 1])

    def test_search(self):
        self.assertIn(
            10,
            [
                r["page"]
                for r in self.c.get("/search/haiku-5-5?q=external+testing").json
            ],
        )
        self.assertEqual(self.c.get("/search/haiku-5-5?q=").status_code, 400)

    def test_images(self):
        self.assertTrue(
            self.c.get("/image/haiku-5-5/10?key=haiku-5-5_10").data.startswith(
                b"\x89PNG"
            )
        )
        self.assertEqual(self.c.get("/image/haiku-5-5/145").status_code, 404)
        self.assertEqual(self.c.get("/pdf/unknown").status_code, 404)

    def test_reject_bad_page(self):
        for v in [0, 145, -1, None, 1.8, True]:
            self.assertEqual(self.save(page=v).status_code, 400)

    def test_bad_review(self):
        for d in [
            {"reviewer": " "},
            {"note": " "},
            {"grade": "Passed"},
            {"mode": "Manual", "seconds": -1},
        ]:
            self.assertEqual(self.save(**d).status_code, 400)

    def test_append_and_withdraw(self):
        self.save()
        self.save(reviewer="B")
        r = self.save(grade="Open").json
        self.assertEqual((r["pairs"], r["agreements"], len(r["events"])), (1, 0, 3))
        self.assertEqual(self.save(grade="Withdrawn").json["pairs"], 0)

    def test_protect_csv(self):
        self.save(note="=SUM(1,1)")
        self.assertIn(b"'=SUM", self.c.get("/journal.csv").data)

    def test_no_cross_origin(self):
        self.assertEqual(self.c.post("/save/" + self.r["id"], json={}).status_code, 403)

    def test_pilot(self):
        self.save(mode="Manual", seconds=42)
        self.assertEqual(
            self.save(mode="Assisted", seconds=11).json["timing"]["Manual"]["median"],
            42,
        )

    def test_no_notes_in_public_page(self):
        self.save()
        html = public_html(app.study)
        self.assertNotIn("Private note 5347", html)
        self.assertNotIn('"excerpt":', html)
        self.assertNotIn("reviews.sqlite", html)
        self.assertIn("window.snapshot=", html)

    def test_benchmark(self):
        b = app.study["benchmark"]
        self.assertEqual({r["topic"] for r in b}, set(range(1, 12)))
        self.assertTrue(any(not r["target"] for r in b))
        for v in app.study["metrics"]:
            self.assertEqual(
                v["first"],
                sum(r["retrieval"][v["method"]][:1] == [r["target"]] for r in b),
            )
            self.assertLessEqual(v["first"], v["hit"])

    def test_sibling_pairs(self):
        for v in app.study["comparisons"]:
            self.assertEqual(v["previous"].split("-")[0], v["model"].split("-")[0])
            self.assertLess(
                app.models[v["previous"]]["date"], app.models[v["model"]]["date"]
            )

    def test_reports(self):
        for name in ["analysis", "technical", "memo"]:
            with pymupdf.open(REPORTS / (name + ".pdf")) as doc:
                self.assertTrue(any(p.get_links() for p in doc))
                for p in doc:
                    self.assertIn("Historical baseline", p.get_text())

    def test_notices(self):
        for r in app.study["models"]:
            self.assertTrue(r["availability"])
            self.assertIn("2026", r["published"])

    def test_staging(self):
        self.assertEqual(
            self.c.post(
                "/stage/opus-5", data=b"not pdf", headers=self.headers
            ).status_code,
            400,
        )
        old = app.OUT
        app.OUT = Path(self.tmp.name)
        try:
            with pymupdf.open() as d:
                d.new_page().insert_text((36, 45), "new document")
                v = self.c.post(
                    "/stage/opus-5", headers=self.headers, data=d.tobytes()
                ).json
                self.assertEqual(v["added"], [1])
                self.assertEqual(len(v["removed"]), len(app.pages["opus-5"]))
        finally:
            app.OUT = old

    def test_blinded_task(self):
        a, b = [self.c.get("/trials?number=1&sequence=" + s).json for s in "AB"]
        self.assertNotIn("grade", a)
        self.assertNotIn("reason", b)
        self.assertEqual(a["pages"], [])
        self.assertNotEqual(a["mode"], b["mode"])
        self.assertEqual(a["id"], b["id"])
        self.assertEqual(self.c.get("/trials?number=81").status_code, 400)
