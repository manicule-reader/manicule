import { messageRow, bookIcon } from "/list.js";

const PAGE = 25;
const MIN_QUERY = 2;
//wait this long after typing stops before searching
const SEARCH_DELAY = 300;

const list = document.getElementById("texts-list");
const searchInput = document.getElementById("search");
const loadMoreButton = document.getElementById("load-more");
const addTextError = document.getElementById("add-text-error");

let loggedIn = false;
let query = "";
let shown = 0;
let searchTimer;
//only the newest search is allowed to render, so slow older ones can't overwrite it
let latestRequest = 0;
//one text at a time, to match the server's limit
let adding = false;

function loginUrl() {
  return `/login?next=${encodeURIComponent(location.pathname)}`;
}

//username + log out like the groups page, or a log in link that comes back here
//returns whether the user is logged in
async function showAccount() {
  const account = document.getElementById("account");
  document.getElementById("login-link").href = loginUrl();
  try {
    const res = await fetch("/api/auth/me");
    if (!res.ok) return false;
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
    return true;
  } catch {
    return false;
  }
}

function showPrompt() {
  list.replaceChildren(messageRow("Search by title or author to find a text to add."));
  loadMoreButton.hidden = true;
}

//download the text, then swap the button for a link to read it
async function addText(text, button) {
  if (adding) return;
  adding = true;
  button.disabled = true;
  button.textContent = "Adding…";
  addTextError.textContent = "";

  try {
    const res = await fetch(`/api/catalog/${text.id}/import`, { method: "POST" });

    if (res.status === 401) {
      location.href = loginUrl();
      return;
    }

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Unable to add this text");

    const read = document.createElement("a");
    read.href = data.publicGroupId
      ? `/read/${data.bookId}?group=${data.publicGroupId}`
      : `/read/${data.bookId}`;
    read.textContent = "Read";
    button.replaceWith(read);
  } catch (error) {
    console.error("Add text error:", error);
    addTextError.textContent = `${text.title}: ${error.message}`;
    button.disabled = false;
    button.textContent = "Add";
  } finally {
    adding = false;
  }
}

//same look as the library rows, but the title isn't a link since we don't have the text yet
function textRow(text) {
  const row = document.createElement("div");
  row.className = "library-row";

  const details = document.createElement("div");
  details.className = "library-book";

  const title = document.createElement("span");
  title.className = "library-title";
  title.textContent = text.title;

  const author = document.createElement("span");
  author.className = "library-author";
  author.textContent = text.author ?? "Unknown";

  details.append(title, author);
  row.append(bookIcon(), details);

  //shown greyed out when logged out so people can see what logging in gets them
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "Add";
  if (loggedIn) {
    button.addEventListener("click", () => addText(text, button));
  } else {
    button.disabled = true;
    button.title = "Log in to add texts";
  }
  row.append(button);

  return row;
}

//search from the start, or append the next page when more is true
async function search(more = false) {
  const request = ++latestRequest;
  const offset = more ? shown : 0;
  loadMoreButton.disabled = true;
  if (!more) list.replaceChildren(messageRow("Searching…"));

  try {
    const res = await fetch(
      `/api/catalog?q=${encodeURIComponent(query)}&limit=${PAGE}&offset=${offset}`
    );
    const data = await res.json();
    if (request !== latestRequest) return;
    if (!res.ok) throw new Error(data.error);

    const rows = data.texts.map(textRow);
    if (more) {
      list.append(...rows);
      shown += rows.length;
    } else if (rows.length === 0) {
      list.replaceChildren(messageRow("No texts match your search."));
      shown = 0;
    } else {
      list.replaceChildren(...rows);
      shown = rows.length;
    }
    loadMoreButton.hidden = shown >= data.total || rows.length === 0;
  } catch {
    if (request !== latestRequest) return;
    list.replaceChildren(messageRow("Couldn't search the catalog."));
    loadMoreButton.hidden = true;
  } finally {
    loadMoreButton.disabled = false;
  }
}

searchInput.addEventListener("input", () => {
  clearTimeout(searchTimer);
  query = searchInput.value.trim();
  if (query.length < MIN_QUERY) {
    //drop any search still in flight
    latestRequest++;
    showPrompt();
    return;
  }
  searchTimer = setTimeout(() => search(), SEARCH_DELAY);
});

loadMoreButton.addEventListener("click", () => search(true));

showPrompt();
loggedIn = await showAccount();
if (!loggedIn) {
  document.getElementById("login-note-link").href = loginUrl();
  document.getElementById("login-note").hidden = false;
} else if (query.length >= MIN_QUERY) {
  //they searched before we knew they were logged in, so redo it with working Add buttons
  clearTimeout(searchTimer);
  search();
}
