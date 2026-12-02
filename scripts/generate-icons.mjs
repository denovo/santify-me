/** Generate PNG PWA icons and the social preview from the SVG source kit. */
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const icons = join(root, 'public', 'icons');
mkdirSync(icons, { recursive: true });

const render = async (source, target, size) => {
  await sharp(join(icons, source)).resize(size, size).png({ compressionLevel: 9 }).toFile(join(icons, target));
};

await render('icon-source.svg', 'icon-192.png', 192);
await render('icon-source.svg', 'icon-512.png', 512);
await render('icon-maskable-source.svg', 'icon-maskable-512.png', 512);

await sharp(join(root, 'public', 'art', 'og-image.svg'))
  .resize(1200, 630)
  .png({ compressionLevel: 9 })
  .toFile(join(root, 'public', 'og-image.png'));

await sharp(join(icons, 'favicon.svg')).resize(64, 64).png().toFile(join(icons, 'favicon-64.png'));

console.log('PNG icons and social preview generated');
