# SOL V12 PRO DOME — Cloudflare Pages package

This package contains a responsive public website and a Pages `_worker.js` backend. The backend is designed to talk to the existing Local Pal helper through a Cloudflare Tunnel protected by Cloudflare Access. It never puts the LM Studio address or Access credentials in browser code.

## Important before publishing

The model server address `http://172.21.112.1:1234` is private to your network. A public website cannot call it directly. This package starts with chat disabled until you configure the protected bridge and Turnstile. Do not publish LM Studio port 1234 directly.

When configured, the route is:

`Visitor browser → public Pages site and Worker → Access-protected Cloudflare Tunnel → Local Pal helper on your PC → LM Studio Nemotron`

Your PC, LM Studio Model Server, and `run-local-pal.bat` must stay running for the local Nemotron model to answer. Because Nemotron is loaded with CPU offload on this machine, replies may be slow. For a site that stays online when your PC is off, move Nemotron to a hosted GPU endpoint and update the bridge target.

## Upload the site without a CLI

1. In Cloudflare, open **Workers & Pages** and choose **Create application → Get started → Drag and drop your files**.
2. Name the project `sol-v12-pro-dome` (or another available name).
3. Upload the contents of this `SOL_V12_Web` folder, including `index.html` and `_worker.js`, then deploy.
4. Open the resulting `*.pages.dev` website. The site itself will work; live chat will show setup-needed until the remaining steps are complete.

Cloudflare Pages dashboard drag-and-drop supports `_worker.js` advanced mode. It does not compile a `/functions` folder on dashboard drag-and-drop, so this package deliberately uses `_worker.js`.

## Connect Nemotron securely

### A. Protect the local helper with a tunnel

1. Make sure the Local Pal helper works on your PC at `http://localhost:3211` and that its `/api/status` includes `nvidia/nemotron-3-nano-4b`.
2. In Cloudflare Zero Trust, create a Tunnel and a public hostname for the Local Pal helper, pointing the origin to `http://localhost:3211` on the PC that runs the helper.
3. Add a self-hosted Access application for that hostname. Create a **Service Auth** policy that permits only a service token. Do not add a broad public bypass.
4. Create a Cloudflare Access service token. Its Client ID and Secret are credentials; keep them private.

The tunnel hostname is public DNS, but Access blocks requests that do not carry the service token. The public website Worker adds those token headers on the server side.

### B. Add Pages variables and secrets

In **Workers & Pages → your Pages project → Settings → Variables and Secrets**, add these for the **Production** environment:

| Name | Type | Value |
|---|---|---|
| `LM_STUDIO_BRIDGE_URL` | Variable | The HTTPS tunnel hostname from step A, with no trailing slash, for example `https://sol-bridge.example.com` |
| `CF_ACCESS_CLIENT_ID` | Secret | The Access service token Client ID |
| `CF_ACCESS_CLIENT_SECRET` | Secret | The Access service token Client Secret |
| `TURNSTILE_SITE_KEY` | Variable | Public site key for a Turnstile widget allowed on your `pages.dev` hostname |
| `TURNSTILE_SECRET` | Secret | Turnstile secret key |

Create the Turnstile widget for the deployed Pages hostname. After saving the variables and secrets, redeploy the Pages project. Never put the Access Client Secret or Turnstile secret in `index.html`.

## What the chat bridge enforces

- Only same-origin chat requests are accepted.
- Every chat request must pass Turnstile verification.
- The Worker limits request size, number of messages, and output tokens.
- Access token values stay in Pages secrets and are sent only to the protected tunnel.
- The UI keeps chat history in memory for the current page session; this package does not save conversations to a database.
- Errors are returned without exposing the private LM Studio address.

If setup is incomplete, `/api/status` reports that clearly and the chat button remains disabled. The page does not pretend to be connected or fabricate AI replies.

## Local use

For local development, open `index.html` or serve this folder locally. The UI will say setup is needed until the Pages Worker and protected tunnel have been configured. The existing Local Pal app at `http://localhost:3211` remains available for private local use.

## Official deployment references

- Cloudflare Pages direct upload: https://developers.cloudflare.com/pages/get-started/direct-upload/
- Pages advanced mode `_worker.js`: https://developers.cloudflare.com/pages/functions/advanced-mode/
- Cloudflare Tunnel: https://developers.cloudflare.com/tunnel/
- Cloudflare Access service tokens: https://developers.cloudflare.com/cloudflare-one/access-controls/service-credentials/service-tokens/
- Workers secrets: https://developers.cloudflare.com/workers/configuration/secrets/
