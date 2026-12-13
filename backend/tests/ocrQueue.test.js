const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");

// Loads a fresh copy of services/ocr.js wired to a fake tesseract.js, so the
// queue logic can be tested without downloading the model or running real OCR.
const tesseractPath = require.resolve("tesseract.js");
const ocrPath = require.resolve("../services/ocr");

describe("ocr queue (fake worker)", () => {
  let ocr;
  let savedTesseract;
  let savedOcr;
  const fake = { created: 0, running: 0, maxRunning: 0, jobs: [] };

  before(() => {
    savedTesseract = require.cache[tesseractPath];
    savedOcr = require.cache[ocrPath];

    const worker = {
      recognize: (buffer) =>
        new Promise((resolve, reject) => {
          fake.running++;
          fake.maxRunning = Math.max(fake.maxRunning, fake.running);
          fake.jobs.push({
            buffer,
            finish: (text) => {
              fake.running--;
              resolve({ data: { text } });
            },
            fail: (error) => {
              fake.running--;
              reject(error);
            },
          });
        }),
      terminate: async () => {},
    };

    require.cache[tesseractPath] = {
      id: tesseractPath,
      filename: tesseractPath,
      loaded: true,
      exports: {
        createWorker: async () => {
          fake.created++;
          return worker;
        },
      },
    };
    delete require.cache[ocrPath];
    ocr = require(ocrPath);
  });

  after(() => {
    require.cache[tesseractPath] = savedTesseract;
    if (savedOcr) require.cache[ocrPath] = savedOcr;
    else delete require.cache[ocrPath];
  });

  // Lets queued promise callbacks run
  const tick = () => new Promise((resolve) => setImmediate(resolve));

  it("runs jobs one at a time and refuses a fifth while four are pending", async () => {
    const results = [1, 2, 3, 4].map((n) => ocr.recognizeImage(Buffer.from(`img${n}`)));
    await assert.rejects(ocr.recognizeImage(Buffer.from("img5")), ocr.OcrBusyError);

    for (let n = 1; n <= 4; n++) {
      await tick();
      assert.equal(fake.jobs.length, n, "the next job starts only after the previous one ends");
      fake.jobs[n - 1].finish(`  text ${n}  `);
    }

    assert.deepEqual(await Promise.all(results), ["text 1", "text 2", "text 3", "text 4"]);
    assert.equal(fake.maxRunning, 1);
  });

  it("accepts new jobs once the queue drains", async () => {
    const job = ocr.recognizeImage(Buffer.from("again"));
    await tick();
    fake.jobs[fake.jobs.length - 1].finish("ok");
    assert.equal(await job, "ok");
  });

  it("a bad image fails only its own job and keeps the worker", async () => {
    const bad = ocr.recognizeImage(Buffer.from("bad"));
    const good = ocr.recognizeImage(Buffer.from("good"));

    await tick();
    fake.jobs[fake.jobs.length - 1].fail(new Error("decode failed"));
    await assert.rejects(bad, /decode failed/);

    await tick();
    fake.jobs[fake.jobs.length - 1].finish("fine");
    assert.equal(await good, "fine");
    assert.equal(fake.created, 1, "the worker was not recreated");
  });
});
