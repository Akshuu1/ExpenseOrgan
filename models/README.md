# Models

Used by `src/lib/paddle.ts`, and served from our own site so that a bill never leaves the browser.

- `find-text.onnx`: PP-OCRv6 small text detection.
- `read-letters.onnx`: PP-OCRv6 small text recognition, shrunk to 8-bit numbers.
- `letters.txt`: the characters the second model can answer with.

Made by the PaddleOCR project (https://github.com/PaddlePaddle/PaddleOCR), Apache License 2.0, https://www.apache.org/licenses/LICENSE-2.0. Converted to ONNX by RapidOCR.
