const test = require("node:test");
const assert = require("node:assert/strict");

const { splitSections } = require("../app/lib/splitSections");

// ---------- Existing parser tests ----------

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
    section => section.passages.map(passage => passage.label)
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
    section => section.passages.map(passage => passage.label)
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
    .flatMap(section => section.passages)
    .filter(passage => passage.label.split(".").length === 3);

  assert.deepEqual(
    dramaPassages.map(passage => passage.label),
    ["1.1.1", "5.2.1"]
  );

  assert.equal(dramaPassages[1].body, "Final line.");

  assert.ok(
    sections.some(section => section.title === "Dramatis Personae")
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
    section => section.title === "Prologue"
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
    sections
      .flatMap(section => section.passages)
      .some(passage => passage.body === "Contents")
  );
});

// ---------- PR #60 review regression tests ----------

test("Act-level chorus does not become Front Matter", () => {
  const sections = splitSections(
    [
      "ACT I",
      "SCENE V",
      "End of the first act.",
      "ACT II",
      "CHORUS.\nNow old desire doth in his deathbed lie.",
      "SCENE I",
      "Beginning of the next scene.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 3);

  assert.equal(sections[1].title, "Act 2");

  assert.equal(
    sections[1].passages[0].body,
    "CHORUS.\nNow old desire doth in his deathbed lie."
  );

  assert.equal(sections[1].passages[0].is_verse, true);

  assert.ok(
    !sections.some(section => section.title === "Front Matter")
  );
});

test("Act-level material does not disrupt scene labels", () => {
  const sections = splitSections(
    [
      "ACT I",
      "SCENE V",
      "First line.",
      "ACT II",
      "CHORUS.\nA chorus between scenes.",
      "SCENE I",
      "Second line.\nThird line.",
    ].join("\n\n")
  );

  assert.equal(sections[0].passages[0].label, "1.5.1");

  assert.equal(sections[2].passages[0].label, "2.1.1");
  assert.equal(sections[2].passages[1].label, "2.1.2");

  const labels = sections.flatMap(
    section => section.passages.map(passage => passage.label)
  );

  assert.equal(new Set(labels).size, labels.length);
});

test("Empty act sections are omitted", () => {
  const sections = splitSections(
    [
      "ACT I",
      "SCENE I",
      "First line.",
      "ACT II",
      "SCENE I",
      "Second line.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 2);

  assert.equal(sections[0].passages[0].label, "1.1.1");
  assert.equal(sections[1].passages[0].label, "2.1.1");
});

test("Wrapped prose containing act and scene remains prose", () => {
  const sections = splitSections(
    [
      "CHAPTER I",
      "The strange\nscene did not appear unusual.",
      "It reminded me of an\nact I had witnessed before.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 1);

  assert.equal(
    sections[0].passages[0].body,
    "The strange scene did not appear unusual."
  );

  assert.equal(
    sections[0].passages[1].body,
    "It reminded me of an act I had witnessed before."
  );

  assert.ok(
    sections[0].passages.every(passage => !passage.is_verse)
  );
});

test("Prose blocks beginning with act and scene are not headings", () => {
  const sections = splitSections(
    [
      "CHAPTER I",
      "scene did not appear unusual.",
      "act I had witnessed earlier that morning.",
      "The story continued\ninto the evening.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 1);
  assert.equal(sections[0].passages.length, 3);

  assert.equal(
    sections[0].passages[0].body,
    "scene did not appear unusual."
  );

  assert.equal(
    sections[0].passages[1].body,
    "act I had witnessed earlier that morning."
  );

  assert.equal(
    sections[0].passages[2].body,
    "The story continued into the evening."
  );

  assert.ok(
    sections[0].passages.every(passage => !passage.is_verse)
  );
});

test("Invalid Roman numerals do not trigger drama detection", () => {
  const sections = splitSections(
    [
      "CHAPTER I",
      "ACT DID",
      "SCENE CIVIL",
      "SCENE IIII",
      "This is still\nordinary prose.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 1);
  assert.equal(sections[0].passages.length, 4);

  assert.equal(
    sections[0].passages[3].body,
    "This is still ordinary prose."
  );

  assert.ok(
    sections[0].passages.every(passage => !passage.is_verse)
  );
});

test("Valid Roman and Arabic drama headings are supported", () => {
  const sections = splitSections(
    [
      "Act IV",
      "Scene II. A room in the castle.",
      "First line.",
      "ACT 5",
      "SCENE 3",
      "Second line.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 2);

  assert.equal(sections[0].passages[0].label, "4.2.1");
  assert.equal(sections[1].passages[0].label, "5.3.1");
});

test("PROLOGUE speaker remains inside the current scene", () => {
  const sections = splitSections(
    [
      "ACT III",
      "SCENE II",
      "HAMLET.\nWe shall hear the play.",
      "PROLOGUE.\nFor us, and for our tragedy,",
      "HAMLET.\n'Tis now the very witching time of night.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 1);

  const passages = sections[0].passages;

  assert.equal(passages.length, 6);
  assert.equal(passages[2].body, "PROLOGUE.");
  assert.equal(passages[2].label, "3.2.3");

  assert.equal(
    passages[5].body,
    "'Tis now the very witching time of night."
  );

  assert.equal(passages[5].label, "3.2.6");

  assert.ok(
    passages.every(passage => passage.label.startsWith("3.2."))
  );
});

test("Cast-list headings do not interrupt an existing scene", () => {
  const sections = splitSections(
    [
      "ACT I",
      "SCENE I",
      "First line.",
      "CHARACTERS.",
      "Second line.",
      "DRAMATIS PERSONAE.",
      "Third line.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 1);

  const passages = sections[0].passages;

  assert.equal(passages.length, 5);
  assert.equal(passages[1].body, "CHARACTERS.");
  assert.equal(passages[3].body, "DRAMATIS PERSONAE.");
  assert.equal(passages[4].label, "1.1.5");
});

test("Act-level induction preserves content before the first scene", () => {
  const sections = splitSections(
    [
      "ACT I",
      "INDUCTION.\nOpening lines of the act.",
      "SCENE I",
      "First scene dialogue.",
    ].join("\n\n")
  );

  assert.equal(sections.length, 2);
  assert.equal(sections[0].title, "Act 1");

  assert.equal(
    sections[0].passages[0].body,
    "INDUCTION.\nOpening lines of the act."
  );

  assert.equal(sections[0].passages[0].is_verse, true);

  assert.equal(sections[1].passages[0].label, "1.1.1");
});