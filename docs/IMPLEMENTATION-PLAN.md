# Santa-ify Me! — Technical implementation plan

Status: agreed before production code (brief §21). This document is the map; the other
docs in this folder hold the design system, illustration style, landmark anchoring
contract and the risk register.

## 1. Shape of the application

A single-page, standalone Angular application with **three screens** and no router:

| Screen | State | Responsibility |
|---|---|---|
| Welcome | `screen = 'welcome'` | Brand personality, explanation, two explicit entry points |
| Camera | `screen = 'camera'` | Camera/photo source, live tracking, character + accessory controls, shutter |
| Results | `screen = 'results'` | Square export, circular avatar preview, download/share/retake |

Screen transitions are driven by signals in `AppStateService`. No NgRx, no router, no
backend. Everything that is not UI state is a small, injectable service.

```text
src/app/
  app.ts / app.html / app.css        shell + screen switch
  app.config.ts                      providers, PWA service worker
  core/
    app-state.service.ts             signals: screen, character, toggles, status, errors
    camera.service.ts                MediaDevices lifecycle, facing mode, upload source
    face-tracker.service.ts          lazy MediaPipe load, detect loop, smoothing, loss
    accessory-catalog.ts             character + accessory definitions (data only)
    accessory-geometry.ts            PURE placement maths (unit-testable)
    smoothing.ts                     PURE filters (unit-testable)
    scene-renderer.ts                shared source→canvas transform + accessory drawing
    capture.service.ts               square 1080 export, circular preview, share/download
  screens/  welcome / camera / results (standalone components)
  ui/       mascot, character-picker, status-message (standalone components)
public/
  art/         original SVG brand + character assets
  icons/       PWA icons (SVG + generated PNG)
  models/      self-hosted face_landmarker.task
  wasm/        self-hosted MediaPipe runtime
```

## 2. Dependency choices

- **Angular 22.x**, standalone components, signals, strict TypeScript, CSS (no Tailwind —
  the design uses a small, hand-written token set and avoids a build-time utility framework).
- **`@mediapipe/tasks-vision`** `FaceLandmarker`, lazy-imported inside `FaceTrackerService`.
  Only geometry is read; no face identity or recognition APIs are used.
- **Canvas API** for both the live accessory overlay and the final export. Using one
  renderer for both guarantees the capture matches the preview.
- **Angular service worker** (`@angular/service-worker`) with `ngsw-config.json`.
- **Playwright** for end-to-end tests; Angular's built-in Vitest runner for unit tests.
- Static hosting (Cloudflare Pages / Netlify). Build output is `dist/santify-me/browser`.

## 3. Key technical decisions

1. **One renderer, two viewports.** Accessory placement is computed in *source video
   pixel space*. A `SceneTransform` maps source → destination. The preview uses a square
   "cover" transform; the export uses a face-centred crop transform with extra headroom.
   The same `drawScene()` function is called in both cases, so WYSIWYG.
2. **Mirroring is a global transform.** Landmarks stay in un-mirrored source coordinates;
   the mirror is applied to video and accessories together. This removes a whole class of
   "hat on the wrong side" bugs and makes mirroring consistency directly testable.
3. **Decouple inference from rendering.** Inference runs at an adaptive cadence (target
   24 Hz, degrade to 12 Hz on slow devices); rendering runs every animation frame using
   the latest smoothed pose. No Angular change detection runs per frame.
4. **Smoothing lives in pure functions.** Position, scale and roll use an adaptive
   exponential filter with velocity-aware damping, implemented as pure modules with unit
   tests. Tracking loss holds the last pose briefly, then hides accessories instead of
   snapping.
5. **Camera is released aggressively.** `visibilitychange`, screen exit and component
   teardown all call `stop()`. MediaPipe is destroyed when leaving the camera screen and
   re-created lazily on return.
6. **Privacy by construction.** No network calls after the initial static asset/model
   fetch, no storage, no analytics, no `localStorage`, no landmarks persisted.

## 4. Data flow

```text
MediaStream / HTMLImageElement
        │  video frame
        ▼
FaceTracker (throttled detect) ──► landmarks (478 pts, normalised)
        │
        ├─► geometry: centre, faceWidth, faceHeight, roll  (pure)
        ├─► smoothing: pose filter                          (pure)
        └─► accessory placement from specs                  (pure)
                    │
                    ▼
             drawScene(ctx, source, pose, viewport, character, toggles)
                    │
         ┌──────────┴───────────┐
         ▼                      ▼
  preview canvas       1080×1080 export canvas → Blob → download / Web Share
```

## 5. Build sequence (small, independently testable milestones)

| # | Milestone | Exit criteria |
|---|---|---|
| 1 | **Tracking PoC** | Self-hosted model loads; a hat-shaped test SVG follows a real face, rotates with tilt, scales with distance, survives brief tracking loss. |
| 2 | **Brand identity** | Original mascot poses, wordmark, three characters, icons and decorations exist as optimised SVG with a documented style guide. |
| 3 | **Camera experience** | Permission flow, front/back switching, mirrored preview, square frame, upload fallback, friendly error states, resource cleanup. |
| 4 | **Character filters** | Santa, Rudolph and Elf with per-accessory toggles, all using the shared anchoring system. |
| 5 | **Photo export** | Face-centred 1080 square, circular preview, JPEG download, Web Share with fallback, retake. |
| 6 | **Polish** | Microcopy, reduced-motion, focus/contrast/announcements, loading and error states. |
| 7 | **Release** | PWA installability, offline after cache, Playwright suite, performance measurement, deployment notes. |

Each milestone ends with the unit/e2e tests that cover it, so regressions are isolated.

## 6. Verification plan

- **Unit:** accessory positioning, smoothing, mirroring, crop maths, state transitions,
  error classification, export filename/MIME.
- **E2E (Playwright, simulated camera):** permission granted/denied/no-device, character
  selection, toggles, capture, download, upload fallback, camera switch, keyboard path,
  responsive viewports, offline after service-worker activation.
- **Manual matrix:** iOS Safari, Android Chrome, desktop Chrome, desktop Safari, Firefox.
  Results and known limitations go in `README.md`.
- **Performance:** record the six numbers in `docs/RISKS.md` during Milestone 7. Targets are
  measured, not assumed.

## 7. Out of scope for MVP

Christmas Chaos, group photos, animated GIFs, snowfall, background replacement,
postcards, jumpers, Grumpy Santa, randomiser, countdown, party mode and other seasonal
editions. They are intentionally deferred; adding one must not complicate the core path.
