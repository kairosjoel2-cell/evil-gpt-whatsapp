const fs = require("fs/promises");
const path = require("path");
const FILE = path.join(process.cwd(), "data", "store.json");
let cache = null;
async function load() {
  if (cache) return cache;
  try { cache = JSON.parse(await fs.readFile(FILE, "utf8")); }
  catch (error) { if (error.code !== "ENOENT") throw error; cache = { chats: {}, users: {} }; }
  return cache;
}
async function save() {
  await fs.mkdir(path.dirname(FILE), { recursive: true });
  const temp = FILE + ".tmp";
  await fs.writeFile(temp, JSON.stringify(cache, null, 2));
  await fs.rename(temp, FILE);
}
async function getChat(jid) {
  const db = await load();
  return db.chats[jid] || { prefix: ".", welcome: false, muted: false };
}
async function updateChat(jid, patch) {
  const db = await load();
  db.chats[jid] = { ...(db.chats[jid] || { prefix: ".", welcome: false, muted: false }), ...patch };
  await save();
  return db.chats[jid];
}
module.exports = { getChat, updateChat };
