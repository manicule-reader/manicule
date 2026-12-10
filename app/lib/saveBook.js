const crypto = require("crypto");
const pool = require("../db/pool");

//inserts a book's sections and passages
//sections is the numbered output of splitSections: [{ seq, title, passages: [{ seq, body }] }]
async function insertSections(client, bookId, sections) {
  //unnest turns the arrays into rows, so this is one insert no matter how many sections
  const sectionRes = await client.query(
    `INSERT INTO sections (book_id, seq, title)
     SELECT $1, * FROM unnest($2::int[], $3::text[])
     RETURNING id, seq`,
    [bookId, sections.map(s => s.seq), sections.map(s => s.title)]
  );
  //map each section seq to the id the db gave it
  const sectionIdBySeq = new Map(sectionRes.rows.map(r => [r.seq, r.id]));

  const sectionIds = [];
  const seqs = [];
  const bodies = [];
  const labels = [];
  const verseFlags = [];

  for (const s of sections) {
    for (const [index, p] of s.passages.entries()) {
      sectionIds.push(sectionIdBySeq.get(s.seq));
      seqs.push(p.seq);
      bodies.push(p.body);
      labels.push(p.label ?? `${s.seq}.${index + 1}`);
      verseFlags.push(p.is_verse ?? false);
    }
  }

  await client.query(
    `INSERT INTO passages
      (book_id, section_id, seq, body, label, is_verse)
    SELECT $1, * FROM unnest(
      $2::int[],
      $3::int[],
      $4::text[],
      $5::text[],
      $6::boolean[]
    )`,
    [bookId, sectionIds, seqs, bodies, labels, verseFlags]
  );
}

//writes a gutenberg book, its sections, its passages and its public group in one transaction
//returns the new book id, or null if the book was already in the db
async function saveBook({ gutenbergId, title, author, sections }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bookRes = await client.query(
      `INSERT INTO books (gutenberg_id, title, author)
       VALUES ($1, $2, $3)
       ON CONFLICT (gutenberg_id) DO NOTHING
       RETURNING id`,
      [gutenbergId, title, author]
    );
    //no row back means another request already imported this book
    if (bookRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }
    const bookId = bookRes.rows[0].id;

    await insertSections(client, bookId, sections);

    //every imported text gets one open discussion group (no owner)
    await client.query(
      `INSERT INTO groups (name, book_id, invite_code, is_public)
       VALUES ('Public discussion', $1, $2, true)`,
      [bookId, `public-${bookId}`]
    );

    await client.query('COMMIT');
    return bookId;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

//writes a user's private upload plus the one group that can read it, in one transaction
//no public group: private texts are only reachable through an invite
//returns { bookId, groupId, inviteCode }
async function saveUpload({ title, author, sections, userId, groupName }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bookRes = await client.query(
      `INSERT INTO books (title, author, uploaded_by, is_private)
       VALUES ($1, $2, $3, true)
       RETURNING id`,
      [title, author, userId]
    );
    const bookId = bookRes.rows[0].id;

    await insertSections(client, bookId, sections);

    const inviteCode = crypto.randomBytes(24).toString("hex");
    const groupRes = await client.query(
      `INSERT INTO groups (name, book_id, invite_code, owner_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id`,
      [groupName, bookId, inviteCode, userId]
    );
    const groupId = groupRes.rows[0].id;

    await client.query(
      `INSERT INTO group_members (group_id, user_id) VALUES ($1, $2)`,
      [groupId, userId]
    );

    await client.query('COMMIT');
    return { bookId, groupId, inviteCode };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { saveBook, saveUpload };