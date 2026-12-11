async function showAccount() {
  const account = document.getElementById("account");
  try {
    const res = await fetch("/api/auth/me");
    if (!res.ok) return;
    const { user } = await res.json();
    const name = document.createElement("span");
    name.textContent = user.username;
    const logout = document.createElement("a");
    logout.href = "#";
    logout.textContent = "Log out";
    logout.addEventListener("click", async (e) => {
      e.preventDefault();
      await fetch("/api/auth/logout", { method: "POST" });
      location.reload();
    });
    account.replaceChildren(name, " · ", logout);
  } catch {
  }
}

function messageRow(text) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = 4;
  td.className = "meta";
  td.textContent = text;
  tr.append(td);
  return tr;
}

function bookRow(b) {
  const tr = document.createElement("tr");

  const title = document.createElement("td");
  const link = document.createElement("a");
  link.href = b.public_group_id
    ? `/read/${b.id}?group=${b.public_group_id}`
    : `/read/${b.id}`;
  link.textContent = b.title;
  title.append(link);

  const author = document.createElement("td");
  author.className = "author";
  author.textContent = b.author ?? "Unknown";

  const chapters = document.createElement("td");
  chapters.className = "num";
  chapters.textContent = b.chapters;

  const groups = document.createElement("td");
  groups.className = "num";
  groups.textContent = b.groups;

  tr.append(title, author, chapters, groups);
  return tr;
}

const BOOKS_PAGE = 10;
let booksLoaded = 0;

async function showBooks() {
  const body = document.getElementById("books-body");
  const more = document.getElementById("more-books");
  more.disabled = true;
  try {
    const res = await fetch(`/api/books?limit=${BOOKS_PAGE}&offset=${booksLoaded}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    const rows = data.books.map(bookRow);
    if (booksLoaded === 0) {
      body.replaceChildren(...(rows.length ? rows : [messageRow("No texts yet.")]));
    } else {
      body.append(...rows);
    }
    booksLoaded += data.books.length;

    const remaining = data.total - booksLoaded;
    more.hidden = remaining <= 0 || data.books.length === 0;
    more.textContent = `Show more (${remaining} more)`;
  } catch {
    if (booksLoaded === 0) {
      body.replaceChildren(messageRow("Couldn't load texts."));
    } else {
      more.textContent = "Couldn't load more. Try again";
    }
  } finally {
    more.disabled = false;
  }
}

document.getElementById("more-books").addEventListener("click", showBooks);

showAccount();
showBooks();

async function showRecentDiscussions() {
  const list = document.getElementById("recent-discussions");
  try {
    const response = await fetch("/api/discussions/recent");
    if (!response.ok) throw new Error("Unable to load discussions");
    const { discussions } = await response.json();
    list.replaceChildren();
    if (!discussions.length) {
      const empty = document.createElement("li");
      empty.textContent = "No public discussions yet. Open a text to start one.";
      list.append(empty);
      return;
    }
    for (const d of discussions) {
      const item = document.createElement("li");
      const preview = document.createElement("blockquote");
      preview.textContent = d.preview;
      const meta = document.createElement("p");
      meta.className = "meta";
      const link = document.createElement("a");
      const section = d.section_seq == null ? "" : `/${d.section_seq}`;
      link.href = `/read/${d.book_id}${section}?group=${d.group_id}`;
      link.textContent = `${d.reply_count} ${d.reply_count === 1 ? "reply" : "replies"} · Open reader`;
      meta.append(`${d.book_title}${d.passage_label ? ` · ${d.passage_label}` : " · Whole-book discussion"} · `, link, ` · ${d.username || "Reader"}`);
      item.append(preview, meta);
      list.append(item);
    }
  } catch {
    list.textContent = "Couldn't load recent discussions.";
  }
}
showRecentDiscussions();
