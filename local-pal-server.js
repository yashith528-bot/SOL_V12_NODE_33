const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const HOST = '127.0.0.1';
const PORT = Number(process.env.LOCAL_PAL_PORT) || 3211;
const LM_STUDIO_URL = process.env.LM_STUDIO_URL || 'http://172.21.112.1:1234';
const PAGE = path.join(__dirname, 'lm-studio-chatbot.html');

async function getModels() {
  const response = await fetch(`${LM_STUDIO_URL}/v1/models`, { signal: AbortSignal.timeout(2500) });
  if (!response.ok) throw new Error(`LM Studio returned HTTP ${response.status}`);
  const data = await response.json();
  return Array.isArray(data.data) ? data.data : [];
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && (req.url === '/' || req.url === '/lm-studio-chatbot.html')) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    fs.createReadStream(PAGE).pipe(res);
    return;
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    try {
      const models = await getModels();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ server: true, models: models.map((model) => model.id) }));
    } catch {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ server: false, models: [] }));
    }
    return;
  }

  if (req.method === 'POST' && req.url === '/api/chat/completions') {
    try {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) throw new Error('Request is too large.');
        chunks.push(chunk);
      }
      const requestBody = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!requestBody.model) {
        const models = await getModels();
        if (!models.length) throw new Error('No model is loaded in LM Studio yet.');
        requestBody.model = models[0].id;
      }
      const upstream = await fetch(`${LM_STUDIO_URL}/v1/chat/completions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(10 * 60 * 1000),
      });
      const body = await upstream.arrayBuffer();
      res.writeHead(upstream.status, {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      });
      res.end(Buffer.from(body));
    } catch (error) {
      res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: { message: `${error.message} Check that LM Studio's Model Server is running at ${LM_STUDIO_URL}.` } }));
    }
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.listen(PORT, HOST, () => {
  console.log(`Local Pal is ready at http://localhost:${PORT}`);
  console.log('Keep this window open while chatting. Press Ctrl+C to stop.');
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { detached: true, stdio: 'ignore' }).unref();
  }
});
