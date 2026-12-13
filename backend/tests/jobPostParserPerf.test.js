const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { parseJobPost } = require("../utils/jobPostParser");

// Adversarial inputs at the 20,000-character limit. Parsing runs on the event loop,
// so each must finish quickly instead of backtracking quadratically.
const MAX_MS = 100;

const PAYLOADS = {
  "long email-like run": "a".repeat(20000),
  "long capitalised run": "A".repeat(20000),
  "hiring + spaces": `hiring${" ".repeat(19990)}now`,
  "role label + dots": `Role: ${".".repeat(19990)}x`,
  "spaced dots after @": `@a${" . bb".repeat(3999)}`,
  "company abbreviations": `Company: ${"co. ".repeat(5000)}`,
  "many short emails": "a@b.cc ".repeat(2857),
  "long space run": " ".repeat(20000),
  "hiring + spaces only": `hiring${" ".repeat(19994)}`,
  "dotted domain run": `a@${"b.".repeat(9999)}`,
  "capitalised words": "Aa ".repeat(6666),
  "role label + spaces": `Position: x${" ".repeat(19987)}at`,
  "company label + spaces": `Company: x${" ".repeat(19988)}at`,
  "hiring + separators": `hiring${" |".repeat(9997)}`,
  "hiring + colons": `hiring${":".repeat(19994)}`,
  "many hashtags": "#a ".repeat(6666),
};

describe("parseJobPost on adversarial input", () => {
  for (const [name, text] of Object.entries(PAYLOADS)) {
    it(`${name} finishes in under ${MAX_MS} ms`, () => {
      const start = process.hrtime.bigint();
      parseJobPost(text);
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      console.log(`  ${name}: ${ms.toFixed(1)} ms`);
      assert.ok(ms < MAX_MS, `${name} took ${ms.toFixed(1)} ms`);
    });
  }
});
