const express = require("express");
const crypto = require("crypto");
const pool = require("../db/pool");
const requireAuth = require("../middleware/auth");
const requireGroupMember = require("../middleware/groupAuth");

const router = express.Router();

router.post("/", requireAuth, async (req, res) => {
  const { name, book_id } = req.body;

  if (!name || !name.trim()) {
    return res.status(400).json({
      error: "Group name is required",
    });
  }

  const normalizedName = name.trim();

  if (normalizedName.length > 100) {
    return res.status(400).json({
      error: "Group name must be 100 characters or fewer",
    });
  }

  if (!Number.isInteger(book_id)) {
    return res.status(400).json({
      error: "Valid book ID is required",
    });
  }

    try {
    const bookResult = await pool.query(
      "SELECT id, is_private, uploaded_by FROM books WHERE id = $1",
      [book_id]
    );

    if (bookResult.rows.length === 0) {
      return res.status(404).json({
        error: "Book not found",
      });
    }

    //only the uploader can start new groups on a private text
    const book = bookResult.rows[0];
    if (book.is_private && book.uploaded_by !== req.session.userId) {
      return res.status(403).json({
        error: "This text is private",
      });
    }
  } catch (error) {
    console.error("Book lookup error:", error);

    return res.status(500).json({
      error: "Unable to verify book",
    });
  }

  const inviteCode = crypto.randomBytes(24).toString("hex");

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const groupResult = await client.query(
      `INSERT INTO groups (name, book_id, invite_code, owner_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, book_id, invite_code, owner_id, created_at`,
      [normalizedName, book_id, inviteCode, req.session.userId]
    );

    const group = groupResult.rows[0];

    await client.query(
      `INSERT INTO group_members (group_id, user_id)
       VALUES ($1, $2)`,
      [group.id, req.session.userId]
    );

    await client.query("COMMIT");

    return res.status(201).json({
      group,
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Create group error:", error);

    return res.status(500).json({
      error: "Unable to create group",
    });
  } finally {
    client.release();
  }
});

router.get("/", requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT
         g.id,
         g.name,
         g.book_id,
         b.title AS book_title,
         g.owner_id,
         g.created_at,
         COUNT(all_members.user_id)::INTEGER AS member_count
       FROM groups g
       JOIN group_members my_membership
         ON my_membership.group_id = g.id
       JOIN books b
         ON b.id = g.book_id
       LEFT JOIN group_members all_members
         ON all_members.group_id = g.id
       WHERE my_membership.user_id = $1
       GROUP BY g.id, b.title
       ORDER BY g.created_at DESC`,
      [req.session.userId]
    );

    return res.status(200).json({
      groups: result.rows,
    });
  } catch (error) {
    console.error("Get groups error:", error);

    return res.status(500).json({
      error: "Unable to retrieve groups",
    });
  }
});

router.post("/join/:code", requireAuth, async (req, res) => {
  const { code } = req.params;

  if (!code || code.length > 64) {
    return res.status(400).json({
      error: "Invalid invite code",
    });
  }

  try {
    const result = await pool.query(
      `SELECT id, name, book_id
       FROM groups
       WHERE invite_code = $1`,
      [code]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        error: "Invalid invite link",
      });
    }

    const group = result.rows[0];

    await pool.query(
      `INSERT INTO group_members (group_id, user_id)
       VALUES ($1, $2)
       ON CONFLICT (group_id, user_id) DO NOTHING`,
      [group.id, req.session.userId]
    );

    return res.status(200).json({
      message: "Group joined successfully",
      group,
    });
  } catch (error) {
    console.error("Join group error:", error);

    return res.status(500).json({
      error: "Unable to join group",
    });
  }
});

// Retrieve group settings and member information
router.get("/:groupId/settings", requireAuth, requireGroupMember, async (req, res) => {
  const groupId = Number(req.params.groupId);

  try {
    const groupResult = await pool.query(
      `SELECT
         g.id,
         g.name,
         g.book_id,
         g.invite_code,
         g.owner_id,
         b.title AS book_title,
         b.author AS book_author
       FROM groups g
       JOIN books b ON b.id = g.book_id
       WHERE g.id = $1`,
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({
        error: "Group not found",
      });
    }

    const group = groupResult.rows[0];

    const membersResult = await pool.query(
      `SELECT
         u.id,
         u.username,
         (u.id = g.owner_id) AS is_owner
       FROM group_members gm
       JOIN users u ON u.id = gm.user_id
       JOIN groups g ON g.id = gm.group_id
       WHERE gm.group_id = $1
       ORDER BY is_owner DESC, u.username`,
      [groupId]
    );

    return res.json({
      group,
      members: membersResult.rows,
      is_owner: group.owner_id === req.session.userId,
    });
  } catch (error) {
    console.error("Group settings error:", error);

    return res.status(500).json({
      error: "Unable to load group settings",
    });
  }
});

// Change the group's current book (owner only)
router.patch("/:groupId/book", requireAuth, requireGroupMember, async (req, res) => {
  const groupId = Number(req.params.groupId);
  const { book_id } = req.body;

  if (
    !Number.isInteger(book_id) ||
    book_id <= 0 ||
    book_id > 2147483647
  ) {
    return res.status(400).json({
      error: "Valid book ID is required",
    });
  }

  try {
    const groupResult = await pool.query(
      "SELECT owner_id FROM groups WHERE id = $1",
      [groupId]
    );

    if (groupResult.rows.length === 0) {
      return res.status(404).json({
        error: "Group not found",
      });
    }

    if (groupResult.rows[0].owner_id !== req.session.userId) {
      return res.status(403).json({
        error: "Only the group owner can change the text",
      });
    }

      const bookResult = await pool.query(
      "SELECT id, is_private, uploaded_by FROM books WHERE id = $1",
      [book_id]
    );

    if (bookResult.rows.length === 0) {
      return res.status(404).json({
        error: "Book not found",
      });
    }
    const book = bookResult.rows[0];
    if (book.is_private && book.uploaded_by !== req.session.userId) {
      return res.status(403).json({
        error: "This text is private",
      });
    }

    const result = await pool.query(
      `UPDATE groups
       SET book_id = $1
       WHERE id = $2 AND owner_id = $3
       RETURNING id, name, book_id, owner_id`,
      [book_id, groupId, req.session.userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({
        error: "Unable to change the group's text",
      });
    }

    return res.json({
      message: "Group text updated",
      group: result.rows[0],
    });
  } catch (error) {
    console.error("Change group book error:", error);

    return res.status(500).json({
      error: "Unable to change group text",
    });
  }
});

router.get("/:groupId", requireAuth, requireGroupMember, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT
            g.id,
            g.name,
            g.book_id,
            g.owner_id,
            g.created_at
            FROM groups g
            WHERE g.id = $1`,
            [req.params.groupId]
        );
        return res.status(200).json({
            group: result.rows[0],
        });
    } catch (error) {
        console.error("Get group error:", error);
        return res.status(500).json({
            error: "Unable to retrieve group",
        });
    }
});

module.exports = router;