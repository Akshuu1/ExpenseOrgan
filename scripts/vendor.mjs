// Copies the bill-reading engines into /public so they are served from our own site:
// no third-party CDN ever learns that someone is reading a bill, and it works offline.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
const out = "public/vendor/tesseract";
mkdirSync(out, { recursive: true });
cpSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "public/vendor/pdf.worker.min.mjs");
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
// The plain cores can also tell which way up a photo is. They load only when a photo is hard to read.
for (const v of ["", "-simd", "-relaxedsimd", "-lstm", "-simd-lstm", "-relaxedsimd-lstm"]) cpSync(`node_modules/tesseract.js-core/tesseract-core${v}.wasm.js`, `${out}/tesseract-core${v}.wasm.js`);
// One reading model per language, 1 to 4 MB each. The browser downloads only the ones a bill needs.
const models = Object.keys(JSON.parse(readFileSync("package.json", "utf8")).dependencies).filter((d) => d.startsWith("@tesseract.js-data/")).map((d) => d.split("/")[1]);
for (const m of models) cpSync(`node_modules/@tesseract.js-data/${m}/4.0.0_best_int/${m}.traineddata.gz`, `${out}/${m}.traineddata.gz`);
// The AI models that read a bill (PaddleOCR), and the engine that runs them in the browser.
mkdirSync("public/vendor/onnx", { recursive: true });
for (const f of ["find-text.onnx", "read-letters-2.onnx", "letters.txt", "read-hindi.onnx", "letters-hindi.txt"]) cpSync(`models/${f}`, `public/vendor/paddle/${f}`);
for (const f of ["ort-wasm-simd-threaded.wasm", "ort-wasm-simd-threaded.mjs"]) cpSync(`node_modules/onnxruntime-web/dist/${f}`, `public/vendor/onnx/${f}`);
// build: lets a page that stayed open for days notice that a newer version is online.
// engine: changes only when a file above changes, so phones download the engines again only when they must.
const hash = createHash("sha256");
for (const f of readdirSync("public/vendor", { recursive: true }).map(String).sort()) if (statSync(`public/vendor/${f}`).isFile()) hash.update(f).update(readFileSync(`public/vendor/${f}`));
writeFileSync("public/version.json", JSON.stringify({ build: Date.now().toString(36), engine: hash.digest("hex").slice(0, 12) }));
