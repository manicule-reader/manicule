const account = document.getElementById("account");

try {
  const res = await fetch("/api/auth/me");
  if (res.ok) {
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
  }
} catch {
  
}