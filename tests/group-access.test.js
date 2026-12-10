const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

require("dotenv").config();

const pool = require("../app/db/pool");

const BASE_URL =
  process.env.TEST_BASE_URL || "http://localhost:3000";

let user1Cookie;
let user2Cookie;
let groupA;
let groupB;
let threadA;
let threadB;
let passageId;
let sectionSeq;

const createdGroupIds = [];

// Helper for sending authenticated API requests
async function request(path, method = "GET", cookie, body) {
  const headers = {};

  if (cookie) {
    headers.Cookie = cookie;
  }

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined
      ? undefined
      : JSON.stringify(body),
  });

  return response;
}

// Log in and retrieve the session cookie
async function login(email) {
  const response = await request(
    "/api/auth/login",
    "POST",
    null,
    {
      email,
      password: "password123",
    }
  );

  assert.equal(response.status, 200);

  const cookie = response.headers.get("set-cookie");

  assert.ok(cookie, "Login should return a session cookie");

  return cookie.split(";")[0];
}

// Create a temporary test group
async function createGroup(cookie, name, bookId) {
  const response = await request(
    "/api/groups",
    "POST",
    cookie,
    {
      name,
      book_id: bookId,
    }
  );

  assert.equal(response.status, 201);

  const data = await response.json();

  createdGroupIds.push(data.group.id);

  return data.group;
}

// Create a thread with its first comment
async function createThread(cookie, groupId) {
  const response = await request(
    `/api/groups/${groupId}/threads`,
    "POST",
    cookie,
    {
      passage_id: passageId,
      start_offset: 0,
      end_offset: 5,
      body: "Access control test comment",
    }
  );

  assert.equal(response.status, 201);

  const data = await response.json();

  return data.thread;
}

// Prepare isolated test groups
before(async () => {
  user1Cookie = await login("sample1@example.com");
  user2Cookie = await login("sample2@example.com");

  const result = await pool.query(
    `SELECT p.id, p.book_id, s.seq AS section_seq
     FROM passages p
     JOIN sections s ON s.id = p.section_id
     WHERE char_length(p.body) >= 5
     ORDER BY p.id
     LIMIT 1`
  );

  assert.ok(
    result.rows.length > 0,
    "Sample book data must exist"
  );

  const passage = result.rows[0];

  passageId = passage.id;
  sectionSeq = passage.section_seq;

  const suffix = crypto.randomUUID();

  groupA = await createGroup(
    user1Cookie,
    `Access Test A ${suffix}`,
    passage.book_id
  );

  groupB = await createGroup(
    user2Cookie,
    `Access Test B ${suffix}`,
    passage.book_id
  );

  threadA = await createThread(user1Cookie, groupA.id);
  threadB = await createThread(user2Cookie, groupB.id);
});

// Remove only the groups created by these tests
after(async () => {
  try {
    if (createdGroupIds.length > 0) {
      await pool.query(
        "DELETE FROM groups WHERE id = ANY($1::integer[])",
        [createdGroupIds]
      );
    }
  } finally {
    await pool.end();
  }
});

test("Logged-out users cannot list threads", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/sections/${sectionSeq}/threads`
  );

  assert.equal(response.status, 401);
});

test("Members can list their own group's threads", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/sections/${sectionSeq}/threads`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 200);

  const data = await response.json();

  assert.ok(
    data.threads.some(thread => thread.id === threadA.id)
  );

  assert.ok(
    !data.threads.some(thread => thread.id === threadB.id)
  );
});

test("Non-members cannot list group threads", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/sections/${sectionSeq}/threads`,
    "GET",
    user2Cookie
  );

  assert.equal(response.status, 403);
});

test("Non-members cannot create threads", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads`,
    "POST",
    user2Cookie,
    {
      passage_id: passageId,
      start_offset: 0,
      end_offset: 5,
      body: "Unauthorized thread",
    }
  );

  assert.equal(response.status, 403);
});

test("Non-members cannot read comments", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads/${threadA.id}/comments`,
    "GET",
    user2Cookie
  );

  assert.equal(response.status, 403);
});

test("Non-members cannot post comments", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads/${threadA.id}/comments`,
    "POST",
    user2Cookie,
    {
      body: "Unauthorized reply",
    }
  );

  assert.equal(response.status, 403);
});

test("Changing the thread ID cannot expose another group", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads/${threadB.id}/comments`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 404);
});

test("Changing the thread ID cannot allow unauthorized replies", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads/${threadB.id}/comments`,
    "POST",
    user1Cookie,
    {
      body: "Cross-group reply attempt",
    }
  );

  assert.equal(response.status, 404);
});

test("Members can read comments in their own group", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads/${threadA.id}/comments`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 200);

  const data = await response.json();

  assert.ok(
    data.comments.some(
      comment => comment.body === "Access control test comment"
    )
  );
});

test("Members can reply to their own group's threads", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/threads/${threadA.id}/comments`,
    "POST",
    user1Cookie,
    {
      body: "Authorized reply",
    }
  );

  assert.equal(response.status, 201);
});

test("Malformed group IDs return 400", async () => {
  for (const id of ["1.0", "1e0", "-1", "999999999999"]) {
    const response = await request(
      `/api/groups/${id}`,
      "GET",
      user1Cookie
    );

    assert.equal(response.status, 400);
  }
});

test("Malformed thread IDs return 400", async () => {
  for (const id of ["1.0", "-1", "0", "999999999999"]) {
    const response = await request(
      `/api/groups/${groupA.id}/threads/${id}/comments`,
      "GET",
      user1Cookie
    );

    assert.equal(response.status, 400);
  }
});

test("Members can create whole-book discussions", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/discussions`,
    "POST",
    user1Cookie,
    {
      book_id: groupA.book_id,
      body: "General discussion integration test",
    }
  );

  assert.equal(response.status, 201);

  const data = await response.json();

  assert.equal(data.thread.book_id, groupA.book_id);
  assert.equal(data.thread.passage_id, null);
  assert.equal(data.thread.start_offset, null);
  assert.equal(data.thread.end_offset, null);
});

test("Non-members cannot list general discussions", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/discussions?book_id=${groupA.book_id}`,
    "GET",
    user2Cookie
  );

  assert.equal(response.status, 403);
});

test("Non-members cannot create general discussions", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/discussions`,
    "POST",
    user2Cookie,
    {
      book_id: groupA.book_id,
      body: "Unauthorized discussion",
    }
  );

  assert.equal(response.status, 403);
});

test("General discussions exclude passage threads", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/discussions?book_id=${groupA.book_id}`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 200);

  const data = await response.json();

  assert.ok(data.threads.length > 0);

  assert.ok(
    !data.threads.some(thread => thread.id === threadA.id)
  );
});

test("General discussions reject invalid book IDs", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/discussions`,
    "POST",
    user1Cookie,
    {
      book_id: 0,
      body: "Invalid book discussion",
    }
  );

  assert.equal(response.status, 400);
});

test("General discussions reject empty comments", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/discussions`,
    "POST",
    user1Cookie,
    {
      book_id: groupA.book_id,
      body: "   ",
    }
  );

  assert.equal(response.status, 400);
});

// Citation integration tests

async function getTestPassage() {
  const result = await pool.query(
    "SELECT id, label, body FROM passages WHERE id = $1",
    [passageId]
  );

  assert.equal(result.rows.length, 1);
  return result.rows[0];
}

test("Members can resolve valid passage citations", async () => {
  const passage = await getTestPassage();

  const response = await request(
    `/api/groups/${groupA.id}/citations?labels=${passage.label}`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 200);

  const data = await response.json();

  assert.equal(data.passages.length, 1);
  assert.equal(data.passages[0].id, passage.id);
  assert.equal(data.passages[0].label, passage.label);
  assert.equal(data.passages[0].body, passage.body);
  assert.equal(data.passages[0].book_id, groupA.book_id);
});

test("Nonexistent citations return no passages", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/citations?labels=999999999.999999999`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 200);

  const data = await response.json();
  assert.deepEqual(data.passages, []);
});

test("Malformed citation labels return 400", async () => {
  for (const label of ["hello", "1", "-1.2", "1.2.3.4"]) {
    const response = await request(
      `/api/groups/${groupA.id}/citations?labels=${encodeURIComponent(label)}`,
      "GET",
      user1Cookie
    );

    assert.equal(response.status, 400);
  }
});

test("Logged-out users cannot access citations", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/citations?labels=1.1`
  );

  assert.equal(response.status, 401);
});

test("Non-members cannot resolve group citations", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/citations?labels=1.1`,
    "GET",
    user2Cookie
  );

  assert.equal(response.status, 403);
});

test("Non-members cannot access citation counts", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/citation-counts`,
    "GET",
    user2Cookie
  );

  assert.equal(response.status, 403);
});

test("Logged-out users cannot access citation counts", async () => {
  const response = await request(
    `/api/groups/${groupA.id}/citation-counts`
  );

  assert.equal(response.status, 401);
});

test("Citation counts include valid references and isolate groups", async () => {
  const passage = await getTestPassage();

  const before = await request(
    `/api/groups/${groupA.id}/citation-counts`,
    "GET",
    user1Cookie
  );

  assert.equal(before.status, 200);

  const initial = await before.json();
  const initialCount = initial.counts[passage.id] || 0;

  const reply = await request(
    `/api/groups/${groupA.id}/threads/${threadA.id}/comments`,
    "POST",
    user1Cookie,
    {
      body: `Compare [[${passage.label}]] with [[${passage.label}]] and [[999999999.999999999]].`,
    }
  );

  assert.equal(reply.status, 201);

  const response = await request(
    `/api/groups/${groupA.id}/citation-counts`,
    "GET",
    user1Cookie
  );

  assert.equal(response.status, 200);

  const data = await response.json();

  assert.deepEqual(data.counts, {
    ...initial.counts,
    [passage.id]: initialCount + 2,
  });

  // Group B reads the same book but has separate discussions.
  const otherGroup = await request(
    `/api/groups/${groupB.id}/citation-counts`,
    "GET",
    user2Cookie
  );

  assert.equal(otherGroup.status, 200);

  const otherData = await otherGroup.json();
  assert.deepEqual(otherData.counts, {});
});