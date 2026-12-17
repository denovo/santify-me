#!/usr/bin/env node
/**
 * Local preview server with cache controls that match a production CDN:
 * hashed index/manifest assets are revalidated on every request, and hashed
 * release assets can be cached immutably.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/santify-me/browser/', import.meta.url));
const port = Number(process.env.PORT ?? 4173);
// Mirror the global response headers used by Cloudflare in production.
const headers = readFileSync(join(root, '_headers'), 'utf8')
  .split('\n')
  .filter((line) => /^  [\w-]+:/.test(line))
  .map((line) => {
    const separator = line.indexOf(':');
    return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
  });
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  const relative = normalize(pathname).replace(/^(\.\.[/\\])+/, '').replace(/^\/+/, '');
  const file = join(root, pathname === '/team' ? 'team.html' : relative || 'index.html');
  if (pathname === '/team/') {
    response.writeHead(301, { Location: '/team' }).end();
    return;
  }
  if (pathname === '/privacy') {
    response.writeHead(301, { Location: '/privacy.html' }).end();
    return;
  }
  if (
    pathname === '/_headers' ||
    pathname === '/_redirects' ||
    !existsSync(file) ||
    !statSync(file).isFile()
  ) {
    response.writeHead(404, { 'Content-Type': types['.txt'] }).end('Not found');
    return;
  }

  const immutable = /\/release\/[a-f0-9]{10}\//.test(pathname);
  const revalidated = /\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(pathname);
  for (const [name, value] of headers) response.setHeader(name, value);
  response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
  response.setHeader('Content-Length', statSync(file).size);
  response.setHeader(
    'Cache-Control',
    immutable
      ? 'public, max-age=31536000, immutable'
      : revalidated
        ? 'public, max-age=31536000, immutable'
        : 'no-cache, no-store, must-revalidate',
  );
  createReadStream(file).pipe(response);
}).listen(port, '0.0.0.0', () => {
  console.log(`Serving ${root} on http://0.0.0.0:${port}`);
});
