// Entry point so `node --test backend/tests/` runs every *.test.js in this folder.
// (Node's test runner treats a directory argument as a module to load, which resolves here.)
const fs = require("fs");
const path = require("path");

for (const file of fs.readdirSync(__dirname).sort()) {
  if (file.endsWith(".test.js")) {
    require(path.join(__dirname, file));
  }
}
