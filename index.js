// Compatibility entry point. The original Baileys implementation remains on main.
import("./src/server.js").catch((error) => {
  console.error("[KAIROS] Startup failed:", error.message);
  process.exitCode = 1;
});
