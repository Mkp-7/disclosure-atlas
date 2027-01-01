const Engines = (() => {
  let ready;
  const base = new URL("vendor/semantic/", location.href).href;
  async function init() {
    const ort = await import("./vendor/semantic/ort.wasm.min.mjs");
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = base;
    const session = await ort.InferenceSession.create(
      base + "model_quantized.onnx",
      { executionProviders: ["wasm"] },
    );
    const vocab = new Map(
      (await (await fetch(base + "vocab.txt")).text())
        .split(/\r?\n/)
        .map((v, i) => [v, i]),
    );
    function tokenize(s) {
      let ids = [101];
      for (let w of s
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .match(/[\p{L}\p{N}]+|[^\s]/gu) || []) {
        let first = true;
        if (w.length > 100) {
          ids.push(100);
          continue;
        }
        while (w) {
          let n = w.length;
          while (n && !vocab.has((first ? "" : "##") + w.slice(0, n))) n--;
          if (!n) {
            ids.push(100);
            break;
          }
          ids.push(vocab.get((first ? "" : "##") + w.slice(0, n)));
          w = w.slice(n);
          first = false;
        }
        if (ids.length >= 127) break;
      }
      return [...ids.slice(0, 127), 102];
    }
    return async (sentences) => {
      const batch = sentences.map(tokenize),
        len = Math.max(...batch.map((x) => x.length)),
        inputs = {};
      for (const name of session.inputNames) {
        const data = new BigInt64Array(batch.length * len);
        batch.forEach((v, i) =>
          v.forEach(
            (id, j) =>
              (data[i * len + j] = BigInt(
                name === "input_ids" ? id : name === "attention_mask" ? 1 : 0,
              )),
          ),
        );
        inputs[name] = new ort.Tensor("int64", data, [batch.length, len]);
      }
      const result = (await session.run(inputs))[session.outputNames[0]].data;
      return batch.map((v, i) => {
        const a = new Float32Array(384);
        for (let j = 0; j < v.length; j++)
          for (let k = 0; k < 384; k++) a[k] += result[(i * len + j) * 384 + k];
        const norm = Math.hypot(...a) || 1;
        return a.map((x) => x / norm);
      });
    };
  }
  async function similar(q, pages, status) {
    const encode = await (ready ??= init().catch((e) => {
      ready = null;
      throw e;
    }));
    const [v] = await encode([q]);
    const hits = [];
    for (let i = 0; i < pages.length; i++) {
      const words = pages[i].split(/\s+/);
      for (let j = 0; j < words.length && pages[i]; j += 55)
        hits.push({ n: i + 1, phrase: words.slice(j, j + 70).join(" ") });
    }
    for (let i = 0; i < hits.length; i += 8) {
      if (!status.isConnected) return [];
      status.textContent =
        "Comparing passages " + (i + 1) + " / " + hits.length;
      const chunk = hits.slice(i, i + 8),
        vectors = await encode(chunk.map((x) => x.phrase));
      vectors.forEach(
        (a, j) => (chunk[j].score = a.reduce((s, x, k) => s + x * v[k], 0)),
      );
    }
    return hits.sort((a, b) => b.score - a.score).slice(0, 8);
  }
  async function scan(doc, n, lang) {
    const root = new URL("vendor/ocr/", location.href).href;
    const { default: Tesseract } = await import(
      "./vendor/ocr/tesseract.esm.min.js"
    );
    const pg = await doc.getPage(n),
      v = pg.getViewport({ scale: 1 }),
      canvas = document.createElement("canvas");
    const viewport = pg.getViewport({
      scale: Math.min(3, 2500 / Math.max(v.width, v.height)),
    });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await pg.render({ viewport, canvasContext: canvas.getContext("2d") })
      .promise;
    const worker = await Tesseract.createWorker(lang, 1, {
      workerPath: root + "worker.min.js",
      corePath: root + "tesseract-core-lstm.wasm.js",
      langPath: root.slice(0, -1),
      workerBlobURL: false,
    });
    try {
      return (await worker.recognize(canvas)).data.text
        .replace(/\s+/g, " ")
        .trim();
    } finally {
      await worker.terminate();
    }
  }
  return { scan, similar };
})();
