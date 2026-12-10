const express = require("express");
const pool = require("../db/pool");
const parseId = require("../utils/parseId");

const router = express.Router();

const DEFAULT_LIMIT = 25;
const MAX_LIMIT = 50;
const MAX_QUERY = 200;

//english catalog texts we haven't downloaded yet, optionally matching a title/author search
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

module.exports = router;
