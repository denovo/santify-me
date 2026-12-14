// Private, local-only reader. Neither this server nor the dashboard is shipped to Workers.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { promisify } from 'node:util';

const host = '127.0.0.1:4788';
const account = 'd52b26a839470e964ed7c3af559ba76f';
const sql = `SELECT toDate(timestamp) AS day, blob1 AS event, blob2 AS source,
  SUM(_sample_interval) AS total FROM santify_events
  WHERE timestamp >= NOW() - INTERVAL '30' DAY
  GROUP BY day, event, source ORDER BY day FORMAT JSON`;

async function getCounts() {
  let token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) {
    const { stdout } = await promisify(execFile)('npx',
      ['--yes', 'wrangler@4.171.0', 'auth', 'token', '--json'], { timeout: 20000 });
    token = JSON.parse(stdout).token;
  }
  if (!token) throw new Error('Cloudflare login required');
  const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/analytics_engine/sql`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: sql,
    redirect: 'error', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Cloudflare returned ${response.status}`);
  const { data } = await response.json();
  if (!Array.isArray(data)) throw new Error('Unexpected Cloudflare response');
  return JSON.stringify({ updated: new Date(), data });
}

const assets = new Map([
  ['/', ['text/html', 'dashboard.html']],
  ['/dashboard.js', ['text/javascript', 'dashboard.js']],
  ['/wordmark.svg', ['image/svg+xml', '../public/art/wordmark.svg']],
].map(([path, [type, file]]) => [path, [type, readFileSync(new URL(file, import.meta.url))]]));

let pending;
createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'");
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.headers.host !== host || req.method !== 'GET') return res.writeHead(403).end();
  const asset = assets.get(req.url);
  if (asset) return res.writeHead(200, { 'Content-Type': `${asset[0]}; charset=utf-8` }).end(asset[1]);
  if (req.url !== '/counts' || req.headers['x-dashboard'] !== 'counts') return res.writeHead(404).end();
  try {
    pending ??= getCounts().finally(() => { pending = undefined; });
    const body = await pending;
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(body);
  } catch {
    // Never forward CLI output, tokens or Cloudflare errors to the browser.
    res.writeHead(502).end();
  }
}).listen(4788, '127.0.0.1', () => console.log(`Santify Me dashboard: http://${host}/`));
