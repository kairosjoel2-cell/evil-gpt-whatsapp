# KAIROS MD Commands

Commands are registered in `src/commands/index.js`. Each command receives:
`sock, msg, jid, sender, args, text, prefix, isGroup, isAdmin, isOwner, metadata, chat, updateChat`.

Optional guards: `groupOnly`, `adminOnly`, `ownerOnly`, and `botAdmin`.

Keep commands permission-checked, rate-limited where appropriate, and respectful of WhatsApp group members. Avoid unsolicited bulk messaging.
