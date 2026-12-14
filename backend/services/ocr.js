const fs = require("fs");
const os = require("os");
const path = require("path");
const { createWorker } = require("tesseract.js");

// The English model (~10 MB) is downloaded once and cached in an app-owned folder
// (git-ignored), not the shared OS temp dir where another user could plant a file.
// On Vercel only /tmp is writable, and each function instance has its own /tmp.
const CACHE_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "tesseract-cache")
  : path.join(__dirname, "..", ".tesseract-cache");

// Named with require.resolve so Vercel's bundler ships the worker script
const WORKER_PATH = require.resolve("tesseract.js/src/worker-script/node/index.js");

// A stuck or very slow job is abandoned after this long and the worker replaced
const OCR_TIMEOUT_MS = 30 * 1000;

// One job runs at a time on the shared worker; at most this many may be running or
// waiting. Each holds its image (up to 4 MB) in memory, so the queue must be bounded.
const MAX_PENDING_JOBS = 4;

class OcrBusyError extends Error {
  constructor() {
    super("OCR queue is full");
    this.name = "OcrBusyError";
  }
}

class OcrTimeoutError extends Error {
  constructor() {
    super(`OCR took longer than ${OCR_TIMEOUT_MS} ms`);
    this.name = "OcrTimeoutError";
  }
}

// One shared worker: loading the model is slow, so it is created once and reused
let workerPromise = null;
let pendingJobs = 0;

const getWorker = () => {
  if (!workerPromise) {
    fs.mkdirSync(CACHE_DIR, { recursive: true, mode: 0o700 });
    const created = createWorker("eng", undefined, { cachePath: CACHE_DIR, workerPath: WORKER_PATH }).catch(
      (error) => {
        // Let the next request try again instead of caching the failure
        if (workerPromise === created) workerPromise = null;
        throw error;
      }
    );
    workerPromise = created;
  }
  return workerPromise;
};

// Replaces the worker that timed out. Only that exact worker is thrown away, so
// a late failure can never terminate a newer worker another request created.
const resetWorker = async (failed) => {
  if (workerPromise !== failed) return;
  workerPromise = null;

  try {
    const worker = await failed;
    await worker.terminate();
  } catch (error) {
    // Already broken; nothing more to clean up
  }
};

// Runs one OCR job; its timeout covers only its own run, not time spent queued
const runJob = async (buffer) => {
  const current = getWorker();
  let timer;

  try {
    const worker = await current;
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new OcrTimeoutError()), OCR_TIMEOUT_MS);
    });

    const { data } = await Promise.race([worker.recognize(buffer), timeout]);
    return (data && data.text ? data.text : "").trim();
  } catch (error) {
    if (error instanceof OcrTimeoutError) await resetWorker(current);
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

// Jobs run strictly one after another
let queue = Promise.resolve();

// Reads the text in an image held in memory. The buffer is never written to disk.
// A bad image only fails its own job: the worker is replaced only on a timeout.
const recognizeImage = (buffer) => {
  if (pendingJobs >= MAX_PENDING_JOBS) return Promise.reject(new OcrBusyError());
  pendingJobs++;

  const job = queue.then(() => runJob(buffer));
  queue = job.catch(() => {});

  return job.finally(() => {
    pendingJobs--;
  });
};

module.exports = { recognizeImage, OcrBusyError, OcrTimeoutError };
