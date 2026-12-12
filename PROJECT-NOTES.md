# SOL V12 Web project notes

## Files
- `index.html`: public dark-themed SOL V12 website and chat interface.
- `_worker.js`: Cloudflare Pages Advanced Mode Worker for `/api/status` and `/api/chat/completions`.
- `README.md`: deployment and secure bridge setup instructions.
- `local-pal-server.js`: separate Node.js helper for the local LM Studio bridge.

## Important
GitHub stores and versions this source code; it does not run the Node.js helper or host the AI model.
For the public website and Worker, follow `README.md` and deploy through Cloudflare Pages.

`local-pal-server.js` expects a sibling file named `lm-studio-chatbot.html`, which was not included in the files supplied for this ZIP. The local helper is therefore not ready to run from this package until that HTML file is added.

Do not publish LM Studio's port 1234 directly or commit Cloudflare Access / Turnstile secret values.
