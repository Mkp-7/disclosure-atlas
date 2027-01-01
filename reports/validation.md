# Retrieval, provenance and limits

[Workspace](https://mkp-7.github.io/disclosure-atlas/#workspace) | [Browser evaluation](https://mkp-7.github.io/disclosure-atlas/#evaluation) | [Cross-publisher screen](https://mkp-7.github.io/disclosure-atlas/#research)

## What changed

The original public keyword scan selected the target first for 15 of 47 single-page references and within five for 38. It returned leads in seven of 19 cases where a single-page answer was inappropriate. Sorting depended heavily on page order. The new browser scorer uses contextual cues, document-specific term weights, heading and contents checks and a minimum score. The original Python experiment is preserved separately. The hosted site never feeds study labels or page numbers to the scorer.

[All browser rankings](../data/browser.json) are arrays of model, one-based topic, target or null, and ranked physical pages. Run `python tests/live_benchmark.py` with Playwright and Chromium installed (Edge on Windows) to compare the actual deployed controls and every rank to the snapshot. The two first-place misses both concern implementation steps. A discussion of a framework can precede the selected evidence of actual implementation. Read the other candidates and check dates and scope. Neither page overlap nor a negation marker proves a claim.

## External sources

The [manifest](../data/transfer.json) pins fourteen additional README files. Each array follows [topic order](../data/topics.json). Positive numbers indicate direct line references, negative numbers partial references and zeros unassigned questions. The absolute value is a one-based source line. Coding is exploratory and single-pass. An open cell may reflect incomplete review. No labels certify that another passage cannot answer the question. The scope is the card itself, excluding linked policies and technical papers.

Run `python tests/fetch_transfer.py` then `node tests/transfer.cjs` and `python src/sitebuild.py` after the core build. The transfer script verifies every byte digest and regenerates embedded results without storing raw documents in Git. A rank of zero means retrieval missed a selected line. Null means no target. The stricter raw-line test exposes failures when formatting, heading boundaries or indirect descriptions obscure meaning. Interactive three-line context search is a separate aid. A context hit requires the selected reference line to fall inside a returned three-line window. These exploratory results use a wider target and additional cues developed after inspecting the raw-line errors. Independent validation remains pending.

## Threat model

Use public, non-sensitive material. The origin serves pinned code. Source hosts receive network requests when public cards are opened. Optional OCR and semantic assets are fetched from this repository on demand. Uploaded PDFs are processed in memory. IndexedDB may retain notes, filenames, citations and decisions across sessions. Browser profiles, same-origin code, malicious extensions, copied exports and shared devices are trust boundaries. SHA-256 checks revisions, not authorship. Review imports validate structure, not signatures. Treat all text as untrusted. Resource-heavy PDFs may exhaust memory. Use small batches, inspect source images, export needed records, clear review storage and close the tab after use.

Local assets include [Tesseract.js 6.0.1](https://github.com/naptha/tesseract.js), English, Spanish and French language files, [ONNX Runtime Web 1.22.0](https://github.com/microsoft/onnxruntime/tree/v1.22.0) and [quantized MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2/tree/751bff37182d3f1213fa05d7196b954e230abad9). Licenses and notices are beside the assets. Semantic search embeds short overlapping segments with WordPiece, mean pooling and cosine similarity. It is experimental and optimized for English. OCR can change punctuation and numbers. Visual checks take precedence.

## Independent pilot protocol

No human pilot or time savings are claimed. Use two separate clean profiles and readers with no prior exposure to the assigned cards. Freeze revisions and labels before starting. Randomly split fresh documents into balanced sets. Reverse assisted and blind assignments between readers, avoiding repeat exposure to the same document. Include scans and non-English text. Record unsuccessful searches, support requests, page accuracy, grade disagreements and elapsed time including interruptions. Export each journal separately before revealing any other decisions. Compare by fingerprint and topic. A third reader should resolve disagreements against source images with a written reason. Compare matched tasks and report missing tasks, per-document variation and all exclusions. Re-test any changed rules on fresh documents.

Blind mode removes assistance from the interface and locks completed topics for that session. It cannot prevent reloading, alternate tabs or reading the public source code. Controlled independent evaluation requires separate supervision.


## Stress test after the ranking freeze

Commit 1c933cc fixes both ranking methods before the Falcon, BLOOM and DeepSeek labels were assigned. A fourth candidate, Gemma 2 9B IT, required authenticated access and was excluded. Exact raw-line retrieval placed 4 of 16 references first and 4 in the first five. The three-line method placed 5 first and 7 in the first five. This sample shows that the strong PDF numbers do not establish performance across publishers. Topics, source units and document formatting all differ. The same analyst selected references and built the scoring code. Use the digest-checked coded line alongside search results.

[SQLite aggregation](../data/retrieval.sql) reports first hit, top five, withhold counts and mean reciprocal rank by model and topic. Run the public check to recompute the overall PDF MRR of 0.9752. A miss contributes zero and non-targets are excluded. The 154 Markdown cells include 50 selected references and 104 open cells. Open cells were not used as ground-truth negatives.
