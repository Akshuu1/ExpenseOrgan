// Copies the bill-reading engines into /public so they are served from our own site:
// no third-party CDN ever learns that someone is reading a bill, and it works offline.
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
const out = "public/vendor/tesseract";
mkdirSync(out, { recursive: true });
cpSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "public/vendor/pdf.worker.min.mjs");
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
// The plain cores can also tell which way up a photo is. They load only when a photo is hard to read.
for (const v of ["", "-simd", "-relaxedsimd", "-lstm", "-simd-lstm", "-relaxedsimd-lstm"]) cpSync(`node_modules/tesseract.js-core/tesseract-core${v}.wasm.js`, `${out}/tesseract-core${v}.wasm.js`);
// One reading model per language, 1 to 4 MB each. The browser downloads only the ones a bill needs.
const models = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies).filter((d) => d.startsWith("@tesseract.js-data/")).map((d) => d.split("/")[1]);
for (const m of models) cpSync(`node_modules/@tesseract.js-data/${m}/4.0.0_best_int/${m}.traineddata.gz`, `${out}/${m}.traineddata.gz`);
// Lets a page that stayed open for days notice that a newer version is online.
writeFileSync("public/version.json", JSON.stringify({ build: Date.now().toString(36) }));
