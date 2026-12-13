const fs = require("fs");
const os = require("os");
const path = require("path");
const { createWorker } = require("tesseract.js");

// The English model (~10 MB) is downloaded once and cached here, not in the repo
const CACHE_DIR = path.join(os.tmpdir(), "applydraft-tesseract");

// One shared worker: loading the model is slow, so it is created once and reused.
// Tesseract workers run one job at a time, so concurrent requests queue up.
let workerPromise = null;

const getWorker = () => {
  if (!workerPromise) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    workerPromise = createWorker("eng", undefined, { cachePath: CACHE_DIR }).catch(
      (error) => {
        // Let the next request try again instead of caching the failure
        workerPromise = null;
        throw error;
      }
    );
  }
  return workerPromise;
};

// Throws away a worker that failed mid-job so the next call starts fresh
const resetWorker = async () => {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;

  try {
    const worker = await pending;
    await worker.terminate();
  } catch (error) {
    // Already broken; nothing more to clean up
  }
};

// Reads the text in an image held in memory. The buffer is never written to disk.
const recognizeImage = async (buffer) => {
  const worker = await getWorker();

  try {
    const { data } = await worker.recognize(buffer);
    return (data && data.text ? data.text : "").trim();
  } catch (error) {
    await resetWorker();
    throw error;
  }
};

module.exports = { recognizeImage };
