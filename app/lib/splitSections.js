// Markers that wrap the actual Gutenberg book text.
const START_RE = /^\*\*\* ?START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*$/im;
const END_RE = /^\*\*\* ?END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*$/im;

// General section headings, excluding drama-specific headings.
const KEYWORD_HEADING_RE = /^(chapter|book|part|volume|letter|canto|stave|section)\s+(the\s+)?([ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b.{0,60}$/i;

const ROMAN_HEADING_RE = /^[IVXLCDM]+\.?$/;

// Only canonical Roman numerals are accepted.
const VALID_ROMAN_RE = /^(?=[MDCLXVI]+$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

const CAST_HEADING_RE = /^(?:dramatis person[æa]e?|characters|persons of the play)\.?$/i;
const PROLOGUE_HEADING_RE = /^(?:the )?prologue\.?$/i;

function stripBoilerplate(raw) {
  let text = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");

  const start = START_RE.exec(text);

  if (start) {
    text = text.slice(start.index + start[0].length);
  }

  const end = END_RE.exec(text);

  if (end) {
    text = text.slice(0, end.index);
  }

  return text.trim();
}

function headingTitle(block) {
  const lines = block
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean);

  if (lines.length === 0 || lines.length > 3) {
    return null;
  }

  const joined = lines.join(" ");

  if (joined.length > 100) {
    return null;
  }

  if (KEYWORD_HEADING_RE.test(lines[0])) {
    return joined;
  }

  if (
    ROMAN_HEADING_RE.test(lines[0]) &&
    headingNumber(lines[0].replace(/\.$/, "")) !== null
  ) {
    return joined;
  }

  return null;
}

function cleanTitle(title) {
  let result = title
    .replace(/[\[\]]/g, "")
    .replace(/\.\s*$/, "")
    .trim();

  if (
    KEYWORD_HEADING_RE.test(result) ||
    /^(act|scene)\s+/i.test(result)
  ) {
    result = result.replace(
      /^[A-Za-z]+/,
      word => word[0].toUpperCase() +
        word.slice(1).toLowerCase()
    );
  }

  return result;
}

// Convert Arabic or valid Roman numerals to numbers.
function headingNumber(value) {
  if (/^\d+$/.test(value)) {
    const number = Number(value);

    return Number.isSafeInteger(number) && number > 0
      ? number
      : null;
  }

  const roman = value.toUpperCase();

  if (!VALID_ROMAN_RE.test(roman)) {
    return null;
  }

  const values = {
    I: 1,
    V: 5,
    X: 10,
    L: 50,
    C: 100,
    D: 500,
    M: 1000,
  };

  const chars = roman.split("");

  return chars.reduce((total, char, index) => {
    const current = values[char];
    const next = values[chars[index + 1]] || 0;

    return total + (current < next ? -current : current);
  }, 0);
}

// Recognize complete Act and Scene headings.
//
// Examples:
// ACT II
// Act 2
// SCENE III.
// Scene I. A room in the castle.
//
// Ordinary prose such as "act I had witnessed"
// must not be recognized as a drama heading.
function dramaHeading(line) {
  const text = line.trim();

  const match = text.match(
    /^(act|scene)\s+([ivxlcdm]+|\d+)(.*)$/i
  );

  if (!match) {
    return null;
  }

  const type = match[1].toLowerCase();
  const number = headingNumber(match[2]);
  const suffix = match[3].trim();

  if (number === null) {
    return null;
  }

  // Reject words that only begin with Roman numeral letters.
  if (match[3] && /^[A-Za-z0-9]/.test(match[3])) {
    return null;
  }

  // A heading must end after the number or use punctuation
  // to separate the number from its descriptive title.
  if (suffix && !/^[.:\-–—]/.test(suffix)) {
    return null;
  }

  return {
    type,
    number,
  };
}

// Remove a redundant drama contents list when a cast list follows.
// The reader generates its own table of contents.
function stripDramaContents(text) {
  const contents =
    /^[ \t]*(?:table of )?contents[ \t]*\.?[ \t]*$/im.exec(text);

  if (!contents) {
    return text;
  }

  const afterContents = text.slice(
    contents.index + contents[0].length
  );

  const cast =
    /^[ \t]*(?:dramatis person[æa]e?|characters|persons of the play)[ \t]*\.?[ \t]*$/im.exec(
      afterContents
    );

  if (!cast) {
    return text;
  }

  const contentsBody = afterContents.slice(0, cast.index);

  const headings = contentsBody
    .split("\n")
    .map(dramaHeading)
    .filter(Boolean);

  if (
    !headings.some(heading => heading.type === "act") ||
    !headings.some(heading => heading.type === "scene")
  ) {
    return text;
  }

  return (
    text.slice(0, contents.index).trimEnd() +
    "\n\n" +
    afterContents.slice(cast.index).trimStart()
  );
}

function splitSections(raw, options = {}) {
  const text = stripDramaContents(stripBoilerplate(raw));

  const blocks = text
    .split(/\n\s*\n/)
    .map(block => block.trim())
    .filter(Boolean);

  // Only inspect heading positions at the beginning of blocks.
  // Consecutive Act and Scene headings are also supported.
  const headings = [];

  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map(line => line.trim())
      .filter(Boolean);

    for (const line of lines) {
      const heading = dramaHeading(line);

      if (!heading) {
        break;
      }

      headings.push(heading);
    }
  }

  const isDrama =
    headings.some(heading => heading.type === "act") &&
    headings.some(heading => heading.type === "scene");

  const sections = [];

  let current = null;
  let act = 1;
  let scene = 1;
  let dramaStarted = false;

  function startSection(title, dramaPrefix = null) {
    current = {
      title,
      dramaPrefix,
      passages: [],
    };

    sections.push(current);
  }

  for (const block of blocks) {
    if (/^\[Illustration.*\]$/is.test(block)) {
      continue;
    }

    const lines = block
      .split("\n")
      .map(line => line.trim())
      .filter(Boolean);

    if (lines.length === 0) {
      continue;
    }

    if (isDrama) {
      const firstLine = lines[0];

      // Cast lists and introductory prologues are front matter.
      // Once the play begins, these words may be speaker names.
      if (!dramaStarted) {
        if (CAST_HEADING_RE.test(firstLine)) {
          startSection("Dramatis Personae");
          lines.shift();
        } else if (PROLOGUE_HEADING_RE.test(firstLine)) {
          startSection("Prologue");
          lines.shift();
        }
      }

      if (lines.length === 0) {
        continue;
      }

      // Consume consecutive Act and Scene headings.
      while (lines.length > 0) {
        const heading = dramaHeading(lines[0]);

        if (!heading) {
          break;
        }

        const headingText = lines.shift();

        dramaStarted = true;

        if (heading.type === "act") {
          act = heading.number;
          scene = 1;

          // Act-level material such as a chorus or induction
          // belongs to the act, not to Front Matter.
          //
          // Empty act sections are removed later if a Scene
          // heading immediately follows.
          startSection(`Act ${act}`);
        } else {
          scene = heading.number;

          startSection(
            `Act ${act} — ${cleanTitle(headingText)}`,
            `${act}.${scene}`
          );
        }
      }

      if (lines.length === 0) {
        continue;
      }

      if (current?.dramaPrefix) {
        // Each non-empty source line receives its own label.
        for (const line of lines) {
          current.passages.push({
            body: line,
            is_verse: true,
          });
        }

        continue;
      }

      // Preserve act-level material without assigning it
      // a real scene number or interrupting the act.
      if (dramaStarted && current) {
        current.passages.push({
          body: lines.join("\n"),
          is_verse: true,
        });

        continue;
      }
    }

    const remaining = lines.join("\n");
    const title = headingTitle(remaining);

    if (title) {
      startSection(cleanTitle(title));
      continue;
    }

    if (!current) {
      startSection("Front Matter");
    }

    const preserveLines =
      options.preserveLines === true || isDrama;

    current.passages.push({
      body: preserveLines
        ? remaining
        : lines.join(" ").replace(/\s+/g, " "),
      is_verse: preserveLines,
    });
  }

  // Acts immediately followed by scenes do not need
  // separate empty entries in the table of contents.
  const nonEmpty = sections.filter(
    section => section.passages.length > 0
  );

  let passageSeq = 0;

  const usedLabels = new Set();
  const dramaLineCounts = new Map();

  return nonEmpty.map((section, index) => ({
    seq: index + 1,
    title: section.title,

    passages: section.passages.map((passage, passageIndex) => {
      let label;

      if (section.dramaPrefix) {
        const line =
          (dramaLineCounts.get(section.dramaPrefix) || 0) + 1;

        dramaLineCounts.set(section.dramaPrefix, line);

        label = `${section.dramaPrefix}.${line}`;
      } else {
        label = `${index + 1}.${passageIndex + 1}`;
      }

      if (usedLabels.has(label)) {
        throw new Error(`Duplicate passage label: ${label}`);
      }

      usedLabels.add(label);

      return {
        seq: ++passageSeq,
        body: passage.body,
        label,
        is_verse: passage.is_verse,
      };
    }),
  }));
}

module.exports = {
  stripBoilerplate,
  splitSections,
};