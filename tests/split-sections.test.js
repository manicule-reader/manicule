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

test("Drama contents do not create false scenes", () => {
  const sections = splitSections(
    [
      "Example Play",
      "Contents",
      "ACT I\nScene I. A room",
      "ACT V\nScene II. A castle",
      "Dramatis Personæ",
      "HAMLET, Prince of Denmark",
      "ACT I",
      "SCENE I. A room.",
      "First line.",
      "ACT V",
      "SCENE II. A castle.",
      "Final line.",
    ].join("\n\n")
  );

  const dramaPassages = sections
    .flatMap(s => s.passages)
    .filter(p => p.label.split(".").length === 3);

  assert.deepEqual(
    dramaPassages.map(p => p.label),
    ["1.1.1", "5.2.1"]
  );

  assert.equal(
    dramaPassages[1].body,
    "Final line."
  );

  assert.ok(
    sections.some(s => s.title === "Dramatis Personae")
  );
});

test("Drama prologue preserves verse line breaks", () => {
  const sections = splitSections(
    [
      "THE PROLOGUE",
      "First line\nSecond line",
      "ACT I",
      "SCENE I",
      "Opening dialogue.",
    ].join("\n\n")
  );

  const prologue = sections.find(
    s => s.title === "Prologue"
  );

  assert.ok(prologue);
  assert.equal(
    prologue.passages[0].body,
    "First line\nSecond line"
  );
  assert.equal(prologue.passages[0].is_verse, true);
});

test("Contents without a cast list are retained", () => {
  const sections = splitSections(
    "Contents\n\nIntroduction to the book.\n\n" +
    "CHAPTER I\n\nFirst paragraph."
  );

  assert.ok(
    sections.flatMap(s => s.passages)
      .some(p => p.body === "Contents")
  );
});