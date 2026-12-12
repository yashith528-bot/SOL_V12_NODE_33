const MODEL_ID = "nvidia/nemotron-3-nano-4b";
const MAX_BODY_BYTES = 48 * 1024;
const MAX_MESSAGES = 24;
const MAX_OUTPUT_TOKENS = 512;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function configured(env) {
  return Boolean(env.LM_STUDIO_BRIDGE_URL && env.CF_ACCESS_CLIENT_ID && env.CF_ACCESS_CLIENT_SECRET && env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET);
}

function accessHeaders(env) {
  return {
    "CF-Access-Client-Id": env.CF_ACCESS_CLIENT_ID,
    "CF-Access-Client-Secret": env.CF_ACCESS_CLIENT_SECRET,
  };
}

async function verifyTurnstile(request, token, env) {
  if (!token || !env.TURNSTILE_SECRET) return false;
  const form = new FormData();
  form.set("secret", env.TURNSTILE_SECRET);
  form.set("response", token);
  const remoteIp = request.headers.get("CF-Connecting-IP");
  if (remoteIp) form.set("remoteip", remoteIp);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const result = await response.json();
    return result.success === true && (!result.action || result.action === "sol_chat");
  } catch {
    return false;
  }
}

async function getStatus(env) {
  if (!configured(env)) {
    return json({ ready: false, message: "Finish the protected bridge and Turnstile setup in README.md." });
  }
  try {
    const base = env.LM_STUDIO_BRIDGE_URL.replace(/\/+$/, "");
    const response = await fetch(`${base}/api/status`, { headers: accessHeaders(env), signal: AbortSignal.timeout(8000) });
    if (!response.ok) return json({ ready: false, message: "The protected model bridge is not responding." });
    const status = await response.json();
    const ready = status.server === true && Array.isArray(status.models) && status.models.includes(MODEL_ID);
    return json({ ready, model: MODEL_ID, turnstileSiteKey: env.TURNSTILE_SITE_KEY, message: ready ? "Nemotron is connected." : "Start the Local Pal helper and load Nemotron 3 Nano 4B in LM Studio." });
  } catch {
    return json({ ready: false, message: "The protected model bridge could not be reached. Check that your PC and LM Studio are on." });
  }
}

async function chat(request, env) {
  if (!configured(env)) return json({ error: "Public AI setup is incomplete. Follow README.md to configure the protected model bridge." }, 503);
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) return json({ error: "Message is too large. Shorten it and try again." }, 413);
  let payload;
  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) return json({ error: "Message is too large. Shorten it and try again." }, 413);
    payload = JSON.parse(raw);
  } catch {
    return json({ error: "The chat request was not valid JSON." }, 400);
  }
  if (!Array.isArray(payload.messages) || payload.messages.length === 0 || payload.messages.length > MAX_MESSAGES) {
    return json({ error: "Send between 1 and 24 messages." }, 400);
  }
  if (payload.messages.some(m => !m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string" || m.content.length > 8000)) {
    return json({ error: "One of the messages is invalid or too long." }, 400);
  }
  if (!(await verifyTurnstile(request, payload.turnstileToken, env))) return json({ error: "The anti-abuse check failed. Refresh the page and try again." }, 403);

  const messages = [
    { role: "system", content: "You are SOL, a clear, friendly and practical assistant. Answer directly and briefly. Explain school and technical topics in simple steps. Do not reveal private reasoning. Distinguish confirmed facts from assumptions and proposals. Never claim a project or hardware was tested unless it was." },
    ...payload.messages.filter(m => m.role !== "system"),
  ];
  const base = env.LM_STUDIO_BRIDGE_URL.replace(/\/+$/, "");
  try {
    const upstream = await fetch(`${base}/api/chat/completions`, {
      method: "POST",
      headers: { ...accessHeaders(env), "content-type": "application/json", "accept": "application/json" },
      body: JSON.stringify({ model: MODEL_ID, messages, temperature: 0.4, max_tokens: MAX_OUTPUT_TOKENS, stream: false }),
      signal: AbortSignal.timeout(120000),
    });
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok || !data) return json({ error: "Nemotron could not complete the reply. Check that it is loaded in LM Studio." }, 502);
    return json(data, upstream.status);
  } catch {
    return json({ error: "Nemotron did not respond in time. Check that your PC, Local Pal helper, and LM Studio are running." }, 504);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/status") return getStatus(env);
    if (request.method === "POST" && url.pathname === "/api/chat/completions") {
      if (request.headers.get("origin") && request.headers.get("origin") !== url.origin) return json({ error: "Cross-site requests are not allowed." }, 403);
      return chat(request, env);
    }
    if (url.pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
