// Recognize prose and drama passage references.
const CITATION_PATTERN =
  /\[\[(\d{1,10}(?:\.\d{1,10}){1,2})\]\]/g;

function extractCitations(body) {
  if (typeof body !== "string") return [];

  return Array.from(
    body.matchAll(CITATION_PATTERN),
    match => match[1]
  );
}

module.exports = { extractCitations };