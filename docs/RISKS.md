# Browser compatibility, performance risks and measurements

## 1. Browser compatibility risks

| Risk | Impact | Mitigation | Status |
|---|---|---|---|
| `getUserMedia` requires secure context | Camera blocked on plain HTTP | Serve over HTTPS; localhost exempt. Document deployment requirement. | Handled |
| iOS Safari before 16.4 limits `requestVideoFrameCallback` | Jittery overlay | Feature-detect; fall back to `requestAnimationFrame` driven by latest detected pose. | Handled |
| iOS Safari may pause video in background | Stale frame | `visibilitychange` pauses inference and stops camera; resume on foreground with user gesture. | Handled |
| WASM SIMD support varies | Model init failure on old browsers | MediaPipe runtime self-hosted with both internal and module variants; surface a clear "unsupported browser" message with upload fallback. | Handled |
| Front-camera `facingMode` ignored by some Android browsers | Switching appears broken | Enumerate devices and fall back to deviceId switching; report actual facing mode. | Handled |
| Web Share API file support inconsistent (desktop Chrome/Firefox) | Share button fails | Feature-detect `navigator.canShare({files})`; hide or fall back to download with a clear label. | Handled |
| SVG `drawImage` tainting / sizing quirks (older Safari) | Blank export | All SVG assets are same-origin; preload as `Image` with explicit natural size; raster fallback noted in README if needed. | Test in matrix |
| High-DPR canvases on mobile | Memory pressure / slow export | Preview canvas capped at devicePixelRatio ≤ 2; export fixed at 1080²; release canvases on teardown. | Handled |
| `canvas.toBlob` async timing | Empty file | Await `toBlob`, verify non-null, then trigger download/share. | Handled |
| Permissions API not universal | Can't pre-check permission | Request only on explicit user action, classify `NotAllowedError` / `NotFoundError` / `NotReadableError` from the exception. | Handled |

Manual verification is still required on iOS Safari, Android Chrome, desktop Chrome,
desktop Safari and Firefox. Results go into the README's compatibility table.

## 2. Performance risks

| Risk | Target | Approach |
|---|---|---|
| Initial bundle | < 180 KB gzipped JS | Standalone components, no UI framework, lazy MediaPipe import, no router |
| LCP | < 2.5 s | Inline critical CSS in `styles.css`, SVG hero asset, no webfont |
| CLS | < 0.1 | Fixed aspect-ratio camera frame, explicit SVG dimensions, no late-loading layout shifts |
| INP | < 200 ms | No change detection per frame; controls update signals only |
| Model download | Measure (≈3.6 MB task + runtime wasm) | Self-hosted, lazy-loaded, cached by service worker |
| Model initialisation | Measure | Created once on entering camera screen, reused for retakes |
| Inference duration | < 25 ms typical | Adaptive cadence 24 Hz → 12 Hz; one face; skip frames when hidden |
| Preview frame rate | Smooth on typical mobile | Render from latest pose via rAF; transforms on canvas only |
| Export duration | < 400 ms | Single 1080² canvas, reused preloaded images, no re-encoding passes |
| Memory | No growth across retakes | Stop tracks, destroy landmarker, null canvases/images on teardown |

## 3. Measurements (fill during Milestone 7)

Record real numbers here — targets are not guarantees:

| Metric | Device / browser | Value | Date |
|---|---|---|---|
| Lighthouse performance (welcome) | | | |
| LCP | | | |
| CLS | | | |
| INP | | | |
| Camera startup time | | | |
| Model download size | self-hosted | 3.6 MB task + ~14 MB wasm runtime | |
| Model initialisation time | | | |
| Median inference duration | | | |
| Preview rendering frame rate | | | |
| Photo export duration | | | |
| Peak JS heap during capture | | | |

## 4. Privacy/security review checklist

- [ ] No network request after initial static asset + model fetch
- [ ] No analytics, ads, trackers, cookies or storage
- [ ] Camera stopped on screen exit, tab hide and teardown
- [ ] Landmarks never persisted or logged
- [ ] Only facial geometry read; no identity APIs
- [ ] HTTPS documented as a deployment requirement
- [ ] Service worker caches only same-origin static assets and model/wasm files
