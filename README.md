# Disclosure Atlas

[Explore the study](https://mkp-7.github.io/disclosure-atlas/) · [Executive memo](reports/memo.pdf) · [Full research](reports/analysis.pdf) · [Walkthrough](reports/walkthrough.mp4) · [Evidence register](reports/screening.csv)

**Which public statements can a reader substantiate about an AI release?** This historical study traces 66 questions to six system cards, six availability notices and four comparison documents. It examines public claims. It does not certify safety or compliance.

[![Review workspace with priority questions, evidence grades and comparison bars](docs/overview.png)](https://mkp-7.github.io/disclosure-atlas/)

## Three things worth checking

- **Languages.** Every primary card describes multilingual testing. The selected passages leave user-facing support unresolved. Compare [four ways of describing language scope](reports/contrasts.csv).
- **Attribution.** Giving an outside evaluator access to a checkpoint and crediting a partner for benchmark design establish different facts. The [secondary citations](data/traces.csv) document the distinction.
- **Chronology.** Cover and announcement dates agreed in all six cases. Confirm first deployment separately. The [within-family comparison](reports/comparison.csv) also identifies a change in contact instructions worth checking.

The published grades include 36 direct statements, 23 partial answers and seven open questions. These are AI-assisted research judgments, not independent human decisions. Exact text matching verifies the locations of the anchors, not the truth of the claims. The primary set has a shared publisher and recurring headings. The other two publishers supply four focused contrasts, not additional fully graded releases.

## Use the [browser workspace](https://mkp-7.github.io/disclosure-atlas/#workspace)

No installation, login or local server. Select a published card or open a text-based PDF (50 MB, 600 pages maximum). Search by phrase, choose a topic and open a highlighted passage. Click **Cite page**, supply an alias and rationale, then save a decision. Topic leads are heuristic matches. An empty search does not establish missing disclosure. Use OCR before uploading image-only scans.

- Reviewers can start in blind mode on separate devices, use distinct aliases and open byte-identical PDFs. This mode hides suggested pages and previously saved assessments. It is not an access control mechanism.
- In [Reviews](https://mkp-7.github.io/disclosure-atlas/#reviews), choose one reviewer, export JSON and securely exchange files. Import the second file for matched comparison by document fingerprint and topic. Print to PDF or download CSV. Withdrawals preserve prior versions.
- The browser processes files in memory and stores drafts and decisions in IndexedDB. Reopen the same PDF after a refresh to reattach it. Browser storage can be evicted. Export regularly. The export includes filenames, aliases and notes. PDF bytes are excluded. No shared account, cloud sync or automatic transfer of review data.
- The public site downloads its reader from this repository and fetches built-in PDFs from their original host. It uses PDF.js 6.5.438 from pdfjs-dist (legacy build and worker, bundled resources and [license](docs/vendor/pdfjs/LICENSE)). Third-party hosting and browser extensions are outside the workspace's control. Use non-sensitive documents only.
- The interactive contextual ranking and the offline research benchmark are separate. Within an open report use **Compare another PDF** for normalized page differences or export topic leads.

## How to inspect a case

Open [a multilingual test passage](https://mkp-7.github.io/disclosure-atlas/#evidence/opus-4-8_4). Follow the source to physical PDF page 229. Ask whether a performance benchmark constitutes a promise of language support. Next, [compare release dates](https://mkp-7.github.io/disclosure-atlas/#findings/3) using both source types. The browser edition runs without an account or API key.

## Optional Python research pipeline

Use Python 3.13. First build requires an internet connection for public PDFs and pinned Markdown. No paid service, cloud account or GPU is required. Extracted files remain on the machine.

```powershell
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python run.py --build
.venv\Scripts\python -m unittest discover -s tests
.\Start.cmd
```

On macOS or Linux use `.venv/bin/python` for the equivalent commands and launch with `.venv/bin/python run.py`. The app listens on the loopback interface at port 8765. Stop with Ctrl+C. Use `--port 8766` if the default port is occupied.

| Capability | Public edition | Local workspace |
| --- | --- | --- |
| Findings, comparisons, references, error cases | Yes | Yes |
| Full resolution source pages | Embedded with highlights | Highlighted previews and originals |
| Phrase search, reviewer notes and history | IndexedDB | SQLite |
| Blind task screen and agreement | JSON exchange | Local aliases |
| Revision intake | In-memory comparison | Local staging |

The local workspace is single-machine software. It does not authenticate reviewers. Drafts use browser storage. Decisions append to `data/reviews.sqlite` and are grouped by dataset version. Use a separate browser profile per reviewer. Back up the journal with the server stopped. Avoid sensitive data in local folders that synchronize to other devices. Use the [pilot protocol](reports/pilot.md) before collecting independent labels or reporting effort.

## Reproducibility and limitations

- [PDF registry](data/sources.csv) and [companion records](data/companion.json) hold URLs and hashes. Notice excerpts preserve dated observations because live HTML can change. Rebuilding uses those observations. Run `python run.py --monitor` to recheck the live text and discover untracked entries. Weekly monitoring writes a job summary and never changes the reference corpus.
- Page text uses one-based physical pages. A local Tesseract installation and TESSDATA_PREFIX are optional for scanned PDFs. Baseline cards contain selectable text. Candidate PDFs are compared by normalized page equality. Only upload trusted public material. Changes are staged under ignored data directories and require a new manifest, recorded rationale and a fresh build.
- [Assessment records](data/assessments.csv) are separate from [ranked results](reports/benchmark.csv). The TF-IDF filter matched 40 of 47 reference pages first and withheld all 19 intentionally unresolved or cross-source suggestions. Labels and queries share development data. This is not a general accuracy claim. See [technical review](reports/technical.pdf) and [the comparison query](data/comparison.sql).
- [Definitions](https://www.nysenate.gov/legislation/laws/GBS/1420) and [transparency provisions](https://www.nysenate.gov/legislation/laws/GBS/1421) inform the questions. Historical releases predate the January 2027 effective date. Eligibility, exemptions and current statements require separate investigation.
- AI assisted with coding, document selection, annotation, analysis, tests and writing. Human validation, reviewer independence and reductions in review time are unestablished.

## Repository map

`src/extract.py` handles provenance. `src/build.py` calculates search results, comparisons and metrics. `src/app.py` serves local review tools. `src/publish.py` generates linked PDFs. `src/sitebuild.py` produces an interactive site in docs and a separate portable study snapshot. `web/` contains the shared interface. `tests/` contains regression and distribution checks.

The full build regenerates the reports and snapshot. The accompanying walkthrough and screenshot are separate presentation assets. Public sources remain subject to their respective terms. No source PDFs, journal entries or candidate uploads are distributed.


### Optional browser checks

Use a test environment with Playwright 1.60, Edge on Windows or Playwright Chromium on Linux, and axe-core 4.10.3 installed under work. From the root run the following after the study build.

```sh
python -m pip install playwright==1.60.0
npm install --prefix work --no-save --ignore-scripts axe-core@4.10.3
python tests/browser_check.py
```

The script starts an isolated loopback server and disposable review journal. It tests citation saving, draft recovery, a blind trial, horizontal overflow and automated WCAG 2.0/2.1 A/AA rules on nine routes at two viewport widths in both editions. A clean scan is not a conformance certification. Manual assistive technology testing remains necessary.
## Browser release

The PDFs and walkthrough above document the historical six-card baseline. [Research](https://mkp-7.github.io/disclosure-atlas/#research) adds 14 pinned Markdown cards and 154 exploratory topic screens. [Evaluation](https://mkp-7.github.io/disclosure-atlas/#evaluation) separates live PDF ranking from Python results. [Validation and threat model](reports/validation.md) covers reproducibility, transfer failures, privacy, assets and the independent pilot protocol.

