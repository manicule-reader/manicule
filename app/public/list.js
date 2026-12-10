export function messageRow(text) {
  const p = document.createElement("p");
  p.className = "library-message";
  p.textContent = text;
  return p;
}

//title over author, one row per text
//onRead adds a "Read this" button (only when creating a group)
export function bookRow(b, onRead) {
  const row = document.createElement("div");
  row.className = "library-row";

  const details = document.createElement("div");
  details.className = "library-book";

  const link = document.createElement("a");
  link.className = "library-title";
  //open the text's public discussion when it has one
  link.href = b.public_group_id
    ? `/read/${b.id}?group=${b.public_group_id}`
    : `/read/${b.id}`;
  link.textContent = b.title;

  const author = document.createElement("span");
  author.className = "library-author";
  author.textContent = b.author ?? "Unknown";

  details.append(link, author);
  row.append(details);

  if (onRead) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Read this";
    button.addEventListener("click", () => onRead(b, button));
    row.append(button);
  }

  return row;
}
