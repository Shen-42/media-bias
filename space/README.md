---
title: Crash Framing Labels
emoji: 🚲
colorFrom: gray
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
short_description: Scoring server for the Crash Framing Labels extension
---

Scoring server for the Crash Framing Labels browser extension. It runs the rule-based
labeler from https://github.com/Shen-42/media-bias on the article text the extension
sends, and returns per-sentence labels with their evidence.

Page text is scored in memory and never written to disk or logged. The server answers
only requests from browser-extension origins.

`POST /score` with `{"title": ..., "text": ..., "lang": "en" | "fr"}`; `GET /health`.

Deployed from the GitHub repo by `.github/workflows/deploy-space.yml`; do not edit here.
