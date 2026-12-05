const groupId = window.location.pathname.split("/")[2];

const errorMessage = document.getElementById("settings-error");
const loading = document.getElementById("settings-loading");
const content = document.getElementById("settings-content");
const inviteInput = document.getElementById("invite-link");
const copyButton = document.getElementById("copy-invite");
const copyStatus = document.getElementById("copy-status");
const memberList = document.getElementById("member-list");
const changeTextButton = document.getElementById("change-text");
const changeBookForm = document.getElementById("change-book-form");
const bookSelect = document.getElementById("book-select");
const saveBookButton = document.getElementById("save-book");
const cancelBookButton = document.getElementById("cancel-book");
const changeBookStatus = document.getElementById("change-book-status");

let currentBookId;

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
    currentBookId = group.book_id;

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

// Load available books when the owner clicks Change text
changeTextButton.addEventListener("click", async () => {
  changeBookForm.hidden = false;
  changeBookStatus.textContent = "Loading texts...";
  saveBookButton.disabled = true;
  bookSelect.replaceChildren();

  try {
    const books = [];
    const limit = 50;
    let total;

    do {
      const response = await fetch(
        `/api/books?limit=${limit}&offset=${books.length}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load books");
      }

      books.push(...data.books);
      total = data.total;

      if (data.books.length === 0) break;
    } while (books.length < total);

    for (const book of books) {
      const option = document.createElement("option");

      option.value = book.id;
      option.textContent = book.author
        ? `${book.title} — ${book.author}`
        : book.title;

      option.selected = book.id === currentBookId;

      bookSelect.append(option);
    }

    changeBookStatus.textContent = books.length
      ? ""
      : "No texts available";

    saveBookButton.disabled = books.length === 0;
  } catch (error) {
    changeBookStatus.textContent = error.message;
  }
});

cancelBookButton.addEventListener("click", () => {
  changeBookForm.hidden = true;
  changeBookStatus.textContent = "";
});

// Save the selected book
changeBookForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const bookId = Number(bookSelect.value);

  saveBookButton.disabled = true;
  changeBookStatus.textContent = "";

  try {
    const response = await fetch(
      `/api/groups/${encodeURIComponent(groupId)}/book`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          book_id: bookId,
        }),
      }
    );

    if (response.status === 401) {
      const next = encodeURIComponent(window.location.pathname);
      window.location.href = `/login?next=${next}`;
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to change text");
    }

    await loadSettings();

    changeBookStatus.textContent = "Group text updated!";
  } catch (error) {
    changeBookStatus.textContent = error.message;
  } finally {
    saveBookButton.disabled = false;
  }
});

// Load available books when the owner clicks Change text
changeTextButton.addEventListener("click", async () => {
    changeBookForm.hidden = false;
    changeBookStatus.textContent = "Loading texts...";
    saveBookButton.disabled = true;
    bookSelect.replaceChildren();

    try {
      const books = [];
      const limit = 50;
      let total;

      do {
        const response = await fetch(
          `/api/books?limit=${limit}&offset=${books.length}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.error || "Unable to load books");
        }

        books.push(...data.books);
        total = data.total;

        if (data.books.length === 0) break;
      } while (books.length < total);

      for (const book of books) {
        const option = document.createElement("option");

        option.value = book.id;
        option.textContent = book.author
          ? `${book.title} — ${book.author}`
          : book.title;

        option.selected = book.id === currentBookId;

        bookSelect.append(option);
      }

      changeBookStatus.textContent = books.length
        ? ""
        : "No texts available";

      saveBookButton.disabled = books.length === 0;
    } catch (error) {
      changeBookStatus.textContent = error.message;
    }
  });

  cancelBookButton.addEventListener("click", () => {
    changeBookForm.hidden = true;
    changeBookStatus.textContent = "";
  });

  // Save the selected book
  changeBookForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const bookId = Number(bookSelect.value);

    saveBookButton.disabled = true;
    changeBookStatus.textContent = "";

    try {
      const response = await fetch(
        `/api/groups/${encodeURIComponent(groupId)}/book`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            book_id: bookId,
          }),
        }
      );

      if (response.status === 401) {
        const next = encodeURIComponent(window.location.pathname);
        window.location.href = `/login?next=${next}`;
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to change text");
      }

      await loadSettings();

      changeBookStatus.textContent = "Group text updated!";
    } catch (error) {
      changeBookStatus.textContent = error.message;
    } finally {
      saveBookButton.disabled = false;
    }
  });

loadSettings();