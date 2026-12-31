// ঐচ্ছিক AI ব্যান্টার প্রক্সি। API key শুধু সার্ভারে থাকে, গেমের কোডে নয়।
// চালাও: OPENAI_API_KEY=... OPENAI_MODEL=<মডেলের নাম> ALLOW_ORIGIN=https://<user>.github.io node server/openai-proxy.mjs
// তারপর গেমের সেটিংসে প্রক্সি URL দাও: http://localhost:8787
import http from 'node:http';

const { OPENAI_API_KEY: KEY, OPENAI_MODEL: MODEL, ALLOW_ORIGIN = 'http://localhost:8000', PORT = 8787 } = process.env;
if (!KEY || !MODEL) { console.error('OPENAI_API_KEY ও OPENAI_MODEL দরকার'); process.exit(1); }
let last = 0;

http.createServer(async (req, res) => {
  res.setHeader('access-control-allow-origin', ALLOW_ORIGIN);
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method !== 'POST') return res.writeHead(204).end();
  if (req.headers.origin !== ALLOW_ORIGIN) return res.writeHead(403).end();
  if (Date.now() - last < 3000) return res.writeHead(429).end();
  last = Date.now();
  let body = '';
  for await (const c of req) { body += c; if (body.length > 1000) return res.writeHead(413).end(); }
  try {
    const { level, hp } = JSON.parse(body);
    const r = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, messages: [
        { role: 'system', content: 'তুমি রেনজি, সামুরাই কাইতোর ব্যঙ্গপ্রবণ কিন্তু বিশ্বস্ত বন্ধু। এক লাইনে, বাংলায় কথা বলো।' },
        { role: 'user', content: `এলাকা: ${String(level).slice(0, 80)}, কাইতোর জীবন: ${Number(hp)}` }
      ] })
    });
    const j = await r.json();
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ line: j.choices?.[0]?.message?.content || '' }));
  } catch { res.writeHead(500).end(); }
}).listen(PORT, '127.0.0.1', () => console.log('banter proxy on', PORT));
