const form = document.getElementById("upload-form");
const fileInput = document.getElementById("upload-file");
const titleInput = document.getElementById("upload-title");
const authorInput = document.getElementById("upload-author");
const groupInput = document.getElementById("upload-group");
const formatInput = document.getElementById("upload-format");
const submitButton = document.getElementById("upload-submit");
const uploadError = document.getElementById("upload-error");

const MAX_BYTES = 4 * 1024 * 1024;

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (!file || titleInput.value.trim()) return;
  titleInput.value = file.name.replace(/\.txt$/i, "").replace(/[_-]+/g, " ").trim();
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  uploadError.textContent = "";

  const file = fileInput.files[0];
  if (!file) {
    uploadError.textContent = "Choose a .txt file first.";
    return;
  }
  if (file.size > MAX_BYTES) {
    uploadError.textContent = "That file is too big (4 MB max).";
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = "Uploading...";

  try {
    const text = await file.text();

    const res = await fetch("/api/uploads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        title: titleInput.value,
        author: authorInput.value,
        groupName: groupInput.value,
        preserveLines: formatInput.value === "verse",
      }),
    });

    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || "Upload failed");
    }

    window.location.href = `/read/${data.bookId}?group=${data.groupId}`;
  } catch (error) {
    console.error("Upload error:", error);
    uploadError.textContent = error.message;
    submitButton.disabled = false;
    submitButton.textContent = "Upload";
  }
});