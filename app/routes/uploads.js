const express = require("express");
const requireAuth = require("../middleware/auth");
const { importUpload, UnsupportedFormatError } = require("../services/textService");

const router = express.Router();

const MAX_UPLOAD = "5mb";

//trimmed string, or "" for anything that isn't a string
const clean = (v) => (typeof v === "string" ? v.trim() : "");

router.post("/", requireAuth, express.json({ limit: MAX_UPLOAD }), async (req, res) => {
  const text = typeof req.body.text === "string" ? req.body.text : "";
  const title = clean(req.body.title);
  const author = clean(req.body.author) || null;
  const preserveLines = req.body.preserveLines === true;
  //group defaults to the text's title
  const groupName = clean(req.body.groupName) || title.slice(0, 100);

  if (!text.trim()) {
    return res.status(400).json({ error: "The file is empty" });
  }
  if (!title || title.length > 200) {
    return res.status(400).json({ error: "Title is required (200 characters max)" });
  }
  if (author && author.length > 200) {
    return res.status(400).json({ error: "Author must be 200 characters or fewer" });
  }
  if (groupName.length > 100) {
    return res.status(400).json({ error: "Group name must be 100 characters or fewer" });
  }

  try {
    const saved = await importUpload({
      text,
      title,
      author,
      groupName,
      userId: req.session.userId,
      preserveLines,
    });
    return res.status(201).json(saved);
  } catch (err) {
    if (err instanceof UnsupportedFormatError) {
      return res.status(422).json({ error: "We couldn't split this file into chapters" });
    }
    console.error("Upload error:", err);
    return res.status(500).json({ error: "Unable to save the upload" });
  }
});

//answer in JSON here
router.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "That file is too big (4 MB max)" });
  }
  next(err);
});

module.exports = router;