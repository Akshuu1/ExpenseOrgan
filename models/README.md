# Models

Used by `src/lib/paddle.ts`, and served from our own site so that a bill never leaves the browser.

- `find-text.onnx`: PP-OCRv6 small text detection.
- `read-letters-2.onnx`: PP-OCRv6 small text recognition, shrunk to 8-bit numbers. We added two outputs at its end, `top` and `chance`: the best letter of every slice and how sure it is. Copying back all 18,710 chances per slice was slow.
- `letters.txt`: the characters the second model can answer with.
- `read-hindi.onnx`, `letters-hindi.txt`: PP-OCRv5 mobile recognition for Devanagari (Hindi, Marathi) and its characters. Downloaded only when a bill has words the main model cannot read.

Made by the PaddleOCR project (https://github.com/PaddlePaddle/PaddleOCR), Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0. The first two were converted to ONNX by RapidOCR, the Hindi one by PaddlePaddle.
