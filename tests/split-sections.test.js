const test = require("node:test");
const assert = require("node:assert/strict");
const { splitSections } = require("../app/lib/splitSections");

test("Prose joins hard-wrapped lines", () => {
  const sections = splitSections(
    "CHAPTER I\n\nThis is a long\nparagraph of prose."
  );

  assert.equal(
    sections[0].passages[0].body,
    "This is a long paragraph of prose."
  );

  assert.equal(sections[0].passages[0].is_verse, false);
});

test("Paragraph labels restart in each chapter", () => {
  const sections = splitSections(
    "CHAPTER I\n\nFirst paragraph.\n\nSecond paragraph." +
    "\n\nCHAPTER II\n\nThird paragraph."
  );

  assert.equal(sections[0].passages[0].label, "1.1");
  assert.equal(sections[0].passages[1].label, "1.2");
  assert.equal(sections[1].passages[0].label, "2.1");

  assert.equal(sections[1].passages[0].seq, 3);
});

test("Drama uses act.scene.line labels", () => {
  const sections = splitSections(
    "ACT III\n\nSCENE I\n\n" +
    "To be, or not to be,\n" +
    "That is the question."
  );

  assert.equal(sections[0].passages[0].label, "3.1.1");
  assert.equal(sections[0].passages[1].label, "3.1.2");
  assert.equal(sections[0].passages[0].is_verse, true);
});

test("Verse mode preserves line breaks", () => {
  const sections = splitSections(
    "First line\nSecond line\nThird line",
    { preserveLines: true }
  );

  assert.equal(
    sections[0].passages[0].body,
    "First line\nSecond line\nThird line"
  );

  assert.equal(sections[0].passages[0].is_verse, true);
});

test("Drama labels remain unique across scenes", () => {
  const sections = splitSections(
    "ACT I\n\nSCENE I\n\nFirst line.\n\n" +
    "SCENE II\n\nSecond line."
  );

  const labels = sections.flatMap(
    s => s.passages.map(p => p.label)
  );

  assert.deepEqual(labels, ["1.1.1", "1.2.1"]);
  assert.equal(new Set(labels).size, labels.length);
});