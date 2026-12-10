const pool = require("../db/pool");
const parseId = require("../utils/parseId");

//public books are open to everyone
//a private book is only readable by its uploader or members of a group reading it
async function requireBookAccess(req, res, next) {
  const bookId = parseId(req.params.id);
  if (bookId === null) {
    return res.status(400).json({ error: "Invalid book" });
  }

  try {
    const result = await pool.query(
      `SELECT b.is_private,
              (b.uploaded_by = $2 OR EXISTS (
                 SELECT 1
                 FROM groups g
                 JOIN group_members m ON m.group_id = g.id
                 WHERE g.book_id = b.id AND m.user_id = $2
              )) AS can_read
       FROM books b
       WHERE b.id = $1`,
      [bookId, req.session.userId ?? null]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Book not found" });
    }

    const { is_private, can_read } = result.rows[0];
    if (is_private && !can_read) {
      return res.status(403).json({ error: "This text is private" });
    }

    next();
  } catch (error) {
    console.error("Book access error:", error);
    return res.status(500).json({ error: "Unable to verify access to this text" });
  }
}

module.exports = requireBookAccess;