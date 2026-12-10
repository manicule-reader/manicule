const pool = require("../db/pool");
const parseId = require("../utils/parseId");

async function requireGroupMember(req, res, next) {
  const groupId = parseId(req.params.groupId);

  if (groupId === null || groupId === 0) {
    return res.status(400).json({
      error: "Valid group ID is required",
    });
  }

  try {
    const result = await pool.query(
      `SELECT 1
       FROM groups g
       LEFT JOIN group_members m
         ON m.group_id = g.id AND m.user_id = $2
       WHERE g.id = $1
         AND (g.is_public OR m.user_id IS NOT NULL)`,
      [groupId, req.session.userId]
    );

    if (result.rows.length === 0) {
      return res.status(403).json({
        error: "You are not a member of this group",
      });
    }

    next();
  } catch (error) {
    console.error("Group authorization error:", error);

    return res.status(500).json({
      error: "Unable to verify group membership",
    });
  }
}

module.exports = requireGroupMember;