const express = require("express");
const pool = require("../db/pool");
const parseId = require("../utils/parseId");
const requireAuth = require("../middleware/auth");
const { importText, UnsupportedFormatError } = require("../services/textService");

const router = express.Router();

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 50;
const MAX_QUERY = 200;

//english catalog texts we haven't downloaded yet, optionally matching a title/author search
//the import route below allows the same language, so change both together
//$1 is the ILIKE pattern, or null for no search
const AVAILABLE = `
  FROM catalog c
  WHERE c.language = 'en'
    AND NOT EXISTS (SELECT 1 FROM books b WHERE b.gutenberg_id = c.gutenberg_id)
    AND ($1::text IS NULL OR c.title ILIKE $1 OR c.author ILIKE $1)`;

//escape LIKE wildcards so a search for "100%" means the literal text
function likePattern(q) {
  return `%${q.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

router.get("/", async (req, res) => {
  const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (q.length > MAX_QUERY) {
    return res.status(400).json({ error: `Search must be ${MAX_QUERY} characters or fewer` });
  }

  const limit = Math.min(parseId(req.query.limit ?? "") || DEFAULT_LIMIT, MAX_LIMIT);
  const offset = parseId(req.query.offset ?? "") ?? 0;
  const pattern = q ? likePattern(q) : null;

  try {
    const result = await pool.query(
      `SELECT c.gutenberg_id AS id, c.title, c.author
       ${AVAILABLE}
       ORDER BY c.title, c.gutenberg_id
       LIMIT $2 OFFSET $3`,
      [pattern, limit, offset]
    );
    const total = await pool.query(`SELECT count(*)::int AS n ${AVAILABLE}`, [pattern]);

    res.json({ texts: result.rows, total: total.rows[0].n });
  } catch (error) {
    console.error("Catalog search error:", error);
    res.status(500).json({ error: "Unable to search the catalog" });
  }
});

//users with an import running, so each user downloads one text at a time
//in memory only, so it resets when the server restarts
const importing = new Set();

//download a catalog text and return where to read it
router.post("/:id/import", requireAuth, async (req, res) => {
  const gutenbergId = parseId(req.params.id);
  if (gutenbergId === null || gutenbergId === 0) {
    return res.status(400).json({ error: "Invalid text ID" });
  }

  const userId = req.session.userId;
  if (importing.has(userId)) {
    return res.status(429).json({ error: "Finish your current download first" });
  }
  importing.add(userId);

  try {
    const entry = await pool.query(
      "SELECT language FROM catalog WHERE gutenberg_id = $1",
      [gutenbergId]
    );
    if (entry.rows.length === 0) {
      return res.status(404).json({ error: "Text not found in the catalog" });
    }
    //same rule as the search above, since the chapter splitter only knows english headings
    if (entry.rows[0].language !== "en") {
      return res.status(422).json({ error: "Only English texts can be added right now" });
    }

    const existing = await pool.query(
      "SELECT 1 FROM books WHERE gutenberg_id = $1",
      [gutenbergId]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "This text has already been added" });
    }

    //importText builds the mirror url from the id's digits, so it needs a string
    const result = await importText(String(gutenbergId));
    if (result === null) {
      return res.status(502).json({ error: "Couldn't download this text from Project Gutenberg" });
    }
    //-1 means someone else imported it first, which is still a success for us

    const book = await pool.query(
      `SELECT b.id AS book_id, g.id AS public_group_id
       FROM books b
       LEFT JOIN groups g ON g.book_id = b.id AND g.is_public
       WHERE b.gutenberg_id = $1`,
      [gutenbergId]
    );

    return res.status(201).json({
      bookId: book.rows[0].book_id,
      publicGroupId: book.rows[0].public_group_id,
    });
  } catch (error) {
    if (error instanceof UnsupportedFormatError) {
      return res.status(422).json({ error: "We couldn't split this text into chapters" });
    }
    console.error("Catalog import error:", error);
    return res.status(500).json({ error: "Unable to add this text" });
  } finally {
    importing.delete(userId);
  }
});

module.exports = router;
