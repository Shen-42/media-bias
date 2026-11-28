import { crx } from "@crxjs/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import manifest from "./manifest.config";

// The Hugging Face Space that runs app/score_server.py (D-104). `npm run dev` uses the
// local server instead; SCORE_URL overrides both.
const HOSTED_SCORE_URL = "https://REPLACE-WITH-HF-USER-crash-framing-labels.hf.space/score";
const LOCAL_SCORE_URL = "http://127.0.0.1:8765/score";

export default defineConfig(({ command }) => {
  const scoreUrl =
    process.env.SCORE_URL ?? (command === "serve" ? LOCAL_SCORE_URL : HOSTED_SCORE_URL);
  if (scoreUrl.includes("REPLACE-WITH")) {
    throw new Error("Set HOSTED_SCORE_URL in vite.config.ts to the Space URL, or set SCORE_URL.");
  }
  return {
    plugins: [react(), crx({ manifest })],
    define: { __SCORE_URL__: JSON.stringify(scoreUrl) },
    server: { port: 5173, strictPort: true, cors: { origin: [/chrome-extension:\/\//] } },
    test: { environment: "jsdom" },
  };
});
