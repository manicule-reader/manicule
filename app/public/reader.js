const [, , bookId, sectionSeq] = location.pathname.split("/");
const groupId = new URLSearchParams(location.search).get("group");

const $ = (sel) => document.querySelector(sel);
const bodies = new Map();
const bodyEls = new Map();
const threadsByPassage = new Map();
const citationCountEls = new Map();
let citationCountRequest = 0;

function link(href, text) {
  const a = document.createElement("a");
  a.href = href;
  a.textContent = text;
  return a;
}

// keep ?group= when moving between sections
function readerUrl(seq) {
  const base = seq == null ? `/read/${bookId}` : `/read/${bookId}/${seq}`;
  return groupId ? `${base}?group=${groupId}` : base;
}

function setHeader(title, author) {
  $("#title").textContent = title;
  $("#author").textContent = author;

  const bookLink = $("#breadcrumb-book");
  bookLink.textContent = title;
  bookLink.href = readerUrl(null);
}

function setSectionTitle(title) {
  $("#section-title").textContent = title;
  $("#breadcrumb-section").textContent = title;
}

// Show group navigation for authenticated group members
async function loadGroupHeader() {
  if (!groupId) return;

  try {
    const res = await fetch(
      `/api/groups/${encodeURIComponent(groupId)}`
    );

    if (!res.ok) return;

    const { group } = await res.json();

    if (Number(bookId) !== group.book_id) {
      window.location.replace(
        `/read/${group.book_id}?group=${group.id}`
      );
      return;
    }

    const groupLink = $("#reader-group-name");

    groupLink.textContent = group.name;
    groupLink.href = `/groups/${group.id}/settings`;
    groupLink.title = "Open group settings";

    $("#reader-group-header").hidden = false;
    if (!sectionSeq) {
      const discussionLink = document.createElement("a");

      discussionLink.href = "#discussion";
      discussionLink.textContent = "Discussion";
      discussionLink.id = "discussion-link";

      discussionLink.addEventListener("click", (event) => {
        event.preventDefault();
        openDiscussionPanel();
      });
      if (sectionSeq) {
        $("#reader-hint").hidden = false;
      }

      $("#text").prepend(discussionLink);

      connectLive();
    }
  } catch (error) {
    console.error("Unable to load group header:", error);
  }
}

function notFound(status) {
  $("#title").textContent = status === 403
    ? "This text is private. Ask its group for an invite link."
    : "Not found";
}

function renderNav(data) {
  const nav = $(".chapter-nav");
  if (data.prev != null) nav.append(link(readerUrl(data.prev), "« prev"));
  nav.append(link(readerUrl(null), "contents"));
  if (data.next != null) nav.append(link(readerUrl(data.next), "next »"));
}

async function showContents() {
  const res = await fetch(`/api/books/${bookId}`);
  if (!res.ok) return notFound();
  const book = await res.json();

  setHeader(book.title, book.author);
  document.title = `${book.title} · Manicule`;
  setSectionTitle("Contents");

  const list = document.createElement("ol");
  for (const s of book.sections) {
    const li = document.createElement("li");
    li.append(link(readerUrl(s.seq), s.title ?? `Section ${s.seq}`));
    list.append(li);
  }
  $("#text").append(list);
}

// ---------- highlights ----------
// heatmap: shade by how many different people highlighted a piece of text,
// capped so 7 vs 9 readers doesn't matter
const HEAT_LEVELS = 4;

function heatLevel(covering) {
  const people = new Set(covering.map((t) => t.created_by));
  return Math.min(people.size, HEAT_LEVELS);
}


// Fill a .pbody with the passage text, wrapping highlighted ranges in <mark>.
// Overlapping highlights: cut the text at every start/end offset, then each
// piece is marked with whichever threads cover it. No nested marks.
function renderBody(pid) {
  const text = bodies.get(pid);
  const el = bodyEls.get(pid);
  const threads = threadsByPassage.get(pid) ?? [];

  const cuts = new Set([0, text.length]);
  for (const t of threads) {
    cuts.add(Math.min(t.start_offset, text.length));
    cuts.add(Math.min(t.end_offset, text.length));
  }
  const points = [...cuts].sort((a, b) => a - b);

  el.replaceChildren();
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i];
    const to = points[i + 1];
    const piece = text.slice(from, to);
    const covering = threads.filter(
      (t) => t.start_offset <= from && t.end_offset >= to
    );

    if (covering.length === 0) {
      el.append(piece);
    } else {
      const mark = document.createElement("mark");
            const level = heatLevel(covering);
      mark.className = `hl hl-${level}`;
      mark.dataset.threads = covering.map((t) => t.id).join(",");
      mark.textContent = piece;
      el.append(mark);
    }
  }
}

// add one new thread and redraw its passage
function addThread(t) {
  if (!threadsByPassage.has(t.passage_id)) threadsByPassage.set(t.passage_id, []);
  const list = threadsByPassage.get(t.passage_id);
  if (list.some((x) => x.id === t.id)) return;
  list.push(t);
  renderBody(t.passage_id);
}

async function loadThreads() {
  if (!groupId) return;
  const res = await fetch(
    `/api/groups/${groupId}/sections/${sectionSeq}/threads?book_id=${encodeURIComponent(bookId)}`
  );
  if (!res.ok) {
    // 401 = not logged in, 403 = not in this group: just read without highlights
    console.warn("Could not load highlights:", res.status);
    return;
  }
  const { threads } = await res.json();
  for (const t of threads) {
    if (!threadsByPassage.has(t.passage_id)) threadsByPassage.set(t.passage_id, []);
    threadsByPassage.get(t.passage_id).push(t);
  }
}

async function showSection() {
  const res = await fetch(`/api/books/${bookId}/sections/${sectionSeq}`);
  if (!res.ok) return notFound();
  const data = await res.json();

  setHeader(data.book.title, data.book.author);
  document.title = `${data.section.title} · ${data.book.title} · Manicule`;
  setSectionTitle(data.section.title);

  await loadThreads();

  for (const p of data.passages) {
    const el = document.createElement("p");
    el.className = "passage";
    el.dataset.pid = p.id;
    el.dataset.seq = p.seq;
    el.dataset.label = p.label ?? String(p.seq);
    el.id = `p${p.seq}`;
    const label = link(`#p${p.seq}`, p.label ?? p.seq);
    label.className = "plabel";
    const body = document.createElement("span");
    body.className = "pbody";
    if (p.is_verse) {
      body.classList.add("verse");
    }
    el.append(label, body);
    $("#text").append(el);
    const citationCount = document.createElement("span");
    citationCount.className = "passage-citation-count";
    citationCount.hidden = true;

    label.parentElement.append(citationCount);
    citationCountEls.set(p.id, citationCount);

    bodies.set(p.id, p.body);
    bodyEls.set(p.id, body);
    renderBody(p.id);
  }

  document.getElementById(location.hash.slice(1))?.scrollIntoView();

  renderNav(data);
  await refreshCitationCounts();
}

async function refreshCitationCounts() {
  if (!groupId || !sectionSeq) return;

  const requestId = ++citationCountRequest;

  try {
    const response = await fetch(
      `/api/groups/${groupId}/citation-counts`
    );

    if (!response.ok) return;

    const { counts } = await response.json();

    // Ignore outdated responses.
    if (requestId !== citationCountRequest) return;

    for (const [passageId, element] of citationCountEls) {
      const count = counts[passageId] || 0;

      element.textContent =
        count === 1 ? "1 cite" : `${count} cites`;

      element.title =
        `Referenced ${count} ${count === 1 ? "time" : "times"} in this group`;

      element.hidden = count === 0;
    }
  } catch (error) {
    console.warn("Unable to load citation counts:", error);
  }
}

// ---------- selection -> comment popover ----------

const popover = document.createElement("div");
popover.className = "hl-popover";
popover.hidden = true;
document.body.append(popover);

let pending = null; // { passage_id, start_offset, end_offset }

function hidePopover() {
  popover.hidden = true;
  popover.replaceChildren();
  pending = null;
}

function showPopoverAt(rect) {
  popover.hidden = false;
  popover.style.top = `${rect.bottom + window.scrollY + 6}px`;
  popover.style.left = `${rect.left + window.scrollX}px`;
}

function showCommentButton(rect) {
  const btn = document.createElement("button");
  btn.textContent = "Comment";
  btn.addEventListener("click", showCommentForm);
  popover.replaceChildren(btn);
  showPopoverAt(rect);
}

function showCommentForm() {
  const form = document.createElement("form");
  const box = document.createElement("textarea");
  box.rows = 3;
  box.placeholder = "Start a thread on this passage…";
  box.required = true;
  const save = document.createElement("button");
  save.type = "submit";
  save.textContent = "Save";
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", hidePopover);
  const err = document.createElement("p");
  err.className = "hl-error";

  form.append(box, citationHelp(), save, cancel, err);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pending) return;
    save.disabled = true;
    err.textContent = "";

    let res, json;
    try {
      res = await fetch(`/api/groups/${groupId}/threads`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...pending, body: box.value }),
      });
      json = await res.json().catch(() => ({}));
    } catch {
      err.textContent = "Couldn't reach the server";
      save.disabled = false;
      return;
    }

    if (!res.ok) {
      err.textContent = json.error ?? "Could not save comment";
      save.disabled = false;
      return;
    }

    addThread(json.thread);
    refreshCitationCounts();
    window.getSelection().removeAllRanges();
    hidePopover();
  });

  popover.replaceChildren(form);
  box.focus();
}

// Selection -> { passage_id, start_offset, end_offset, rect }, or null if the
// selection doesn't start inside a passage
function selectionToOffsets(sel) {
  if (sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);

  // find the passage the selection starts in, even if it starts on the
  // passage number or the browser reports an element instead of text
  const node = range.startContainer;
  const startEl = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  const pbody = startEl?.closest(".passage")?.querySelector(".pbody");
  if (!pbody) return null;

  const r = range.cloneRange();
  // started on the passage number: start at the beginning of the text
  if (!pbody.contains(r.startContainer)) r.setStart(pbody, 0);
  // ran past this paragraph: trim it to the paragraph's end
  if (!pbody.contains(r.endContainer)) r.setEnd(pbody, pbody.childNodes.length);

  // characters from start of paragraph text to the selection start
  const before = document.createRange();
  before.setStart(pbody, 0);
  before.setEnd(r.startContainer, r.startOffset);
  let start = before.toString().length;
  let end = start + r.toString().length;

  // don't highlight leading/trailing spaces (double-click often grabs one)
  const pid = Number(pbody.parentElement.dataset.pid);
  const text = bodies.get(pid);
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (start >= end) return null;

  return {
    passage_id: pid,
    start_offset: start,
    end_offset: end,
    rect: r.getBoundingClientRect(),
  };
}

// thread panel

const panel = document.createElement("aside");
panel.className = "thread-panel";
panel.hidden = true;
panel.setAttribute("aria-label", "Discussion threads");

$("#reader-thread-column").append(panel);

const openLists = new Map();
let discussionList = null;
// Cache successfully resolved citations for this reader.
const citationCache = new Map();

async function resolveCitations(labels) {
  const missing = [...new Set(labels)].filter(
    label => !citationCache.has(label)
  );

  // Respect the API's maximum batch size.
  for (let i = 0; i < missing.length; i += 100) {
    const batch = missing.slice(i, i + 100);

    const params = new URLSearchParams({
      labels: batch.join(","),
    });

    const response = await fetch(
      `/api/groups/${groupId}/citations?${params}`
    );

    if (!response.ok) {
      throw new Error("Unable to resolve citations");
    }

    const data = await response.json();

    const passages = new Map(
      data.passages
        .filter(p => Number(p.book_id) === Number(bookId))
        .map(p => [p.label, p])
    );

    for (const label of batch) {
      citationCache.set(label, passages.get(label) ?? null);
    }
  }
}

function createCitationLink(passage, originalText) {
  const anchor = document.createElement("a");

  anchor.className = "citation-link";
  anchor.href =
    `${readerUrl(passage.section_seq)}#p${passage.seq}`;

  anchor.textContent = originalText;

  const preview = document.createElement("span");
  preview.className = "citation-preview";
  preview.setAttribute("role", "tooltip");

  const heading = document.createElement("strong");

  heading.textContent =
    `${passage.section_title} · ${passage.label}`;

  const body = document.createElement("span");
  body.className = "citation-preview-body";

  body.textContent =
    passage.body.length > 600
      ? passage.body.slice(0, 600) + "…"
      : passage.body;

  if (passage.is_verse) {
    body.classList.add("verse");
  }

  preview.append(heading, body);

  const wrapper = document.createElement("span");
  wrapper.className = "citation-wrapper";
  wrapper.append(anchor, preview);

  function showPreview() {
    preview.classList.add("visible");
    const rect = anchor.getBoundingClientRect();
    const width = preview.offsetWidth;
    const height = preview.offsetHeight;
    const margin = 12;
    // Keep the preview within the browser viewport.
    const left = Math.max(
      margin,
      Math.min(
        rect.left,
        window.innerWidth - width - margin
      )
    );
    // Prefer displaying above the citation.
    let top = rect.top - height - 8;
    // Display below if there is insufficient space above.
    if (top < margin) {
      top = rect.bottom + 8;
    }
    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - height - margin)
    );
    preview.style.left = `${left}px`;
    preview.style.top = `${top}px`;
  }
  function hidePreview() {
    preview.classList.remove("visible");
  }
  anchor.addEventListener("mouseenter", showPreview);
  anchor.addEventListener("mouseleave", hidePreview);
  anchor.addEventListener("focus", showPreview);
  anchor.addEventListener("blur", hidePreview);
  anchor.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      hidePreview();
      anchor.blur();
    }
  });
  return wrapper;
}

async function renderCommentCitations(container, body) {
  // Plain text remains visible while citations load.
  container.textContent = body;
  if (!groupId || typeof body !== "string") return;

  const pattern =
    /\[\[(\d{1,10}(?:\.\d{1,10}){1,2})\]\]/g;

  const matches = [...body.matchAll(pattern)];

  if (matches.length === 0) return;

  try {
    await resolveCitations(matches.map(match => match[1]));

    const fragment = document.createDocumentFragment();
    let position = 0;

    for (const match of matches) {
      fragment.append(
        document.createTextNode(
          body.slice(position, match.index)
        )
      );

      const passage = citationCache.get(match[1]);

      if (passage) {
        fragment.append(
          createCitationLink(passage, match[0])
        );
      } else {
        fragment.append(
          document.createTextNode(match[0])
        );
      }

      position = match.index + match[0].length;
    }

    fragment.append(
      document.createTextNode(body.slice(position))
    );

    container.replaceChildren(fragment);
  } catch (error) {
    console.warn("Citation rendering error:", error);
  }
}

function commentEl(c) {
  const item = document.createElement("div");
  item.className = "comment";
  item.dataset.cid = c.id;
  const who = document.createElement("strong");
  who.textContent = c.username ?? "someone";
  const when = document.createElement("small");
  when.textContent = " " + new Date(c.created_at).toLocaleString();
  const text = document.createElement("p");
  text.className = "comment-body";
  renderCommentCitations(text, c.body);
  item.append(who, when, text);
  return item;
}


async function loadComments(threadId, container) {
  container.textContent = "Loading…";
  try {
    const res = await fetch(`/api/groups/${groupId}/threads/${threadId}/comments`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      container.textContent = data.error ?? "Couldn't load comments";
      return;
    }
    container.replaceChildren(...data.comments.map(commentEl));
  } catch {
    container.textContent = "Couldn't reach the server";
  }
}

function replyForm(threadId, list) {
  const form = document.createElement("form");
  const box = document.createElement("textarea");
  box.rows = 2;
  box.placeholder = "Reply…";
  box.required = true;
  const send = document.createElement("button");
  send.type = "submit";
  send.textContent = "Reply";
  const err = document.createElement("p");
  err.className = "hl-error";
  form.append(box, citationHelp(), send, err);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    send.disabled = true;
    err.textContent = "";
    try {
      const res = await fetch(`/api/groups/${groupId}/threads/${threadId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: box.value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        err.textContent = data.error ?? "Couldn't post reply";
        return;
      }
      box.value = "";
      await loadComments(threadId, list);
      refreshCitationCounts();
    } catch {
      err.textContent = "Couldn't reach the server";
    } finally {
      send.disabled = false;
    }
  });

  return form;
}

function citationHelp() {
  const help = document.createElement("small");

  help.className = "citation-help";
  help.textContent =
    "Cite a passage using its label, e.g. [[1.2]] or [[3.1.78]].";

  return help;
}

async function loadDiscussions(container) {
  container.textContent = "Loading discussions...";

  try {
    const res = await fetch(
      `/api/groups/${groupId}/discussions?book_id=${encodeURIComponent(bookId)}`
    );

    const data = await res.json();

    if (!res.ok) {
      container.textContent =
        data.error || "Unable to load discussions";
      return;
    }

    container.replaceChildren();

    if (data.threads.length === 0) {
      container.textContent = "No discussions yet.";
      return;
    }

    for (const thread of data.threads) {
      const item = document.createElement("section");
      item.className = "discussion-item";

      item.append(commentEl({
        id: thread.id,
        username: thread.username,
        body: thread.body,
        created_at: thread.created_at,
      }));

      const viewButton = document.createElement("button");

      viewButton.type = "button";
      viewButton.textContent =
        `View thread (${thread.comment_count} comments)`;

      viewButton.addEventListener("click", () => {
        openPanel([thread.id], true);
      });

      item.append(viewButton);
      container.append(item);
    }
  } catch (error) {
    console.error("Discussion loading error:", error);
    container.textContent = "Unable to reach the server";
  }
}

function discussionForm(list) {
  const form = document.createElement("form");

  const heading = document.createElement("h3");
  heading.textContent = "Start a discussion";

  const box = document.createElement("textarea");
  box.rows = 3;
  box.placeholder = "What would you like to discuss?";
  box.required = true;
  box.maxLength = 5000;
  box.setAttribute("aria-label", "Discussion message");

  const send = document.createElement("button");
  send.type = "submit";
  send.textContent = "Post discussion";

  const errorMessage = document.createElement("p");
  errorMessage.className = "hl-error";
  errorMessage.setAttribute("role", "alert");

  form.append(heading, box, send, errorMessage);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    send.disabled = true;
    errorMessage.textContent = "";

    try {
      const res = await fetch(
        `/api/groups/${groupId}/discussions`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            book_id: Number(bookId),
            body: box.value,
          }),
        }
      );

      const data = await res.json();

      if (!res.ok) {
        errorMessage.textContent =
          data.error || "Unable to create discussion";
        return;
      }

      box.value = "";

      if (discussionList === list) {
        openPanel([data.thread.id], true);
      }
    } catch (error) {
      console.error("Discussion creation error:", error);
      errorMessage.textContent = "Unable to reach the server";
    } finally {
      send.disabled = false;
    }
  });

  return form;
}

function openDiscussionPanel() {
  openLists.clear();

  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "Close";
  close.addEventListener("click", closePanel);

  const heading = document.createElement("h2");
  heading.textContent = "General discussion";

  const list = document.createElement("div");
  list.className = "discussion-list";

  discussionList = list;

  panel.replaceChildren(
    close,
    heading,
    list,
    discussionForm(list)
  );

  panel.hidden = false;

  loadDiscussions(list);
}

function openPanel(threadIds, isGeneral = false) {
  discussionList = null;
  openLists.clear();
  const close = document.createElement("button");
  close.textContent = "Close";
  close.addEventListener("click", closePanel);
  panel.replaceChildren(close);

  if (isGeneral) {
    const back = document.createElement("button");

    back.type = "button";
    back.textContent = "Back to discussions";
    back.addEventListener("click", openDiscussionPanel);

    panel.append(back);
  }

  // one block per thread (more than one when highlights overlap)
  for (const id of threadIds) {
    const section = document.createElement("section");
    section.className = "thread";
    const list = document.createElement("div");
    openLists.set(id, list);
    section.append(list, replyForm(id, list));
    panel.append(section);
    loadComments(id, list);
  }
  panel.hidden = false;
}

function closePanel() {
  discussionList = null;
  openLists.clear();
  panel.hidden = true;
  panel.replaceChildren();
}

// live update

function connectLive() {
  const socket = io();

  socket.on("group:presence", ({ count }) => {
    const onlineCount = $("#online-count");
    onlineCount.textContent = `${count} online`;
    onlineCount.hidden = false;
  });
  socket.on("disconnect", () => {
    $("#online-count").hidden = true;
  });

  socket.on("connect", () => {
    socket.emit("join-group", groupId, (res) => {
      if (res.ok) console.log("live: joined group", groupId);
      else console.warn("live:", res.error);
    });
  });

  socket.on("connect_error", (err) => {
    console.warn("live: couldn't connect:", err.message);
  });

  // someone replied and if that thread is open in the panel add it
  socket.on("comment:new", (c) => {
    refreshCitationCounts();
    const list = openLists.get(c.thread_id);
    if (!list) return;
    if (list.querySelector(`[data-cid="${c.id}"]`)) return;
    list.append(commentEl(c));
  });
  socket.on("thread:new", ({ thread }) => {
    refreshCitationCounts();
    if (thread.passage_id === null) {
      if (
        Number(thread.book_id) === Number(bookId) &&
        discussionList
      ) {
        loadDiscussions(discussionList);
      }

      return;
    }

    if (bodyEls.has(thread.passage_id)) {
      addThread(thread);
    }
  });
  return socket;
}


if (sectionSeq) {
  await showSection();

  if (groupId) {
    connectLive();
    document.addEventListener("mouseup", (e) => {
      if (popover.contains(e.target)) return;
      // let browser finish updating the selection
      setTimeout(() => {
        const hit = selectionToOffsets(window.getSelection());
        if (!hit) return hidePopover();
        const { rect, ...offsets } = hit;
        pending = offsets;
        showCommentButton(rect);
      });
    });

    document.addEventListener("click", (e) => {
    const mark = e.target.closest("mark.hl");
    if (!mark) return;
    // ignore the click that ends a drag-selection
    if (!window.getSelection().isCollapsed) return;
    openPanel(mark.dataset.threads.split(",").map(Number));
    });

    document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      hidePopover();
      closePanel();
    }
    });
  }
} else {
  await showContents();
}

loadGroupHeader();