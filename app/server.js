require("dotenv").config();
const session = require("express-session");
const pgSession = require("connect-pg-simple")(session);
const pool = require("./db/pool");
const path = require("path");
const express = require("express");
const authRoutes = require("./routes/auth");
const groupRoutes = require("./routes/groups");
const threadRoutes = require("./routes/threads");
const uploadRoutes = require("./routes/uploads");
const citationRoutes = require("./routes/citations");
const catalogRoutes = require("./routes/catalog");
const parseId = require("./utils/parseId");
const requireBookAccess = require("./middleware/bookAccess");
const http = require("http");
const setupLive = require("./live");
const app = express();

// trust render
app.set("trust proxy", 1);

const sessionMiddleware = session({
    store: new pgSession({
      pool: pool,
      tableName: "session",
    }),
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 24 * 7,
    },
  });

app.use(sessionMiddleware);
app.use("/api/uploads", uploadRoutes);
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.use("/api/auth", authRoutes);
app.use("/api/catalog", catalogRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/groups/:groupId", threadRoutes);
app.use("/api/groups/:groupId", citationRoutes);

// Insert cap on books on homepage
const BOOKS_DEFAULT_LIMIT = 10;
const BOOKS_MAX_LIMIT = 50;

app.get("/api/books", async (req, res) => {
  const limit = Math.min(
    parseId(req.query.limit ?? "") || BOOKS_DEFAULT_LIMIT,
    BOOKS_MAX_LIMIT
  );
  const offset = parseId(req.query.offset ?? "") ?? 0;
  try {
    const result = await pool.query(
      `SELECT b.id, b.title, b.author,
              (SELECT count(*) FROM sections s WHERE s.book_id = b.id)::int AS chapters,
              (SELECT count(*) FROM groups g
                 WHERE g.book_id = b.id AND NOT g.is_public)::int AS groups,
              (SELECT g.id FROM groups g
                 WHERE g.book_id = b.id AND g.is_public) AS public_group_id
       FROM books b
       WHERE NOT b.is_private
       ORDER BY b.title, b.id
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    const total = await pool.query("SELECT count(*)::int AS n FROM books WHERE NOT is_private");
    res.json({ books: result.rows, total: total.rows[0].n });
  } catch (error) {
    console.error("Book list error:", error);
    res.status(500).json({ error: "Unable to load books" });
  }
});

// Recent activity from public discussions only
app.get("/api/discussions/recent", async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        t.id AS thread_id,
        t.book_id,
        t.group_id,
        b.title AS book_title,
        s.seq AS section_seq,
        p.label AS passage_label,
        p.id AS passage_id,
        LEFT(first_comment.body, 300) AS preview,
        u.username,
        activity.reply_count,
        activity.last_activity
      FROM threads t
      JOIN groups g ON g.id = t.group_id
      JOIN books b ON b.id = t.book_id
      LEFT JOIN passages p ON p.id = t.passage_id
      LEFT JOIN sections s ON s.id = p.section_id
      JOIN LATERAL (
        SELECT body, user_id
        FROM comments
        WHERE thread_id = t.id
        ORDER BY created_at, id
        LIMIT 1
      ) first_comment ON true
      LEFT JOIN users u ON u.id = first_comment.user_id
      JOIN LATERAL (
        SELECT
          GREATEST(COUNT(*) - 1, 0)::int AS reply_count,
          MAX(created_at) AS last_activity
        FROM comments
        WHERE thread_id = t.id
      ) activity ON true
      WHERE g.is_public = true
        AND b.is_private = false
        AND g.book_id = t.book_id
      ORDER BY activity.last_activity DESC, t.id DESC
      LIMIT 6
    `);

    res.json({ discussions: result.rows });
  } catch (error) {
    console.error("Recent discussions error:", error);
    res.status(500).json({
      error: "Unable to load recent discussions",
    });
  }
});

// Book info + table of contents
app.get("/api/books/:id", requireBookAccess, async (req, res) => {
  const id = parseId(req.params.id);
  if (id === null) {
    return res.status(400).json({ error: "Invalid book" });
  }
  try {
    const book = await pool.query(
      "SELECT id, title, author FROM books WHERE id = $1",
      [id]
    );
    if (book.rows.length === 0) {
      return res.status(404).json({ error: "Book not found" });
    }
    const sections = await pool.query(
      "SELECT seq, title FROM sections WHERE book_id = $1 ORDER BY seq",
      [id]
    );
    res.json({ ...book.rows[0], sections: sections.rows });
  } catch (error) {
    console.error("Book fetch error:", error);
    res.status(500).json({ error: "Unable to load book" });
  }
});

// one sections passages + prev/next
app.get("/api/books/:id/sections/:seq", requireBookAccess, async (req, res) => {
  const id = parseId(req.params.id);
  const seq = parseId(req.params.seq);
  if (id === null || seq === null) {
    return res.status(400).json({ error: "Invalid book or section" });
  }
  try {
    const section = await pool.query(
      `SELECT s.id, s.seq, s.title, b.title AS book_title, b.author
       FROM sections s JOIN books b ON b.id = s.book_id
       WHERE s.book_id = $1 AND s.seq = $2`,
      [id, seq]
    );
    if (section.rows.length === 0) {
      return res.status(404).json({ error: "Section not found" });
    }
    const s = section.rows[0];

    const passages = await pool.query(
      `SELECT id, seq, body, label, is_verse
      FROM passages
      WHERE section_id = $1
      ORDER BY seq`,
      [s.id]
    );
    const neighbors = await pool.query(
      `SELECT
         (SELECT max(seq) FROM sections WHERE book_id = $1 AND seq < $2) AS prev,
         (SELECT min(seq) FROM sections WHERE book_id = $1 AND seq > $2) AS next`,
      [id, seq]
    );

    res.json({
      book: { id, title: s.book_title, author: s.author },
      section: { seq: s.seq, title: s.title },
      passages: passages.rows,
      prev: neighbors.rows[0].prev,
      next: neighbors.rows[0].next,
    });
  } catch (error) {
    console.error("Section fetch error:", error);
    res.status(500).json({ error: "Unable to load section" });
  }
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "auth.html"));
});

app.get("/join/:code", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "join.html"));
});

app.get("/groups", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "groups.html"));
});

app.get("/groups/:groupId/settings", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "settings.html"));
});

app.get("/upload", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "upload.html"));
});

app.get(["/read/:id", "/read/:id/:section"], (req, res) => {
  res.sendFile(path.join(__dirname, "public", "reader.html"));
});

app.get("/library", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "library.html"));
});

app.get("/add-text", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "add-text.html"));
});

const port = process.env.PORT || 3000;

// socket.io needs the raw http server, not just the express app
const server = http.createServer(app);
const io = setupLive(server, sessionMiddleware);
// routes reach it with req.app.get("io")
app.set("io", io);

server.listen(port, () => {
  console.log(`Listening at: http://localhost:${port}`);
});