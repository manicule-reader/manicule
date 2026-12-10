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

function showBooks() {
  const body = document.getElementById("books-body");
  //search filtering
  const searchVal = document.getElementById("search").value.trim().toLowerCase();
  const shown = allBooks.filter((b) =>
    `${b.title} ${b.author ?? ""}`.toLowerCase().includes(searchVal)
  );
  if (shown.length === 0) {
    const text = allBooks.length === 0 ? "No texts yet." : "No texts match your search.";
    body.replaceChildren(messageRow(text));
  } else {
    body.replaceChildren(...shown.map(bookRow));
  }
}

async function loadBooks() {
  const body = document.getElementById("books-body");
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