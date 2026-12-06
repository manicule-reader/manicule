const joinButton = document.getElementById("join-button");
const errorMessage = document.getElementById("join-error");


const inviteCode = window.location.pathname.split("/")[2];

function redirectToLogin() {
  const next = encodeURIComponent(window.location.pathname);
  window.location.href = `/login?next=${next}`;
}

async function checkAuthentication() {
  try {
    const response = await fetch("/api/auth/me");

    if (response.status === 401) {
      redirectToLogin();
      return;
    }

    if (!response.ok) {
      throw new Error("Unable to verify authentication");
    }

    joinButton.disabled = false;
  } catch (error) {
    console.error("Authentication check error:", error);
    errorMessage.textContent = error.message;
  }
}

// Join the group when the user clicks the button
joinButton.addEventListener("click", async () => {
  joinButton.disabled = true;
  errorMessage.textContent = "";

  try {
    const response = await fetch(
      `/api/groups/join/${inviteCode}`,
      {
        method: "POST",
      }
    );

    if (response.status === 401) {
      redirectToLogin();
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Unable to join group");
    }

    const group = data.group;

    window.location.href =
      `/read/${group.book_id}?group=${group.id}`;

  } catch (error) {
    console.error("Join group error:", error);
    errorMessage.textContent = error.message;
    joinButton.disabled = false;
  }
});

checkAuthentication();