//markers that wrap the real book text
const START_RE = /^\*\*\* ?START OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*$/im;
const END_RE = /^\*\*\* ?END OF (?:THE|THIS) PROJECT GUTENBERG EBOOK.*$/im;

//heading like "CHAPTER IV", "Book 2", "PART THE FIRST", optionally with a title on the same line
const KEYWORD_HEADING_RE = /^(chapter|book|part|volume|letter|act|scene|canto|stave|section)\s+(the\s+)?([ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\b.{0,60}$/i;
//bare roman numeral heading like "XII." (case sensitive so ordinary words are not matched)
const ROMAN_HEADING_RE = /^[IVXLCDM]+\.?$/;

function stripBoilerplate(raw) {
  let text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const start = START_RE.exec(text);
  if (start) text = text.slice(start.index + start[0].length);
  const end = END_RE.exec(text);
  if (end) text = text.slice(0, end.index);
  return text.trim();
}

function headingTitle(block) {
  //a heading block is short: the heading line plus at most a subtitle line or two
  const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0 || lines.length > 3) return null;
  const joined = lines.join(' ');
  if (joined.length > 100) return null;
  if (KEYWORD_HEADING_RE.test(lines[0]) || ROMAN_HEADING_RE.test(lines[0])) return joined;
  return null;
}

//"Chapter I.]" -> "Chapter I", "CHAPTER XIV." -> "Chapter XIV"
function cleanTitle(title) {
  let t = title.replace(/[\[\]]/g, '').replace(/\.\s*$/, '').trim();
  //only fix the casing of the leading keyword, so roman numerals and subtitles are left alone
  if (KEYWORD_HEADING_RE.test(t)) {
    t = t.replace(/^[A-Za-z]+/, w => w[0].toUpperCase() + w.slice(1).toLowerCase());
  }
  return t;
}

// Convert Arabic or Roman numerals to numbers.
function headingNumber(value) {
  if (/^\d+$/.test(value)) {
    const number = Number(value);
    return Number.isSafeInteger(number) && number > 0
      ? number
      : null;
  }

  const values = {
    I: 1, V: 5, X: 10, L: 50,
    C: 100, D: 500, M: 1000,
  };

  const chars = value.toUpperCase().split("");

  if (!chars.every(c => values[c])) return null;

  return chars.reduce((total, c, i) => {
    const current = values[c];
    const next = values[chars[i + 1]] || 0;

    return total + (current < next ? -current : current);
  }, 0);
}

function dramaHeading(line) {
  const match = line.trim().match(
    /^(act|scene)\s+([ivxlcdm]+|\d+)\b/i
  );

  if (!match) return null;

  const number = headingNumber(match[2]);

  if (number === null) return null;

  return {
    type: match[1].toLowerCase(),
    number,
  };
}

// Remove a redundant drama contents list when a cast list follows.
// The reader generates its own table of contents.
function stripDramaContents(text) {
  const contents = /^[ \t]*(?:table of )?contents[ \t]*\.?[ \t]*$/im.exec(text);

  if (!contents) return text;

  const afterContents = text.slice(
    contents.index + contents[0].length
  );

  const cast = /^[ \t]*(?:dramatis person[æa]e?|characters|persons of the play)[ \t]*\.?[ \t]*$/im.exec(
    afterContents
  );

  if (!cast) return text;

  const contentsBody = afterContents.slice(0, cast.index);

  const headings = contentsBody
    .split("\n")
    .map(dramaHeading)
    .filter(Boolean);

  if (
    !headings.some(h => h.type === "act") ||
    !headings.some(h => h.type === "scene")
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
    .map(b => b.trim())
    .filter(Boolean);

  const headings = text
    .split("\n")
    .map(dramaHeading)
    .filter(Boolean);

  const isDrama =
    headings.some(h => h.type === "act") &&
    headings.some(h => h.type === "scene");

  const sections = [];

  let current = null;
  let act = 1;
  let scene = 1;

  function startSection(title, dramaPrefix = null) {
    current = {
      title,
      dramaPrefix,
      passages: [],
    };

    sections.push(current);
  }

  for (const block of blocks) {
    if (/^\[Illustration.*\]$/is.test(block)) continue;

    const lines = block
      .split("\n")
      .map(line => line.trim())
      .filter(Boolean);

    // Preserve Act and Scene information for plays.
    if (isDrama) {
      const firstLine = lines[0];

      if (
        /^(?:dramatis person[æa]e?|characters|persons of the play)\.?$/i.test(
          firstLine
        )
      ) {
        startSection("Dramatis Personae");
        lines.shift();
      } else if (/^(?:the )?prologue\.?$/i.test(firstLine)) {
        startSection("Prologue");
        lines.shift();
      }

      if (lines.length === 0) continue;
      while (lines.length > 0) {
        const heading = dramaHeading(lines[0]);

        if (!heading) break;

        const headingText = lines.shift();

        if (heading.type === "act") {
          act = heading.number;
          scene = 1;
          current = null;
        } else {
          scene = heading.number;

          startSection(
            `Act ${act} — ${cleanTitle(headingText)}`,
            `${act}.${scene}`
          );
        }
      }

      if (lines.length === 0) continue;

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

  const nonEmpty = sections.filter(
    s => s.passages.length > 0
  );

  let passageSeq = 0;
  const usedLabels = new Set();
  const dramaLineCounts = new Map();

  return nonEmpty.map((s, i) => ({
    seq: i + 1,
    title: s.title,

    passages: s.passages.map((p, index) => {
      let label;

      if (s.dramaPrefix) {
        const line =
          (dramaLineCounts.get(s.dramaPrefix) || 0) + 1;

        dramaLineCounts.set(s.dramaPrefix, line);

        label = `${s.dramaPrefix}.${line}`;
      } else {
        label = `${i + 1}.${index + 1}`;
      }

      if (usedLabels.has(label)) {
        throw new Error(`Duplicate passage label: ${label}`);
      }

      usedLabels.add(label);

      return {
        seq: ++passageSeq,
        body: p.body,
        label,
        is_verse: p.is_verse,
      };
    }),
  }));
}

module.exports = { stripBoilerplate, splitSections };