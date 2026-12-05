const groupId = window.location.pathname.split("/")[2];

const errorMessage = document.getElementById("settings-error");
const loading = document.getElementById("settings-loading");
const content = document.getElementById("settings-content");
const inviteInput = document.getElementById("invite-link");
const copyButton = document.getElementById("copy-invite");
const copyStatus = document.getElementById("copy-status");
const memberList = document.getElementById("member-list");
const changeTextButton = document.getElementById("change-text");

async function loadSettings() {
  try {
    const response = await fetch(
      `/api/groups/${encodeURIComponent(groupId)}/settings`
    );

    if (response.status === 401) {
      const next = encodeURIComponent(window.location.pathname);
      window.location.href = `/login?next=${next}`;
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to load group settings");
    }

    const { group, members, is_owner } = data;

    document.getElementById("group-name").textContent = group.name;

    inviteInput.value =
      `${window.location.origin}/join/${encodeURIComponent(group.invite_code)}`;

    document.getElementById("members-heading").textContent =
      `Members (${members.length})`;

    memberList.replaceChildren();

    for (const member of members) {
      const row = document.createElement("li");

      const username = document.createElement("span");
      username.textContent = member.username;

      const role = document.createElement("span");
      role.className = "member-role";
      role.textContent = member.is_owner ? "Owner" : "Member";

      row.append(username, role);
      memberList.append(row);
    }

    document.getElementById("book-title").textContent =
      group.book_title;

    document.getElementById("book-author").textContent =
      group.book_author || "";

    document.getElementById("back-reader").href =
      `/read/${group.book_id}?group=${group.id}`;

    changeTextButton.hidden = !is_owner;

    content.hidden = false;
  } catch (error) {
    console.error("Settings error:", error);
    errorMessage.textContent = error.message;
  } finally {
    loading.hidden = true;
  }
}

copyButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(inviteInput.value);
    copyStatus.textContent = "Invite link copied!";
  } catch {
    inviteInput.select();
    copyStatus.textContent = "Select and copy the invitation link manually.";
  }
});

loadSettings();