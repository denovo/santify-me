# Santa-ify Me!

A lightweight, fully client-side festive profile-picture maker. Turn yourself into Santa, Rudolph, an elf, a Christmas tree, a wreath, a snow globe or a Christmas pudding without uploading a photo.

Public site: **https://santify.me/**

## Features

- MediaPipe face and shoulder tracking with piecewise-affine accessory fitting
- Cut-paper and realistic hat variants, beard, moustache and outfits
- Automatic face-aware square export and circular avatar preview
- Animated 3–2–1 countdown and seasonal face-tracking loader
- Character, accessory, mirror and timer preferences saved locally between visits
- Live camera stream reused across retakes to avoid repeated permission prompts
- Release-based cache busting for artwork, models and WASM
- Offline-capable PWA with optional, opt-in sponsorship

## Deck Yourself artwork

The Tree, Wreath, Snow Globe and Pudding use the same accessory catalog and Canvas 2D renderer as the original looks. Their SVGs live in `public/art/deck-*.svg` and are included automatically in release stamping. The camera decodes only the selected character's artwork; the service worker keeps the illustrations available offline.

- `opening` records a face-surrounding SVG's transparent opening as fractions of its view box. Fitting uses both tracked face width and height. Set `square` for artwork such as the globe that should keep its original proportions. `crown`, `leftEar` and `rightEar` estimate attachment points from the existing forehead and cheek landmarks.
- `order` sets the paint order within a character. Use transparent artwork for back and front layers that share a face anchor. `avatarBounds` describes the painted area to keep inside the circular safe crop; the solo preview and JPEG use that framing. Tight source images get a cream matte where the crop extends past the edge. The circular preview uses the actual JPEG.
- `animation` places occasional glints on the artwork, draws the globe's 22 snow particles, and lets the tips of hats and antlers sway while their bases stay fixed. Capture uses the last displayed phase, the clock pauses in hidden tabs, and reduced-motion users get still overlays. Group images keep the original frame.

## Development

```bash
npm install
npm start
```

Other commands:

```bash
npm test        # unit tests
npm run build   # production build with hashed asset release
npm run e2e     # Playwright browser tests
npm run art     # regenerate SVG artwork
```

## Deployment

The app is hosted on Cloudflare Workers Static Assets. Deploy with:

```bash
npm run build
npx wrangler deploy
```

`wrangler.jsonc` points at the compiled Angular output directory. Cloudflare serves `/` from
`index.html` and returns 404 for unknown paths. Set `santify.me` as a custom domain and configure
a permanent Cloudflare redirect from `www.santify.me` to `santify.me`, preserving the path and query.

See `docs/monetisation.md` for the optional sponsorship model.
