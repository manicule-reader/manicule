const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

require("dotenv").config();

const pool = require("../app/db/pool");

const BASE_URL =
  process.env.TEST_BASE_URL || "http://localhost:3000";

const SAMPLE_TEXT = [
  "Chapter 1",
  "The first paragraph of a private test text.",
  "A second paragraph so the chapter has some body.",
  "Chapter 2",
  "The second chapter is short.",
].join("\n\n");

let user1Cookie;
let user2Cookie;
let upload;

async function request(path, method = "GET", cookie, body) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  return fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function login(email) {
  const response = await request("/api/auth/login", "POST", null, {
    email,
    password: "password123",
  });
  assert.equal(response.status, 200);

  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie, "Login should return a session cookie");
  return cookie.split(";")[0];
}

// user 1 uploads a private text; user 2 is not invited yet
before(async () => {
  user1Cookie = await login("sample1@example.com");
  user2Cookie = await login("sample2@example.com");

  const response = await request("/api/uploads", "POST", user1Cookie, {
    text: SAMPLE_TEXT,
    title: `Private Test ${crypto.randomUUID()}`,
    author: "Test Author",
  });
  assert.equal(response.status, 201);
  upload = await response.json();
});

// remove the uploaded book and its groups (sections and passages cascade)
after(async () => {
  try {
    if (upload) {
      await pool.query("DELETE FROM groups WHERE book_id = $1", [upload.bookId]);
      await pool.query("DELETE FROM books WHERE id = $1", [upload.bookId]);
    }
  } finally {
    await pool.end();
  }
});

test("Logged-out users cannot upload", async () => {
  const response = await request("/api/uploads", "POST", null, {
    text: SAMPLE_TEXT,
    title: "Should not save",
  });
  assert.equal(response.status, 401);
});

test("The uploader can read their private text", async () => {
  const response = await request(`/api/books/${upload.bookId}`, "GET", user1Cookie);
  assert.equal(response.status, 200);

  const book = await response.json();
  assert.equal(book.sections.length, 2);
});

test("Uninvited users cannot read a private text", async () => {
  const contents = await request(`/api/books/${upload.bookId}`, "GET", user2Cookie);
  assert.equal(contents.status, 403);

  const section = await request(`/api/books/${upload.bookId}/sections/1`, "GET", user2Cookie);
  assert.equal(section.status, 403);

  const loggedOut = await request(`/api/books/${upload.bookId}`);
  assert.equal(loggedOut.status, 403);
});

test("Private texts are left out of the public library", async () => {
  let offset = 0;
  let total = Infinity;
  const ids = [];

  while (offset < total) {
    const response = await request(`/api/books?limit=50&offset=${offset}`);
    assert.equal(response.status, 200);
    const data = await response.json();
    total = data.total;
    ids.push(...data.books.map((b) => b.id));
    if (data.books.length === 0) break;
    offset += data.books.length;
  }

  assert.ok(!ids.includes(upload.bookId));
});

test("Only the uploader can start new groups on a private text", async () => {
  const response = await request("/api/groups", "POST", user2Cookie, {
    name: "Sneaky group",
    book_id: upload.bookId,
  });
  assert.equal(response.status, 403);
});

test("Joining through the invite link lets a user read the text", async () => {
  const join = await request(`/api/groups/join/${upload.inviteCode}`, "POST", user2Cookie);
  assert.equal(join.status, 200);

  const response = await request(`/api/books/${upload.bookId}`, "GET", user2Cookie);
  assert.equal(response.status, 200);
});

async function verifyUploadFormatting(preserveLines) {
  let testUpload;

  const text = "First line\nSecond line\n\nThird line\nFourth line";

  try {
    const response = await request(
      "/api/uploads",
      "POST",
      user1Cookie,
      {
        text,
        title: `Formatting Test ${crypto.randomUUID()}`,
        preserveLines,
      }
    );

    assert.equal(response.status, 201);

    testUpload = await response.json();

    const section = await request(
      `/api/books/${testUpload.bookId}/sections/1`,
      "GET",
      user1Cookie
    );

    assert.equal(section.status, 200);

    const data = await section.json();
    const passages = data.passages;

    assert.equal(passages.length, 2);

    assert.deepEqual(
      passages.map(p => p.label),
      ["1.1", "1.2"]
    );

    assert.equal(
      passages[0].body,
      preserveLines
        ? "First line\nSecond line"
        : "First line Second line"
    );

    assert.equal(
      passages[1].body,
      preserveLines
        ? "Third line\nFourth line"
        : "Third line Fourth line"
    );

    assert.ok(
      passages.every(p => p.is_verse === preserveLines)
    );

    const unauthorized = await request(
      `/api/books/${testUpload.bookId}/sections/1`,
      "GET",
      user2Cookie
    );

    assert.equal(unauthorized.status, 403);
  } finally {
    if (testUpload) {
      await pool.query(
        "DELETE FROM groups WHERE book_id = $1",
        [testUpload.bookId]
      );

      await pool.query(
        "DELETE FROM books WHERE id = $1",
        [testUpload.bookId]
      );
    }
  }
}

test("Poetry uploads preserve line breaks and labels", async () => {
  await verifyUploadFormatting(true);
});

test("Prose uploads join hard-wrapped lines", async () => {
  await verifyUploadFormatting(false);
});