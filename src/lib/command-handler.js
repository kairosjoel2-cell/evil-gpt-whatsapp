const { getContentType } = require("@whiskeysockets/baileys");
const { getChat, updateChat } = require("./store");
const commands = require("../commands");

function getText(message) {
  if (!message) return "";
  const type = getContentType(message);
  const value = message[type];
  return value?.text || value?.caption || message.conversation || "";
}

async function handleMessage(sock, msg) {
  const jid = msg.key.remoteJid;
  if (!jid || jid === "status@broadcast" || msg.key.fromMe || msg.message?.protocolMessage) return;
  const text = getText(msg.message).trim();
  if (!text) return;
  const isGroup = jid.endsWith("@g.us");
  const chat = await getChat(jid);
  const prefix = chat.prefix || ".";
  if (!text.startsWith(prefix)) return;

  const parts = text.slice(prefix.length).trim().split(/\s+/);
  const name = (parts.shift() || "").toLowerCase();
  const args = parts;
  const command = commands[name];
  if (!command) {
    await sock.sendMessage(jid, { text: `Unknown command. Send ${prefix}menu to see available commands.` }, { quoted: msg });
    return;
  }

  const sender = msg.key.participant || msg.key.remoteJid;
  const botJid = sock.user?.id?.split(":")[0] + "@s.whatsapp.net";
  const metadata = isGroup ? await sock.groupMetadata(jid).catch(() => null) : null;
  const participant = metadata?.participants?.find(p => p.id === sender);
  const botParticipant = metadata?.participants?.find(p => p.id === botJid || p.id?.startsWith(sock.user?.id?.split(":")[0]));
  const isAdmin = Boolean(participant?.admin);
  const isBotAdmin = Boolean(botParticipant?.admin);
  const isOwner = Boolean(process.env.OWNER_NUMBER && sender.replace(/\D/g, "").endsWith(process.env.OWNER_NUMBER.replace(/\D/g, "")));

  if (command.ownerOnly && !isOwner) return sock.sendMessage(jid, { text: "This command is restricted to the bot owner." }, { quoted: msg });
  if (command.groupOnly && !isGroup) return sock.sendMessage(jid, { text: "This command only works in groups." }, { quoted: msg });
  if (command.adminOnly && !isAdmin && !isOwner) return sock.sendMessage(jid, { text: "Only group admins can use this command." }, { quoted: msg });
  if (command.botAdmin && !isBotAdmin) return sock.sendMessage(jid, { text: "Please make the bot a group admin first." }, { quoted: msg });

  try {
    await command.run({ sock, msg, jid, sender, args, text, prefix, isGroup, isAdmin, isOwner, metadata, chat, updateChat });
  } catch (error) {
    console.error(`[COMMAND:${name}]`, error);
    await sock.sendMessage(jid, { text: "That command ran into an error. Please try again." }, { quoted: msg });
  }
}

module.exports = { handleMessage };
