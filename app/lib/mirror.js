const axios = require("axios");
const contact = process.env.gutenberg_contact;
const USER_AGENT = contact
  ? `manicule-school-project (${contact})`
  : "manicule-school-project";

const BASE = "https://mirrors.xmission.com/gutenberg/";

//constructs the proper URL for the given text id
function bookDirUrl(id) {
  let url = BASE;
  //texts of id length 1 are prepended with a 0
  if (id.length === 1) {
    url += "0/";
  }
  for (let i = 0; i < id.length - 1; i++) {
    url += `${id.charAt(i)}/`;
  }
  return url + `${id}/`;
}

//returns the raw text, or null if every candidate 404s. throws on anything else
async function fetchFromMirror(id) {
  const dir = bookDirUrl(id);
  //gutenberg isn't consistent about filenames, try a couple
  const filenames = [`${id}-0.txt`, `${id}.txt`, `${id}-8.txt`];

  for (const filename of filenames) {
    try {
      const response = await axios.get(dir + filename, {
        headers: { "User-Agent": USER_AGENT },
        //get raw bytes so we can pick the decoding ourselves
        responseType: "arraybuffer",
        timeout: 30000,
      });
      //-8 files are latin-1, everything else is utf-8
      const encoding = filename.endsWith("-8.txt") ? "latin1" : "utf-8";
      return new TextDecoder(encoding).decode(response.data);
    } catch (error) {
      //only keep trying if the file wasn't found
      if (error.response && error.response.status === 404) continue;
      throw error;
    }
  }
  return null;
}

module.exports = { bookDirUrl, fetchFromMirror };