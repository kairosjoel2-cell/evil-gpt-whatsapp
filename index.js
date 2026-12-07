const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason
} = require("@whiskeysockets/baileys");

const P = require("pino");
const axios = require("axios");
const QRCode = require("qrcode");
const http = require("http");
const fs = require("fs/promises");

async function getWhatsAppWebVersion() {
  try {
    const response = await axios.get("https://web.whatsapp.com/", {
      timeout: 15000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
        "Upgrade-Insecure-Requests": "1",
        "Sec-Fetch-Dest": "document",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Site": "none",
        "Sec-Fetch-User": "?1"
      }
    });
    const match = String(response.data).match(/["']?client_revision["']?\s*:\s*(\d+)/);
    if (!match) throw new Error("WhatsApp Web client revision was not found.");
    const version = [2, 3000, Number(match[1])];
    console.log("[BOT] Using live WhatsApp Web version:", version.join("."));
    return version;
  } catch (error) {
    console.error("[BOT] Could not fetch live WhatsApp Web version:", error.message);
    console.error("[BOT] Falling back to the version bundled with Baileys.");
    return undefined;
  }
}


const API_URL = process.env.API_URL ||
  "https://evil-engine-ui.vercel.app/api/generate";

let sock;
let connected = false;
let requesting = false;
let isRegistered = false;
let socketStartedAt = 0;
let latestQR = null;
let qrWaiters = [];
let starting = false;
let connectionState = "starting";
let lastError = null;
let lastUpdateAt = null;
let reconnectTimer = null;

function waitForQR(timeoutMs = 35000) {
  if (latestQR) return Promise.resolve(latestQR);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      qrWaiters = qrWaiters.filter(fn => fn !== onQR);
      reject(new Error("WhatsApp has not sent a QR challenge. Check /health for connection status."));
    }, timeoutMs);
    function onQR(qr) {
      clearTimeout(timer);
      resolve(qr);
    }
    qrWaiters.push(onQR);
  });
}

const page = () => `
<!DOCTYPE html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>KAIROS MD WhatsApp</title>
<style>
body{background:#080d18;color:white;font-family:Arial;text-align:center;padding:45px 15px}
.card{background:#111b2d;padding:25px;border-radius:16px;max-width:360px;margin:auto}
input,button{width:100%;box-sizing:border-box;padding:15px;margin-top:14px;border-radius:9px;border:0;font-size:16px}
input{background:#202d42;color:white}
button{background:#3478f6;color:white;font-weight:bold;cursor:pointer}
button.secondary{background:#26364f}
#code{font-size:30px;letter-spacing:7px;margin:25px 0;color:#70a7ff}
#qrImage{display:none;width:240px;max-width:100%;margin:20px auto;background:white;padding:10px;border-radius:10px}
p{color:#b8c5d8;line-height:1.5}
</style>
</head>
<body>
<div class="card">
<h2>KAIROS MD</h2>
<p>Connect your WhatsApp number</p>
${connected ? "<h3>WhatsApp Connected!</h3>" : `
<input id="phone" placeholder="2348012345678" type="tel">
<button onclick="getCode()">Get Pairing Code</button>
<div id="code"></div>
<p>Or connect by scanning a QR code</p>
<button class="secondary" onclick="showQR()">Get QR Code</button>
<img id="qrImage" alt="WhatsApp connection QR code">
<p id="status">Choose a connection method above.</p>
`}
</div>
<script>
async function getCode(){
 const phone=document.getElementById("phone").value.replace(/\\D/g,"");
 const status=document.getElementById("status");
 const code=document.getElementById("code");
 if(!phone){status.innerText="Enter your WhatsApp number.";return;}
 status.innerText="Generating pairing code...";
 code.innerText="";
 try{
  const r=await fetch("/pair",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({phone})});
  const data=await r.json();
  if(!r.ok) throw new Error(data.error || "Could not generate code");
  code.innerText=data.code;
  status.innerText="Enter this code immediately in WhatsApp → Linked Devices → Link with phone number.";
 }catch(e){status.innerText=e.message;}
}
let qrTimer;
async function loadQR(){
 const status=document.getElementById("status");
 const qrImage=document.getElementById("qrImage");
 try{
  const r=await fetch("/qr",{cache:"no-store"});
  const data=await r.json();
  if(data.qr){
   qrImage.src=data.qr;
   qrImage.style.display="block";
   status.innerText="Open WhatsApp → Linked Devices → Link a device, then scan this QR code.";
  }else{
   status.innerText=data.status || "Waiting for WhatsApp QR code...";
  }
 }catch(e){status.innerText="Could not load QR code. Please try again.";}
}
function showQR(){
 if(qrTimer) clearInterval(qrTimer);
 document.getElementById("code").innerText="";
 document.getElementById("status").innerText="Requesting QR code...";
 loadQR();
 qrTimer=setInterval(loadQR,2000);
}
</script>
</body>
</html>
`;

http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    res.end(JSON.stringify({ ok: true, connected, connectionState, registered: isRegistered, qrReady: Boolean(latestQR), lastUpdateAt, lastError }));
    return;
  }

  if (req.method === "GET" && req.url === "/qr") {
    res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
    if (!latestQR) {
      res.end(JSON.stringify({ qr: null, status: connected ? "WhatsApp is already connected." : "Waiting for WhatsApp QR code. Give it a few seconds and try again." }));
      return;
    }
    QRCode.toDataURL(latestQR, { margin: 2, width: 280 })
      .then(qr => res.end(JSON.stringify({ qr })))
      .catch(error => {
        console.error("QR rendering failed:", error.message);
        res.end(JSON.stringify({ qr: null, status: "Could not create QR image. Try again." }));
      });
    return;
  }

  if (req.method === "POST" && req.url === "/pair") {
    let body = "";
    req.on("data", chunk => body += chunk);
    req.on("end", async () => {
      try {
        const { phone } = JSON.parse(body);
        if (typeof phone !== "string" || !/^\d{10,15}$/.test(phone)) {
          throw new Error("Use country code, without + or a leading 0.");
        }
        if (!sock) throw new Error("WhatsApp is still starting. Wait 10 seconds and refresh.");
        if (isRegistered || connected) throw new Error("This WhatsApp number is already linked to the bot.");
        if (requesting) throw new Error("A code request is already running. Wait a moment.");
        if (Date.now() - socketStartedAt < 5000) {
          throw new Error("WhatsApp is still initializing. Wait 5 seconds and try again.");
        }

        requesting = true;
        // Baileys requires the connection challenge before requesting a pairing code.
        await waitForQR();
        const code = await sock.requestPairingCode(phone);
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ code }));
      } catch (e) {
        console.error("Pairing request failed:", e?.message || "Unknown error", "status:", e?.output?.statusCode || "n/a");
        res.writeHead(400, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ error: e.message }));
      } finally {
        requesting = false;
      }
    });
    return;
  }

  res.writeHead(200, { "Content-Type": "text/html", "Cache-Control": "no-store" });
  res.end(page());
}).listen(process.env.PORT || 3000);

async function startBot() {
  if (starting) return;
  starting = true;
  try {
  console.log("[BOT] Starting WhatsApp socket...");
  const { state, saveCreds } = await useMultiFileAuthState("auth_info");
  isRegistered = Boolean(state.creds.registered);

  const waVersion = await getWhatsAppWebVersion();
  sock = makeWASocket({
    ...(waVersion ? { version: waVersion } : {}),
    auth: state,
    logger: P({ level: "info" }),
    browser: ["KAIROS MD", "Chrome", "2.0.0"],
    printQRInTerminal: false
  });
  socketStartedAt = Date.now();

  sock.ev.on("creds.update", async (update) => {
    if (update.registered) isRegistered = true;
    await saveCreds();
  });

  sock.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
    lastUpdateAt = new Date().toISOString();
    if (connection) {
      connectionState = connection;
      console.log("WhatsApp connection state:", connection);
    }
    if (qr) {
      latestQR = qr;
      const waiters = qrWaiters;
      qrWaiters = [];
      for (const resolve of waiters) resolve(qr);
      console.log("WhatsApp QR challenge received.");
    }
    if (lastDisconnect?.error) {
      lastError = lastDisconnect.error?.message || "Unknown connection error";
      console.error("WhatsApp connection error:", lastError, "status:", lastDisconnect.error?.output?.statusCode || "n/a");
    }
    if (connection === "open") {
      connected = true;
      connectionState = "open";
      lastError = null;
      isRegistered = true;
      latestQR = null;
      console.log("KAIROS MD connected!");
    }

    if (connection === "close") {
      connected = false;
      connectionState = "close";
      latestQR = null;
      const statusCode = lastDisconnect?.error?.output?.statusCode;
      if (sock && sock.ev) sock = null;

      // A 401/logged-out session is invalid. Clear it before starting a fresh login.
      if (statusCode === DisconnectReason.loggedOut || statusCode === 401) {
        try {
          await fs.rm("auth_info", { recursive: true, force: true });
          isRegistered = false;
          console.log("[BOT] Rejected auth state cleared; fresh pairing is available.");
        } catch (error) {
          lastError = "Could not clear rejected auth state: " + error.message;
          console.error(lastError);
        }
      }

      if (!reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          startBot();
        }, statusCode === DisconnectReason.loggedOut || statusCode === 401 ? 1500 : 4000);
      }
    }
  });

  const { getChat } = require("./src/lib/store");
  sock.ev.on("group-participants.update", async ({ id, participants, action }) => {
    if (action !== "add") return;
    const settings = await getChat(id).catch(() => null);
    if (!settings?.welcome) return;
    const group = await sock.groupMetadata(id).catch(() => null);
    for (const participant of participants || []) {
      await sock.sendMessage(id, {
        text: `Welcome @${participant.split("@")[0]} to *${group?.subject || "the group"}*! Please read the group description and enjoy your stay. 💙`,
        mentions: [participant]
      }).catch(error => console.error("[WELCOME]", error.message));
    }
  });

  const { handleMessage } = require("./src/lib/command-handler");
  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;
    for (const msg of messages) {
      try {
        await handleMessage(sock, msg);
      } catch (error) {
        console.error("[MESSAGE HANDLER]", error);
      }
    }
  });
  } catch (error) {
    connectionState = "error";
    lastError = error.message;
    console.error("[BOT STARTUP ERROR]", error);
  } finally {
    starting = false;
  }
}

startBot();
