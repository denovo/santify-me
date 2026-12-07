# Santa-ify Me!

A lightweight, fully client-side festive profile-picture maker. Turn yourself into Santa, Rudolph or a Christmas elf without uploading a photo.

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

`wrangler.jsonc` points at the compiled Angular output directory and uses SPA routing.
Set `santify.me` as a custom domain in Cloudflare and point its DNS at the Worker.

See `docs/monetisation.md` for the optional sponsorship model.
