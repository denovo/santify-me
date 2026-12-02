#!/usr/bin/env node
/**
 * Local preview server with cache controls that match a production CDN:
 * hashed index/manifest assets are revalidated on every request, and hashed
 * release assets can be cached immutably.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/santify-me/browser/', import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
};

createServer((request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  const pathname = decodeURIComponent(url.pathname);
  const relative = normalize(pathname).replace(/^(\.\.[/\\])+/, '').replace(/^\/+/, '');
  let file = join(root, relative || 'index.html');
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');

  const immutable = /\/release\/[a-f0-9]{10}\//.test(pathname);
  const revalidated = /\/[^/]+-[A-Za-z0-9_-]{8,}\.(?:js|css)$/.test(pathname);
  response.setHeader('Content-Type', types[extname(file)] ?? 'application/octet-stream');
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
