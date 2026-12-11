const username = document.getElementById("username");
const logoutButton = document.getElementById("logout-button");
const createGroupButton = document.getElementById("create-group-button");
const uploadTextButton = document.getElementById("upload-text-button");
const groupsList = document.getElementById("groups-list");
const groupsError = document.getElementById("groups-error");
const createGroupForm = document.getElementById("create-group-form");
const groupNameInput = document.getElementById("group-name");
const cancelCreateGroup = document.getElementById("cancel-create-group");

async function loadCurrentUser() {
  const response = await fetch("/api/auth/me");

  if (response.status === 401) {
    window.location.href = "/login";
    return;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Unable to load user");
  }

  username.textContent = data.user.username;
}

async function loadGroups() {
  const response = await fetch("/api/groups");

  if (response.status === 401) {
    window.location.href = "/login";
    return;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Unable to load groups");
  }

  groupsList.replaceChildren();

  if (data.groups.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.textContent = "You haven't joined any groups yet.";
    groupsList.appendChild(emptyMessage);
    return;
  }

  for (const group of data.groups) {
    const groupLink = document.createElement("a");
    groupLink.className = "group-row";
    groupLink.href = `/read/${group.book_id}?group=${group.id}`;

    // Decorative book icon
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

    const details = document.createElement("div");
    details.className = "group-details";

    const name = document.createElement("strong");
    name.className = "group-name";
    name.textContent = group.name;

    const book = document.createElement("span");
    book.className = "group-book";
    book.textContent = group.book_title;

    details.append(name, book);

    const meta = document.createElement("div");
    meta.className = "group-meta";

    const members = document.createElement("span");
    members.className = "group-members";
    members.textContent =
      `${group.member_count} ${group.member_count === 1 ? "member" : "members"}`;

    const arrow = document.createElement("span");
    arrow.className = "group-arrow";
    arrow.textContent = "›";
    arrow.setAttribute("aria-hidden", "true");

    meta.append(members, arrow);

    groupLink.append(icon, details, meta);
    groupsList.appendChild(groupLink);
  }
}

async function loadPage() {
  groupsError.textContent = "";

  try {
    await Promise.all([
      loadCurrentUser(),
      loadGroups(),
    ]);
  } catch (error) {
    console.error("My Groups error:", error);
    groupsError.textContent = error.message;
  }
}

logoutButton.addEventListener("click", async () => {
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "Unable to log out");
    }

    window.location.href = "/login";
  } catch (error) {
    console.error("Logout error:", error);
    groupsError.textContent = error.message;
  }
});

createGroupButton.addEventListener("click", () => {
    createGroupForm.hidden = false;
    createGroupButton.hidden = true;
    groupNameInput.focus();
  });
  cancelCreateGroup.addEventListener("click", () => {
    createGroupForm.hidden = true;
    createGroupButton.hidden = false;
    groupNameInput.value = "";
  });

  createGroupForm.addEventListener("submit", (event) => {
    event.preventDefault();

    const groupName = groupNameInput.value.trim();

    if (!groupName) {
      return;
    }
    window.location.href =
      `/library?groupName=${encodeURIComponent(groupName)}`;
});

uploadTextButton.addEventListener("click", () => {
  window.location.href = "/upload";
});

loadPage();