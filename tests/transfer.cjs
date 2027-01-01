const fs = require("fs"),
  crypto = require("crypto"),
  rank = require("../web/rank.js").rank;
const cards = require("../data/transfer.json");
for (const c of cards) {
  const bytes = fs.readFileSync("data/raw/" + c.model + ".md");
  if (crypto.createHash("sha256").update(bytes).digest("hex") !== c.sha256)
    throw Error(c.model);
  const lines = bytes.toString().split(/\r?\n/),
    hits = rank(lines);
  const windows = require("../web/rank.js").markdown(lines).hits;
  c.context = c.labels.map((n, i) =>
    n
      ? windows[i].findIndex(
          (h) => h.n <= Math.abs(n) && h.n + 2 >= Math.abs(n),
        ) + 1
      : null,
  );
  c.ranks = c.labels.map((n, i) => {
    if (!n) return null;
    if (!lines[Math.abs(n) - 1]?.trim()) throw Error(c.model + n);
    return hits[i].findIndex((h) => h.n === Math.abs(n)) + 1;
  });
}
const output = JSON.stringify({
  cards,
  bench: require("../data/browser.json"),
}).replaceAll("<", "\\u003c");
fs.writeFileSync("web/results.js", "const Results=" + output + ";\n");
for (const kind of ["contrast", "transfer", "holdout"]) {
  for (const key of ["ranks", "context"]) {
    const r = cards
      .filter((c) => c.kind === kind)
      .flatMap((c) => c[key].filter((x) => x !== null));
    console.log(
      kind,
      key,
      r.length,
      r.filter((x) => x === 1).length,
      r.filter((x) => x && x <= 5).length,
    );
  }
}
