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

test("Gutenberg boilerplate is removed", () => {
  const sections = splitSections(
    "Metadata before book\n" +
    "*** START OF THE PROJECT GUTENBERG EBOOK TEST ***\n\n" +
    "CHAPTER I\n\nActual book content.\n\n" +
    "*** END OF THE PROJECT GUTENBERG EBOOK TEST ***\n" +
    "License information"
  );

  assert.equal(sections.length, 1);
  assert.equal(
    sections[0].passages[0].body,
    "Actual book content."
  );
});

test("Windows line endings are supported", () => {
  const sections = splitSections(
    "CHAPTER I\r\n\r\nFirst line\r\nsecond line."
  );

  assert.equal(
    sections[0].passages[0].body,
    "First line second line."
  );
});

test("Multiple acts can reuse scene numbers", () => {
  const sections = splitSections(
    "ACT I\n\nSCENE I\n\nFirst line.\n\n" +
    "ACT II\n\nSCENE I\n\nSecond line."
  );

  const labels = sections.flatMap(
    s => s.passages.map(p => p.label)
  );

  assert.deepEqual(labels, ["1.1.1", "2.1.1"]);
});

test("Consecutive act and scene headings are supported", () => {
  const sections = splitSections(
    "ACT IV\nSCENE II\n\nFirst line.\nSecond line."
  );

  assert.equal(sections[0].passages[0].label, "4.2.1");
  assert.equal(sections[0].passages[1].label, "4.2.2");
});

test("Poetry preserves separate stanzas", () => {
  const sections = splitSections(
    "First line\nSecond line\n\nThird line\nFourth line",
    { preserveLines: true }
  );

  const passages = sections[0].passages;

  assert.equal(passages.length, 2);
  assert.equal(passages[0].body, "First line\nSecond line");
  assert.equal(passages[1].body, "Third line\nFourth line");
  assert.equal(passages[0].label, "1.1");
  assert.equal(passages[1].label, "1.2");
});

test("Empty text produces no sections", () => {
  assert.deepEqual(splitSections(" \n\n "), []);
});

test("Prose front matter is retained", () => {
  const sections = splitSections(
    "Introduction to the book.\n\n" +
    "CHAPTER I\n\nFirst paragraph."
  );

  assert.equal(sections.length, 2);
  assert.equal(sections[0].title, "Front Matter");
  assert.equal(sections[1].passages[0].label, "2.1");
});