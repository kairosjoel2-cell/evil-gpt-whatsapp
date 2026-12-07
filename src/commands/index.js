const os = require("os");
const { version } = require("../../package.json");
const commands = {};
const add = (names, config) => names.forEach(name => commands[name] = config);

add(["menu", "help"], { description: "Show command menu", run: async ({ sock, jid, prefix }) => {
  const groups = {
    "BOT": ["menu — show commands", "alive — bot status", "ping — response check", "runtime — uptime and memory", "owner — owner contact"],
    "GROUP": ["groupinfo — group details", "admins — list group admins"],
    "SETTINGS": ["prefix <symbol> — change this chat prefix (admins only)", "welcome on|off — toggle welcome messages (admins only)"]
  };
  const body = Object.entries(groups).map(([title, items]) => `*━━ ${title} ━━*\n${items.map(x => prefix + x).join("\n")}`).join("\n\n");
  await sock.sendMessage(jid, { text: `╭━━━〔 *KAIROS MD* 〕━━━╮\n│ Advanced WhatsApp assistant\n╰━━━━━━━━━━━━━━━━━━╯\n\n${body}\n\n_Prefix: ${prefix}_\n_Build: ${version}_` });
}});
add(["alive"], { description: "Check bot status", run: async ({ sock, jid }) => sock.sendMessage(jid, { text: "KAIROS MD is online and ready. 💙" }) });
add(["ping"], { description: "Check response time", run: async ({ sock, jid, msg }) => {
  const start = Date.now();
  const sent = await sock.sendMessage(jid, { text: "Pinging..." }, { quoted: msg });
  await sock.sendMessage(jid, { text: `Pong! ${Date.now() - start}ms` }, { quoted: sent });
}});
add(["runtime"], { description: "Show uptime and system usage", run: async ({ sock, jid }) => {
  const uptime = process.uptime();
  const fmt = n => `${Math.floor(n / 3600)}h ${Math.floor(n % 3600 / 60)}m ${Math.floor(n % 60)}s`;
  await sock.sendMessage(jid, { text: `*KAIROS MD SYSTEM*\nUptime: ${fmt(uptime)}\nNode: ${process.version}\nPlatform: ${os.platform()}\nMemory: ${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB` });
}});
add(["owner"], { description: "Show owner contact", run: async ({ sock, jid }) => {
  const number = process.env.OWNER_NUMBER;
  await sock.sendMessage(jid, { text: number ? `Bot owner: https://wa.me/${number.replace(/\D/g, "")}` : "Owner contact has not been configured yet." });
}});
add(["groupinfo"], { description: "Show group details", groupOnly: true, run: async ({ sock, jid, metadata }) => {
  const admins = metadata?.participants?.filter(p => p.admin).length || 0;
  await sock.sendMessage(jid, { text: `*GROUP INFORMATION*\nName: ${metadata?.subject || "Unknown"}\nMembers: ${metadata?.participants?.length || 0}\nAdmins: ${admins}\nID: ${jid}` });
}});
add(["admins"], { description: "List group admins", groupOnly: true, run: async ({ sock, jid, metadata }) => {
  const admins = metadata?.participants?.filter(p => p.admin) || [];
  await sock.sendMessage(jid, { text: `*GROUP ADMINS*\n${admins.map((p, i) => `${i + 1}. @${p.id.split("@")[0]}`).join("\n") || "No admins found."}`, mentions: admins.map(p => p.id) });
}});
add(["prefix"], { description: "Change chat command prefix", adminOnly: true, run: async ({ sock, jid, args, updateChat }) => {
  const next = args[0];
  if (!next || next.length > 2 || /\s/.test(next)) return sock.sendMessage(jid, { text: "Usage: .prefix !" });
  await updateChat(jid, { prefix: next });
  await sock.sendMessage(jid, { text: `Command prefix changed to ${next}` });
}});
add(["welcome"], { description: "Toggle group welcome messages", groupOnly: true, adminOnly: true, run: async ({ sock, jid, args, updateChat }) => {
  const value = (args[0] || "").toLowerCase();
  if (!["on", "off"].includes(value)) return sock.sendMessage(jid, { text: "Usage: .welcome on|off" });
  await updateChat(jid, { welcome: value === "on" });
  await sock.sendMessage(jid, { text: `Welcome messages: ${value}` });
}});
module.exports = commands;
