export function bookIcon() {
  const icon = document.createElement("span");
  icon.className = "group-icon";
  icon.setAttribute("aria-hidden", "true");

  icon.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24"
         fill="none" stroke="currentColor"
         stroke-width="1.5" stroke-linecap="round"
         stroke-linejoin="round">
      <path d="M12 7v14"/>
      <path d="M3 18V4c4-1 7 0 9 3 2-3 5-4 9-3v14c-4-1-7 0-9 3-2-3-5-4-9-3Z"/>
    </svg>
  `;

  return icon;
}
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

  link.href = b.public_group_id
    ? `/read/${b.id}?group=${b.public_group_id}`
    : `/read/${b.id}`;

  link.textContent = b.title;

  const author = document.createElement("span");
  author.className = "library-author";
  author.textContent = b.author ?? "Unknown";

  details.append(link, author);
  row.append(bookIcon(), details);

  if (onRead) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Read this";
    button.addEventListener("click", () => onRead(b, button));
    row.append(button);
  } else {
    const arrow = document.createElement("a");
    arrow.className = "library-arrow";
    arrow.href = link.href;
    arrow.textContent = "›";
    arrow.setAttribute("aria-label", `Read ${b.title}`);
    row.append(arrow);
  }

  return row;
}