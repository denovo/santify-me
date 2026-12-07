import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = new URL('../dist/santify-me/browser/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('ngsw.json', output), 'utf8'));
const currentFiles = new Map(
  Object.entries(manifest.hashTable).map(([path, hash]) => [hash, path]),
);

// These deployed shells loaded artwork on demand, so a device can still need
// their original files after the shell itself has been cached.
const legacyDeployments = [
  'c5d389ef',
  'f0aef266',
  '5828c0c9',
  'e34bbec9',
  '9ce5344b',
  'd915ddc8',
  '0fd60d0f',
  '192bbf31',
].map((id) => `https://${id}-santify-me.pete-richardson82.workers.dev`);

const origins = new Set([...legacyDeployments, ...process.argv.slice(2)]);
const retained = new Set();
const isVersioned = (path) =>
  /^\/release\/[a-f0-9]{10}\/[\w./-]+$/.test(path) ||
  /^\/(?:main|chunk|styles)-[\w-]+\.(?:js|css)$/.test(path);

async function download(url, contentType) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} fetching ${url}`);
  if (contentType && !response.headers.get('content-type')?.startsWith(contentType)) {
    throw new Error(`Expected ${contentType} at ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function retain(path, contents) {
  const target = fileURLToPath(new URL(`.${path}`, output));
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, contents);
  retained.add(path);
}

for (const origin of origins) {
  const previous = JSON.parse(await download(new URL('/ngsw.json', origin)));
  const releasePaths = new Set();
  for (const [path, hash] of Object.entries(previous.hashTable)) {
    const prefix = path.match(/^\/release\/[a-f0-9]{10}(?=\/)/)?.[0];
    if (prefix) releasePaths.add(prefix);
    if (!isVersioned(path) || path.split('/').includes('..') || retained.has(path)) continue;
    if (manifest.hashTable[path] === hash) continue;

    const matching = currentFiles.get(hash);
    const contents = matching
      ? await readFile(new URL(matching.slice(1), output))
      : await download(new URL(path, origin));
    if (createHash('sha1').update(contents).digest('hex') !== hash) {
      throw new Error(`Historical asset does not match its manifest: ${path}`);
    }
    await retain(path, contents);
  }

  // Early manifests did not list the browser's install metadata in hashTable.
  for (const prefix of releasePaths) {
    for (const [name, contentType] of [
      ['manifest.webmanifest', 'application/manifest+json'],
      ['favicon.svg', 'image/svg+xml'],
    ]) {
      const path = `${prefix}/${name}`;
      if (!retained.has(path) && !manifest.hashTable[path]) {
        await retain(path, await download(new URL(path, origin), contentType));
      }
    }
  }
}

console.log(`Retained ${retained.size} versioned assets for older installs.`);
