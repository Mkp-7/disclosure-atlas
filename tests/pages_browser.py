import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

import pymupdf
from playwright.sync_api import sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
threading.Thread(target=server.serve_forever, daemon=True).start()
base = (
    sys.argv[1] if len(sys.argv) > 1 else f"http://127.0.0.1:{server.server_port}/docs/"
)
with pymupdf.open() as d:
    for t in [
        "This private model outputs text only.",
        "Supported languages: French and Spanish.",
        "External evaluators reviewed our system.",
    ]:
        d.new_page().insert_text((60, 100), t)
    raw = d.tobytes()
with TemporaryDirectory() as sandbox, sync_playwright() as pw:
    b = pw.chromium.launch(
        channel=os.getenv("ATLAS_BROWSER", "msedge" if os.name == "nt" else "chromium")
    )

    errors = []

    def launch(w):
        ctx = b.new_context(
            viewport={"width": w, "height": 880}, device_scale_factor=0.62
        )
        p = ctx.new_page()
        p.set_default_timeout(12000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("console", lambda x: print(x.text[:160]) if x.type == "error" else None)
        p.on("requestfailed", lambda r: print("failed", r.url[:110]))
        p.goto(base + "#workspace")
        p.wait_for_selector("#choose")
        return p

    p = launch(1400)
    requests = []
    p.on("request", lambda r: requests.append((r.method, r.url)))

    def upload(p):
        p.locator("#upload").set_input_files(
            {"name": "sample.pdf", "mimeType": "application/pdf", "buffer": raw}
        )
        try:
            p.wait_for_selector("canvas")
        except:
            print(p.locator("#progress").all_text_contents())
            raise

    def save(p, u, g):
        p.fill("#reviewerName", u)
        p.select_option("#vote", g)
        p.fill("#remarks", "Check supporting statement in private data.")
        p.click("#record button")
        p.wait_for_function(
            "document.getElementById('draftState')?.textContent.includes('Decision saved')"
        )

    def export(p, name):
        with p.expect_download() as file:
            p.click("#saveJson")
        path = Path(sandbox) / name
        file.value.save_as(path)
        return path

    upload(p)
    p.select_option("#focusTopic", "4")
    p.wait_for_function(
        "document.getElementById('pageInfo').textContent.includes('1 matches')"
    )
    p.screenshot(path=sandbox + "/reader.png")
    p.locator("#second").set_input_files(
        {"name": "duplicate.pdf", "mimeType": "application/pdf", "buffer": raw}
    )
    p.locator("#second").evaluate("el=>el.closest('details').open=true")
    p.click("#compareNew")
    p.wait_for_function(
        "document.getElementById('delta').textContent.includes('duplicate.pdf')"
    )
    assert p.inner_text("#delta").count("none") == 2
    p.fill("#term", "external evaluators")
    p.press("#term", "Enter")
    p.wait_for_selector("#searchList .hit")
    assert p.input_value("#pageNo") == "3"
    p.click("#anchorBtn") if p.locator("#anchorBtn").count() else p.click(
        "#ranked button"
    )
    p.click("#citeBtn")
    assert p.input_value("#refPage") == "2"
    p.locator("#similar").evaluate("el=>el.closest('details').open=true")
    p.click("#similar")
    p.wait_for_selector("#semantic .hit", timeout=90000)
    assert "p. 3" in p.locator("#semantic .hit").first.inner_text()
    p.click("#scan")
    p.wait_for_function(
        "document.querySelector('#scanState').textContent.includes('OCR text')",
        timeout=90000,
    )
    assert "French" in p.text_content("#readText")
    p.fill("#refPage", "2")
    p.locator("#readText").evaluate(
        "el=>{el.closest('details').open=true;window.getSelection().selectAllChildren(el)}"
    )
    p.click("#quote")
    assert "French" in p.input_value("#remarks")
    save(p, "Reader One", "Direct")
    p.fill("#remarks", "Changed view of evidence.")
    p.select_option("#vote", "Partial")
    p.fill("#refPage", "2")
    p.click("#record button")
    p.wait_for_function("document.querySelectorAll('[data-restore]').length===2")
    p.click('a[href="#reviews"]')
    p.wait_for_selector("#saveJson")
    p.click("#brief summary")
    p.fill("#affected", "Readers")
    p.click("#draftLetter")
    assert "Readers" in p.inner_text(
        "#preview"
    ) and "records custodian" in p.inner_text("#preview")
    a = export(p, "qa.json")
    assert all(m == "GET" and u.startswith(base) for m, u in requests)
    p.reload()
    p.wait_for_selector("#past details")
    mobile = launch(390)
    mobile.click("#blindStart")
    upload(mobile)
    mobile.select_option("#focusTopic", "4")
    assert mobile.locator("#ranked").count() == 0
    assert not mobile.locator("#leadsCsv,#compareNew,#similar,#anchorBtn").count()
    mobile.evaluate("location.hash='#evaluation'")
    mobile.wait_for_url("**/#workspace/current/4")
    mobile.fill("#refPage", "2")
    save(mobile, "Reader Two", "Direct")
    assert mobile.is_disabled("#vote")
    mobile.screenshot(path=sandbox + "/phone.png", full_page=True)
    mobile.locator("#decision a").click()
    mobile.set_input_files("#importFile", a)
    mobile.wait_for_selector("text=Different grades")
    print(mobile.locator("#comparison").inner_text()[:145])
    assert mobile.evaluate("document.documentElement.scrollWidth") == 390
    p.goto(base + "#workspace/haiku-5-5/5")
    try:
        p.wait_for_selector("canvas", timeout=60000)
    except:
        print(p.locator("#progress").all_text_contents())
        raise
    assert "1 matches" in p.inner_text("#pageInfo").lower()
    p.screenshot(path=sandbox + "/built.png")
    mobile.goto(base + "#research")
    mobile.wait_for_selector("#chain")
    assert mobile.evaluate("document.documentElement.scrollWidth") == 390
    p.goto(base + "#research")
    p.click("#context")
    p.wait_for_selector("#contexts a", timeout=30000)
    assert "Verified revision" in p.inner_text("#contexts")
    p.click('[data-question="3"]')
    p.click('[data-select="11"]')
    assert p.input_value("#dimension") == "4" and p.input_value("#card") == "11"
    p.click("#context")
    p.wait_for_selector("#contexts .note", timeout=20000)
    assert "French" in p.inner_text("#contexts .note")
    p.goto(base + "#workspace")
    with pymupdf.open() as doc:
        doc.new_page().insert_text((50, 100), "Supported languages: 10 languages.")
        other = doc.tobytes()
    p.locator("#upload").set_input_files(
        [
            {"name": name, "mimeType": "application/pdf", "buffer": data}
            for name, data in [("first.pdf", raw), ("second.pdf", other)]
        ]
    )
    p.wait_for_selector("#caseLinks", state="attached")
    p.locator("#caseLinks").evaluate("el=>el.closest('details').open=true")
    p.select_option("#focusTopic", "4")
    assert p.locator("[data-case]").count() == 2
    p.click('[data-case="0"]')
    p.wait_for_function(
        "document.querySelector('.fileline strong').textContent==='first.pdf'"
    )
    p.goto(base + "#evaluation")
    p.wait_for_selector("text=45 / 47")
    assert not errors, errors
    b.close()
server.shutdown()
print(
    "Passed PDF processing, comparison, offline review, import and public sample checks."
)
