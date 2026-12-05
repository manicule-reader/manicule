export function messageRow(text) {
  const tr = document.createElement("tr");
  const td = document.createElement("td");
  td.colSpan = 4;
  td.className = "meta";
  td.textContent = text;
  tr.append(td);
  return tr;
}

export function bookRow(b) {
  const tr = document.createElement("tr");

  const title = document.createElement("td");
  const link = document.createElement("a");
  link.href = `/read/${b.id}`;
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