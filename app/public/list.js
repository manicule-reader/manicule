export function messageRow(text) {
  const p = document.createElement("p");
  p.className = "library-message";
  p.textContent = text;
  return p;
}

//title over author, one row per text
export function bookRow(b) {
  const row = document.createElement("div");
  row.className = "library-row";

  const details = document.createElement("div");
  details.className = "library-book";

  const link = document.createElement("a");
  link.className = "library-title";
  link.href = `/read/${b.id}`;
  link.textContent = b.title;

  const author = document.createElement("span");
  author.className = "library-author";
  author.textContent = b.author ?? "Unknown";

  details.append(link, author);
  row.append(details);
  return row;
}
