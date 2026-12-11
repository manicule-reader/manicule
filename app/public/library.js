import { bookRow, messageRow } from "/list.js";

//username + log out like the groups page, or a log in link that comes back here
async function showAccount() {
  const account = document.getElementById("account");
  const loginLink = document.getElementById("login-link");
  loginLink.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
  try {
    const res = await fetch("/api/auth/me");
    if (!res.ok) return;
    const { user } = await res.json();
    const name = document.createElement("span");
    name.textContent = user.username;
    const logout = document.createElement("button");
    logout.type = "button";
    logout.textContent = "Log out";
    logout.addEventListener("click", async () => {
      await fetch("/api/auth/logout", { method: "POST" });
      location.reload();
    });
    account.replaceChildren(name, logout);
  } catch {
  }
}

const BOOKS_PAGE = 100;
const allBooks = [];

//set by "Create group" on My Groups; without it the page is just for browsing
const groupName = new URLSearchParams(location.search).get("groupName")?.trim() || null;
const libraryError = document.getElementById("library-error");
let creating = false;

function redirectToLogin() {
  location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
}

//create the group with this text, then open it at the first section
async function createGroupWith(book, button) {
  //one group per click, even if another button gets pressed mid-request
  if (creating) return;
  creating = true;
  button.disabled = true;
  libraryError.textContent = "";

  try {
    const res = await fetch("/api/groups", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: groupName, book_id: book.id }),
    });

    if (res.status === 401) {
      redirectToLogin();
      return;
    }

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Unable to create group");

    location.href = `/read/${book.id}?group=${data.group.id}`;
  } catch (error) {
    console.error("Create group error:", error);
    libraryError.textContent = error.message;
    button.disabled = false;
    creating = false;
  }
}

if (groupName) {
  document.getElementById("breadcrumb").hidden = false;
  document.getElementById("library-heading").textContent = "Choose a text";
  document.getElementById("library-description").textContent =
  `Choose a text for your new reading group, "${groupName}".`;
} else {
  //only when browsing, so picking a text for a new group isn't interrupted
  const addTextButton = document.getElementById("add-text-button");
  addTextButton.hidden = false;
  addTextButton.addEventListener("click", () => {
    location.href = "/add-text";
  });
}

function showBooks() {
  const body = document.getElementById("books-list");
  //search filtering
  const searchVal = document.getElementById("search").value.trim().toLowerCase();
  const shown = allBooks.filter((b) =>
    `${b.title} ${b.author ?? ""}`.toLowerCase().includes(searchVal)
  );
  if (shown.length === 0) {
    const text = allBooks.length === 0 ? "No texts yet." : "No texts match your search.";
    body.replaceChildren(messageRow(text));
  } else {
    const onRead = groupName ? createGroupWith : null;
    body.replaceChildren(...shown.map((b) => bookRow(b, onRead)));
  }
}

async function loadBooks() {
  const body = document.getElementById("books-list");
  try {
    let total = 0;
    do {
      const res = await fetch(`/api/books?limit=${BOOKS_PAGE}&offset=${allBooks.length}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      allBooks.push(...data.books);
      total = data.total;
      //stop if a page comes back empty so this can't loop forever
      if (data.books.length === 0) break;
    } while (allBooks.length < total);
    showBooks();
  } catch {
    body.replaceChildren(messageRow("Couldn't load texts."));
  }
}

document.getElementById("search").addEventListener("input", showBooks);

showAccount();
loadBooks();