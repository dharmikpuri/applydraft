const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

// Load-only check: requiring the service must not start a worker or download the
// language model (that happens lazily on the first recognizeImage call).
describe("ocr service", () => {
  it("loads tesseract.js and exports recognizeImage", () => {
    const ocr = require("../services/ocr");
    assert.equal(typeof ocr.recognizeImage, "function");
  });
});
