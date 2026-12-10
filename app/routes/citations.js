const express = require("express");
const pool = require("../db/pool");
const requireAuth = require("../middleware/auth");
const requireGroupMember = require("../middleware/groupAuth");
const { extractCitations } = require("../utils/citations");

const router = express.Router({ mergeParams: true });
const guard = [requireAuth, requireGroupMember];

// Resolve citations within the group's current book.
router.get("/citations", guard, async (req, res) => {
  const groupId = Number(req.params.groupId);
  const labels = req.query.labels;

  if (typeof labels !== "string" || labels.length > 4000) {
    return res.status(400).json({
      error: "Valid citation labels are required",
    });
  }

  const requested = [...new Set(labels.split(","))];

  if (
    requested.length > 100 ||
    requested.some(
      label => !/^\d{1,10}(?:\.\d{1,10}){1,2}$/.test(label)
    )
  ) {
    return res.status(400).json({
      error: "Invalid citation labels",
    });
  }

  try {
    const result = await pool.query(
      `SELECT p.id, p.label, p.seq, p.body,
              p.book_id, p.is_verse,
              s.seq AS section_seq,
              s.title AS section_title
       FROM groups g
       JOIN passages p ON p.book_id = g.book_id
       JOIN sections s ON s.id = p.section_id
       WHERE g.id = $1
         AND p.label = ANY($2::text[])`,
      [groupId, requested]
    );

    return res.json({
      passages: result.rows,
    });
  } catch (error) {
    console.error("Citation lookup error:", error);

    return res.status(500).json({
      error: "Unable to resolve citations",
    });
  }
});

// Count references in comments belonging to the current book.
router.get("/citation-counts", guard, async (req, res) => {
  const groupId = Number(req.params.groupId);

  try {
    const comments = await pool.query(
      `SELECT c.body
       FROM comments c
       JOIN threads t ON t.id = c.thread_id
       JOIN groups g ON g.id = t.group_id
       WHERE g.id = $1
         AND t.book_id = g.book_id`,
      [groupId]
    );

    const passages = await pool.query(
      `SELECT p.id, p.label
       FROM passages p
       JOIN groups g ON g.book_id = p.book_id
       WHERE g.id = $1`,
      [groupId]
    );

    const passageIds = new Map(
      passages.rows.map(p => [p.label, p.id])
    );

    const counts = {};

    for (const comment of comments.rows) {
      for (const label of extractCitations(comment.body)) {
        const id = passageIds.get(label);

        if (id === undefined) continue;

        counts[id] = (counts[id] || 0) + 1;
      }
    }

    return res.json({ counts });
  } catch (error) {
    console.error("Citation count error:", error);

    return res.status(500).json({
      error: "Unable to load citation counts",
    });
  }
});

module.exports = router;