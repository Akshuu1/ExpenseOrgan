// Copies the bill-reading engines into /public so they are served from our own site:
// no third-party CDN ever learns that someone is reading a bill, and it works offline.
import { cpSync, mkdirSync } from "node:fs";
const out = "public/vendor/tesseract";
mkdirSync(out, { recursive: true });
cpSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "public/vendor/pdf.worker.min.mjs");
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
for (const v of ["lstm", "simd-lstm", "relaxedsimd-lstm"]) cpSync(`node_modules/tesseract.js-core/tesseract-core-${v}.wasm.js`, `${out}/tesseract-core-${v}.wasm.js`);
cpSync("node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", `${out}/eng.traineddata.gz`);
