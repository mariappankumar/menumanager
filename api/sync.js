// Online copy of the menu, shared by every device (no login: anyone with the site address can use it).
// Storage is Upstash Redis, connected to the project in Vercel, which supplies the two env vars.
// Entries are { path: [time, value] }; for each path the newer time wins.
const KEY = 'menu:v1';
const MAX_BYTES = 2 * 1024 * 1024;

const env = suffix => process.env[Object.keys(process.env).find(k => k.endsWith(suffix))];

async function redis(url, token, command) {
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(command) });
  if (!r.ok) throw new Error(`storage ${r.status}`);
  return (await r.json()).result;
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const url = env('KV_REST_API_URL') || env('UPSTASH_REDIS_REST_URL');
  const token = env('KV_REST_API_TOKEN') || env('UPSTASH_REDIS_REST_TOKEN');
  if (!url || !token) return res.status(503).json({ error: 'storage not connected' });

  const incoming = req.body && req.body.entries;
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return res.status(400).json({ error: 'bad request' });
  if (JSON.stringify(incoming).length > MAX_BYTES) return res.status(413).json({ error: 'too large' });

  try {
    const stored = await redis(url, token, ['GET', KEY]);
    const entries = stored ? JSON.parse(stored) : {};
    const latest = Date.now() + 5 * 60 * 1000;   // a wrong device clock cannot lock a value for ever
    let changed = false;
    for (const [path, e] of Object.entries(incoming)) {
      if (path === '__proto__' || path.length > 300 || !Array.isArray(e) || !Number.isFinite(e[0])) continue;
      const t = Math.min(e[0], latest);
      if (!Object.prototype.hasOwnProperty.call(entries, path) || t > entries[path][0]) { entries[path] = [t, e[1] ?? null]; changed = true; }
    }
    if (changed) {
      const next = JSON.stringify(entries);
      if (next.length > MAX_BYTES) return res.status(413).json({ error: 'too large' });
      // keep the copy from before today's first change for 30 days
      if (stored) await redis(url, token, ['SET', `menu:backup:${new Date().toISOString().slice(0, 10)}`, stored, 'NX', 'EX', 30 * 86400]);
      await redis(url, token, ['SET', KEY, next]);
    }
    res.status(200).json({ entries });
  } catch (err) {
    res.status(502).json({ error: 'storage unavailable' });
  }
};
