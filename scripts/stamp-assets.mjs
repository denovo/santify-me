#!/usr/bin/env node
/**
 * Release-level cache busting for shared assets.
 *
 * Angular hashes its compiled bundles, but public/ files keep stable URLs and
 * are cached aggressively by browsers and service workers. Stamp each build
 * with a content-derived release id, copy the shared assets into /release/<id>/,
 * and rewrite every source reference to use that immutable path.
 *
 * Run before `ng build`; pass --restore afterwards to put development sources
 * back to their stable paths. Source files are restored using the saved copies,
 * so repeated builds never accumulate stamps.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = join(root, 'public');
const backupDir = join(root, '.cache-bust-backup');
const manifestPath = join(publicDir, 'manifest.webmanifest');
const argument = process.argv[2] ?? 'stamp';
const STAMPED = /\/release\/[a-f0-9]{10}(?=\/|\b)/g;
const RELEASE_TOKEN = '__RELEASE__';

const textFiles = () => {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        if (!['release', 'models', 'wasm'].includes(entry.name)) walk(path);
      } else if (/\.(?:ts|html|css|webmanifest)$/.test(entry.name)) {
        files.push(path);
      }
    }
  };
  walk(join(root, 'src'));
  files.push(manifestPath, join(root, 'ngsw-config.json'));
  return files;
};

const releaseAssets = () => [
  'art/wordmark.svg',
  'art/example-santa.webp',
  'art/example-rudolph.webp',
  'art/example-tree.webp',
  'art/example-pudding.webp',
  'art/team-before.webp',
  'art/team-after.webp',
  'art/team-social.jpg',
  'art/star.svg',
  'art/snowflake.svg',
  'art/santa-waving.svg',
  'art/santa-peeking.svg',
  'art/santa-thumbs-up.svg',
  'art/sparkle.svg',
  'art/camera-frame.svg',
  'art/paper-grain.svg',
  'art/halftone.svg',
  'art/face-santa.svg',
  'art/face-rudolph.svg',
  'art/face-elf.svg',
  'art/accessory-santa-hat.svg',
  'art/accessory-santa-hat-realistic.svg',
  'art/accessory-santa-hat-subtle.svg',
  'art/accessory-santa-hat-subtle-realistic.svg',
  'art/accessory-santa-outfit.svg',
  'art/accessory-beard.svg',
  'art/accessory-moustache.svg',
  'art/accessory-cheeks.svg',
  'art/accessory-antlers.svg',
  'art/accessory-antlers-realistic.svg',
  'art/accessory-elf-outfit.svg',
  'art/accessory-elf-ears.svg',
  'art/accessory-elf-hat.svg',
  'art/accessory-ears.svg',
  'art/accessory-nose.svg',
  ...readdirSync(join(publicDir, 'art'))
    .filter((name) => /^deck-.*\.svg$/.test(name))
    .map((name) => `art/${name}`),
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'favicon.svg',
  'og-image.png',
  'manifest.webmanifest',
];

const binaryFiles = () => {
  const files = [];
  for (const name of releaseAssets()) {
    const path = join(publicDir, name);
    if (existsSync(path)) files.push(path);
  }
  for (const directory of ['models', 'wasm']) {
    const path = join(publicDir, directory);
    if (!existsSync(path)) continue;
    for (const entry of readdirSync(path, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isFile()) files.push(join(path, entry.name));
    }
  }
  return files;
};

function restore() {
  if (!existsSync(backupDir)) {
    rmSync(join(publicDir, 'release'), { recursive: true, force: true });
    return;
  }
  for (const file of textFiles()) {
    const backup = join(backupDir, relative(root, file));
    if (existsSync(backup)) {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, readFileSync(backup));
    }
  }
  rmSync(backupDir, { recursive: true, force: true });
  rmSync(join(publicDir, 'release'), { recursive: true, force: true });
}

if (argument === '--restore') {
  restore();
  process.exit(0);
}

restore();
const files = binaryFiles();
const hash = createHash('sha256');
const sourceFiles = textFiles();
for (const file of [...files, ...sourceFiles].sort()) {
  hash.update(relative(root, file));
  hash.update(readFileSync(file));
}
const release = hash.digest('hex').slice(0, 10);
const releasePrefix = `/release/${release}`;

for (const file of textFiles()) {
  const backup = join(backupDir, relative(root, file));
  mkdirSync(dirname(backup), { recursive: true });
  writeFileSync(backup, readFileSync(file));
}

const manifestBackup = join(backupDir, relative(root, manifestPath));
const manifestSource = existsSync(manifestBackup)
  ? readFileSync(manifestBackup, 'utf8')
  : readFileSync(manifestPath, 'utf8');

for (const file of textFiles()) {
  let contents = readFileSync(file, 'utf8')
    .replace(STAMPED, '')
    .replaceAll(RELEASE_TOKEN, release);
  // Keep the ngsw manifest patterns unstamped: they intentionally match hashed
  // bundles and every cached asset group through a wildcard.
  if (file === manifestPath) {
    contents = manifestSource.replaceAll('/icons/', `${releasePrefix}/icons/`);
  } else if (!file.endsWith('ngsw-config.json')) {
    const patterns = [
      [/\/art\//g, `${releasePrefix}/art/`],
      [/(?<![\w/])art\//g, `${releasePrefix}/art/`],
      [/\/icons\//g, `${releasePrefix}/icons/`],
      [/(?<![\w/])icons\//g, `${releasePrefix}/icons/`],
      [/\/wasm\b/g, `${releasePrefix}/wasm`],
      [/\/models\//g, `${releasePrefix}/models/`],
      [/\bfavicon\.svg/g, `${releasePrefix}/favicon.svg`],
      [/\/og-image\.png/g, `${releasePrefix}/og-image.png`],
      [/\/manifest\.webmanifest/g, `${releasePrefix}/manifest.webmanifest`],
    ];
    for (const [pattern, replacement] of patterns) {
      contents = contents.replace(pattern, replacement);
    }
  }
  // Some replacements see an existing leading slash and produce a protocol-
  // relative URL. Normalise those to a single root-relative slash.
  contents = contents.replace(/\/\/release\//g, '/release/');
  writeFileSync(file, contents);
}

const releaseDir = join(publicDir, 'release', release);
mkdirSync(releaseDir, { recursive: true });
for (const file of files) {
  const target = join(releaseDir, relative(publicDir, file));
  mkdirSync(dirname(target), { recursive: true });
  cpSync(file, target);
}

writeFileSync(join(root, '.cache-bust-release'), `${release}\n`);
console.log(`Cache-busted release: ${release}`);
