const test = require("node:test");
const assert = require("node:assert/strict");

const {
  extractCitations,
} = require("../app/utils/citations");

test("Extracts prose citation labels", () => {
  assert.deepEqual(
    extractCitations("See [[1.2]] and [[2.3]]."),
    ["1.2", "2.3"]
  );
});

test("Extracts drama citation labels", () => {
  assert.deepEqual(
    extractCitations("Compare [[3.1.78]] and [[5.2.10]]."),
    ["3.1.78", "5.2.10"]
  );
});

test("Ignores malformed citation syntax", () => {
  assert.deepEqual(
    extractCitations("[[hello]] [[1]] [[-1.2]] [[1.2.3.4]]"),
    []
  );
});

test("Preserves repeated citation occurrences", () => {
  assert.deepEqual(
    extractCitations("[[1.2]] and again [[1.2]]"),
    ["1.2", "1.2"]
  );
});

test("Handles empty and non-string input", () => {
  for (const value of ["", null, undefined, 123]) {
    assert.deepEqual(extractCitations(value), []);
  }
});

test("Handles comments without citations", () => {
  assert.deepEqual(
    extractCitations("An ordinary discussion comment."),
    []
  );
});