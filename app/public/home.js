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

async function showBooks() {
  const body = document.getElementById("books-body");
  try {
    const res = await fetch("/api/books");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    if (data.books.length === 0) {
      body.replaceChildren(messageRow("No texts yet."));
      return;
    }
    body.replaceChildren(...data.books.map((b) => {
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
    }));
  } catch {
    body.replaceChildren(messageRow("Couldn't load texts."));
  }
}

showAccount();
showBooks();