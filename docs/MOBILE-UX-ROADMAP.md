# Santify Me! — Mobile UX roadmap

**Goal:** A first-time phone user can choose or take a photo, try several looks, and save the intended picture in portrait or landscape, including when they rotate the phone mid-flow.

This roadmap covers [Nielsen’s ten usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) in release order, with a separately shippable landscape follow-up to phase 02. The review covered the live app at 320×568, 360×640, and larger mobile viewports in Chromium and WebKit. Camera feeds and failure states were simulated. Native permissions, file pickers, and share sheets still need physical-device checks.

## Release order

| Phase | Heuristic | What ships | Depends on |
| --- | --- | --- | --- |
| 01 | 3. User control and freedom | Change looks and return from Results without losing the photo | — |
| 02 | 8. Aesthetic and minimalist design | Start and save without scrolling on a compact phone | 01 |
| 03 | 9. Error recognition, diagnosis, and recovery | Recover on the screen where the problem occurs | 01 |
| 04 | 2. Match with the real world | A still-photo editor and a distinct live shutter | 01, 03 |
| 05 | 5. Error prevention | Choose full photo or square avatar before export | 04 |
| 06 | 1. Visibility of system status | Accurate progress during permission, tracking, and export | 03–05 |
| [02 follow-up](#phase-02-follow-up--work-in-landscape) | 8. Aesthetic and minimalist design | Complete the photo flow in landscape, including in the installed app | 02, 06 |
| 07 | 6. Recognition rather than recall | Compare illustrated looks on the current photo | 01, 04 |
| 08 | 4. Consistency and standards | Browser and device Back follow the edit flow | 01, 07 |
| 09 | 7. Flexibility and efficiency of use | Returning users can reopen their last look in one tap | 04, 07–08 |
| 10 | 10. Help and documentation | Short, actionable guidance at the point of need | 02–09 |

## How to use this plan in a fresh session

1. Paste the phase’s handoff prompt into a fresh session on the branch with the previous released phase, or provide its commit. Run `git status --short --branch` before touching files; preserve unrelated work. The paths below are starting points; inspect the current code first.
2. Implement and verify **one phase**. Reuse the app’s Angular signals, Canvas renderer, and existing Playwright fixtures. Keep photos and landmarks in memory and on-device. Preserve live solo, live group, selected-photo, and PWA behavior except where the phase explicitly changes it. The local Pet Mode prototype has a separate release path.
3. Run `npm test`, `npm run build`, and `CI=1 npm run e2e` on a free port. Run build and browser suites sequentially because the build temporarily stamps source assets. Use mobile Chromium for regressions and WebKit for changed mobile flows. Record any physical device checks separately from emulated ones.
4. At handoff, update the phase status and leave a short record: **branch/commit, behavior shipped, checks and outcomes, pending physical checks, next phase**. Keep each phase independently reviewable and deployable. Push or deploy when requested.

**Mobile release checks:** Test the affected path at 320×568 and 360×640 CSS pixels, plus one larger phone viewport. From the landscape follow-up onward, also check 568×320 and 640×360 and rotate during any affected capture, edit, or save flow. Keep primary touch targets at least 44×44 CSS pixels and clear of safe-area insets on all sides. Verify focus moves to the new screen heading, test with enlarged text, and make sure the user can still complete the task. Check native pickers, browser Back, permissions, and sharing on physical iOS Safari and Android Chrome when those behaviors change.

## Phase 01 — Reversible editing

**Status:** Live at [santify.me](https://santify.me/) in release `e6f315fdf2`.

**Why first:** The original preview offered no way to compare looks. Going home discarded the input; **Retake** after an uploaded portrait opened the camera.

**Scope:** Add a visible **Change look** action to Preview that reuses the existing character picker. Preserve the uploaded source and accessory settings across look changes. Use **Back to edit** on Results for uploaded portraits and groups; it clears the generated result, not the source. Live **Retake** still reopens the same camera mode. Keep a clearly recognisable home exit. Browser history is phase 08; an in-place look picker is phase 07.

**Done when:** Upload one portrait, switch Classic Santa → Rudolph → Classic Santa, return from Results, and download a fresh JPEG. The file is selected once, its accessory changes survive, and the camera is requested zero times. Repeat **Back to edit** with a three-face upload and confirm the preview still detects three faces and exports the full frame. Existing solo/group retake and camera teardown tests pass.

**Start here:** `src/app/screens/camera.screen.ts`, `character.screen.ts`, `results.screen.ts`, `src/styles.css`, `e2e/capture.spec.ts`, `e2e/camera.spec.ts`.

> **Handoff prompt:** In the Santify Me repo, read `docs/MOBILE-UX-ROADMAP.md` and tackle only phase 01. Make Change look and Back to edit preserve the selected photo and accessory settings. Use the existing chooser, retain the live Retake behavior and explicit home exit, and verify the portrait and three-face journeys in the phase’s acceptance criteria. Report branch, test results, and anything left to verify.

**Handoff record:** `mobile-ux`, based on `99c3bf9`. Phase 01 reuses the existing chooser; the Preview header uses its middle slot for **Change look** so the new action does not add a row. Production build passed, as did 40 unit tests and 54 Chromium end-to-end tests. The portrait re-edit and re-export loop also passed in WebKit at 320×568, 360×640, and 390×664. Physical phone smoke checks are pending. Continue with phase 02 from the phase 01 commit once it is accepted.

## Phase 02 — Start and save in the first viewport

**Status:** Live at [santify.me](https://santify.me/) in release `e6f315fdf2`.

**Scope:** Compact the Welcome composition so that both the selfie and photo entry actions are visible on a short phone. Keep group selfie discoverable, and move decorative art below those actions or reduce its footprint. On Results, show the finished image first and place **Download photo** and **Share photo** close to it. Keep **Back to edit** visible and preserve both square and group presentations.

**Done when:** At initial scroll position on 320×568 and 360×640, both primary Welcome source buttons are fully visible. On Results, the finished image and at least the complete download button are visible without scrolling for square and landscape examples. A tall group photo cannot push the primary action out of reach. At enlarged text, the layout may scroll but neither labels nor actions clip or overlap. Verify these conditions with element bounds, not just visibility assertions.

**Start here:** `src/app/screens/welcome.screen.ts`, `results.screen.ts`, `src/styles.css`, `e2e/compact-layout.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 02. Fit both source actions on Welcome and the result plus download action on compact mobile screens. Preserve the illustrated style and phase 01’s editing loop. Prove the viewport criteria with compact screenshots or bounding-box assertions, and check enlarged text and a tall group result.

**Handoff record:** `mobile-ux`, based on `b73c975`. Both source actions and **Group selfie** fit on Welcome; Results puts the photo, **Download photo**, **Share photo**, and **Back to edit** together. Square, landscape, and tall group results fit at 320×568, 360×640, and 390×664 in Chromium and WebKit. In mobile Chromium at 320×568, **Upload a photo** ends at y=393 and the tall group's download button at y=417. At 200% text, action labels fit and the upload, download, and return-to-edit flows work with scrolling. The production build, 40 unit tests, 62 Chromium end-to-end tests, and five targeted WebKit tests passed. Physical iOS Safari and Android Chrome checks are pending. Continue with [phase 03](#phase-03--recover-without-restarting) once phase 02 is accepted.

## Phase 03 — Recover without restarting

**Status:** Included in the phase 04 release, `78fa35a57b`.

**Scope:** Give camera denial and other blocked camera states an inline **Choose a photo instead** action that keeps the chosen look. Reuse photo decoding for **Replace photo** after a missed face. Keep the original until a replacement has decoded; cancellation and invalid files leave it intact. Preserve the distinction between **Continue without decorations** and **Retry tracking**. Show unreadable-file errors beside the chooser, and show **Download instead** if file sharing is unavailable or fails.

**Done when:** Deny the camera and complete a photo export without returning to Welcome or rechoosing the look. On an editor upload, cancel and then select a corrupt replacement: the original stays visible both times and the current error is visible and announced. Pick a valid replacement and confirm the look and accessory settings carry over. Block the tracking model and verify retry and the explicit no-decoration path. Force unsupported and failed sharing and verify that no download starts until the user taps **Download instead**. Cancelling the share sheet leaves the result available without showing an error.

**Start here:** `src/app/screens/welcome.screen.ts`, `camera.screen.ts`, `results.screen.ts`, `src/app/core/photo-file.ts`, `face-tracker.service.ts`, `capture.service.ts`, `e2e/camera.spec.ts`, `e2e/capture.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 03. Reproduce permission denial, invalid replacement, tracking failure, and unsupported image sharing. Add recovery beside each problem, preserve the original source and look, and assert the failure-to-success paths. Check the file-picker fallback on a physical phone if available.

**Handoff record:** `mobile-ux`, based on `175923d`. Camera denial and a failed camera switch can fall back to photo selection in Preview. Invalid replacements leave the original intact. Tracking can be retried or bypassed, and sharing failures offer an explicit download. The production build, 40 unit tests, 74 Chromium end-to-end tests, and 12 targeted WebKit tests passed. At 320×568 with 200% text, both browser engines could use the camera and sharing fallback actions. Native picker, camera permissions, and share sheet checks on physical phones are pending.

## Phase 04 — A still-photo editor that behaves like one

**Status:** Implemented and verified in release `78fa35a57b`.

**Scope:** For selected photos, remove the live camera switch, countdown, and shutter. Use a labelled **Review photo** action that prepares the result immediately. Preserve the original orientation by default, with an explicit **Flip photo** control, and keep existing live camera mirror preferences independent of photo choices. Replace **Photo uploaded** with **Photo selected** or remove the badge if the surrounding screen makes the source obvious. Retain the live shutter and expose a labelled **3s timer** and **Cancel** during a live countdown.

**Done when:** A selected photo with asymmetric text stays unflipped by default in preview and export; flipping it updates both. Review starts with no countdown and no camera request, regardless of saved selfie preferences. A live countdown can be cancelled without generating a result; a subsequent shutter tap still works. Existing solo and group live captures retain their established defaults.

**Start here:** `src/app/screens/camera.screen.ts`, `src/app/core/app-state.service.ts`, `capture.service.ts`, `e2e/camera.spec.ts`, `e2e/capture.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 04. Separate still editing from live capture while reusing the existing renderer. Verify unflipped-by-default photo output with an asymmetric image, immediate Review photo with the selfie timer on, and cancel/retry of the live timer. Keep the existing selfie defaults.

**Handoff record:** `mobile-ux`, based on `9ee29e9`. Selected photos are unflipped by default, keep their flip through **Back to edit**, and go straight to Results through **Review photo**. The live shutter has a labelled **3s timer** and an in-place **Cancel**. The production build, 40 unit tests, 76 Chromium end-to-end tests, and nine targeted mobile WebKit tests passed. Physical phone checks remain pending. Next: [phase 05](#phase-05--explicit-framing-before-export).

## Phase 05 — Explicit framing before export

**Status:** Implemented and verified in release `8409be28e3`.

**Scope:** For selected photos, offer **Full photo** and **Square avatar** before Review. Suggest square for a detected solo portrait and full for a detected group, while keeping the choice available with zero or one detected face. Once the user chooses a format, tracking must not change it. Show the selected framing before export; show a circle mask for the avatar preview. Reuse the framing transform for preview and JPEG. Leave the live format rules as they are.

**Done when:** A wide upload with only one detected face can export full-frame with both source edges intact. Switching it to square yields a 1080×1080 JPEG and a circle preview of that JPEG. Confirm preview and output use the same crop and orientation for an off-centre subject, zero detections, and a detected group. The explicit selection survives **Back to edit**.

**Start here:** `src/app/screens/camera.screen.ts`, `src/app/core/accessory-geometry.ts`, `capture.service.ts`, `scene-renderer.ts`, `e2e/capture.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 05. Let a user choose Full photo or Square avatar for any selected photo. Prove with wide and off-centre fixtures that detection cannot override the choice, the full-frame export preserves the source edges, and square preview/export use the same framing.

**Handoff record:** `mobile-ux`, based on `464afc5`. The still editor offers **Full photo** and **Square avatar**; once chosen, the format survives a tracking retry and **Back to edit**. Both formats use the same drawing path for preview and JPEG. Tests check both edges of a wide single-face export and compare the square preview with its JPEG for an off-centre portrait, a photo with no detections, and a group. Chromium and WebKit also verified the framing controls at the three compact sizes and at 200% text. Next: [phase 06](#phase-06--accurate-progress-from-permission-to-result).

## Phase 06 — Accurate progress from permission to result

**Status:** Implemented and verified in release `1831afbab9`.

**Scope:** Distinguish **Waiting for camera permission**, **Loading face tracking**, **Finding faces**, and **Preparing your photo**. Keep the selected photo or available live feed visible while possible. Report the group face count near the preview, provide concise accessible status updates, and keep the output action disabled only while it cannot succeed.

**Done when:** Delay permission, model loading, and image encoding in controlled browser tests; each displays the matching message and transitions to ready or an actionable error. The loading state never claims faces are being found before the camera is ready. A group preview shows the correct face count, and repeated frames with the same count do not repeat the announcement.

**Start here:** `src/app/screens/camera.screen.ts`, `src/app/core/camera.service.ts`, `face-tracker.service.ts`, `app-state.service.ts`, `e2e/camera.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 06. Make the visible and accessible phase messages reflect permission, tracker loading, detection, and export rather than a single generic spinner. Use delayed browser stubs to verify each state, including failure and recovery. Preserve the recovery actions from phase 03.

**Handoff record:** `mobile-ux`, based on `1e41452`. Preview distinguishes camera permission, startup, tracking setup, detection, and JPEG preparation. Selected photos and available camera feeds remain visible during tracking setup. Tests delay permission, model loading, and JPEG prep, verify recovery, and confirm that a steady group count does not repeat its announcement. The production build, 40 unit tests, 84 Chromium end-to-end tests, and 12 targeted mobile WebKit checks passed. Physical-device checks are pending. Next: the [landscape follow-up](#phase-02-follow-up--work-in-landscape).

## Phase 02 follow-up — Work in landscape

**Status:** Implemented in release `6534ca5179`.

**Baseline:** `e2e/pwa.spec.ts` checks the solo camera layout at 812×375. It does not cover a full journey on a short landscape screen, and the installed app’s manifest currently requests portrait orientation.

**Scope:** Let the browser and installed PWA follow the device orientation. Reflow Welcome, the look chooser, Preview, and Results for short, wide screens. Keep the preview and primary controls together, using the available width and allowing vertical scrolling where needed. Apply safe-area insets on both landscape edges. Keep the current photo, look, edits, or live stream when the phone rotates. Device orientation controls layout; photo framing and export still follow the existing format rules.

**Done when:**

- At 568×320, 640×360, and 812×375 CSS pixels with default text size, all three Welcome entry actions fit in the first viewport. The live preview and shutter fit together, as do the finished photo and **Download photo** on Results. Use element bounds to verify this for square, wide group, and tall group results. At 200% text, all actions and inline recovery controls stay reachable by vertical scrolling, with no clipped labels, overlaps, or horizontal scrolling.
- Start in landscape and complete a solo selfie, a group selfie, and an upload through download in mobile Chromium and WebKit. Rotate from portrait to landscape and back during live preview, while editing an upload, and on Results. Rotation alone does not restart the camera, reset the look or edits, or regenerate the finished image. Overlays stay aligned, and downloads retain the expected framing and dimensions.
- On physical iOS and Android, check both landscape directions in Safari/Chrome and the home-screen app with rotation enabled. Confirm cutouts and system gesture areas do not cover controls and that permissions, file picking, download, and supported sharing work in landscape. Record physical-device results separately from browser emulation.

**Start here:** `public/manifest.webmanifest`, `src/styles.css`, `src/app/screens/`, `e2e/pwa.spec.ts`, `e2e/compact-layout.spec.ts`, `e2e/camera.spec.ts`, `e2e/capture.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only the phase 02 landscape follow-up after phase 06. Remove the PWA portrait lock and adapt the four screens for short landscape viewports, including the still editor, framing controls, and progress and recovery states. Verify solo, group, and upload flows and rotation in both directions without losing the photo, edits, stream, or result. Keep portrait and export behavior intact. Report browser results and any pending physical-device checks.

**Handoff record:** `mobile-ux`, based on `0b48bc5`. The standalone manifest follows device orientation. Short landscape screens keep the main actions alongside the live or finished image. Mobile Chromium and WebKit cover 568×320, 640×360, and 812×375; tests check stream identity, framing, photo flip, export dimensions, and enlarged recovery controls. Physical iOS and Android browser and installed-app checks are pending. Next: [phase 07](#phase-07--compare-looks-in-the-preview).

## Phase 07 — Compare looks in the preview

**Status:** Implemented in release `8085d54a37`.

**Scope:** Replace the trip to the full character screen from **Change look** with an in-preview picker. Reuse the illustrated catalog, names, and groupings. Show the current selection and allow another look to update the preview immediately. Keep the photo or live stream active while choosing. Support dismissal by touch and keyboard and return focus to the trigger.

**Done when:** On a compact screen, users can find a classic look and a Deck Yourself look, apply both to the same photo, and return to the editor without selecting a file again or restarting detection. With a live feed, changing looks starts no second camera stream. The current look is visible and has an accessible selected state.

**Start here:** `src/app/screens/character.screen.ts`, `camera.screen.ts`, `src/app/core/accessory-catalog.ts`, `src/styles.css`, `e2e/deck.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 07. Reuse the illustrated catalog in a compact picker from the current preview, with named looks, clear selection, and predictable focus. Assert that comparing Classic Santa and a Deck look reuses the same uploaded source and that live comparison does not open a second stream.

**Handoff record:** `mobile-ux`, based on `1c98023`. **Change look** opens the illustrated catalog in Preview. The selected look is named on the trigger and marked in the picker; Escape, tapping outside, and Close return focus to the trigger. Tests compare live stream identity and check that switching looks updates the original upload canvas before export. Next: [phase 08](#phase-08--back-follows-the-phones-conventions).

## Phase 08 — Back follows the phone’s conventions

**Status:** Implemented in release `ee1b0a69d5`.

**Scope:** Map browser/device Back to the existing in-app steps. Close the look picker first if open, return from Results to edit, and leave the edit session only when Back reaches the entry screen. Keep sensitive state out of URLs and browser history. Refresh or Forward must not show an unusable Results page when the in-memory photo or result is gone.

**Done when:** Back dismisses the picker, then steps through the applicable screens without immediately leaving the site or losing the photo. Back to the editor does not request camera access for a selected photo. Navigating away during a live countdown prevents late capture, and leaving the camera stops the stream. Test Back, Forward, and reload from a fresh browser context; check the actual back gesture on iOS and Android.

**Start here:** `src/app/app.ts`, `src/app/core/app-state.service.ts`, `src/app/screens/`, `e2e/camera.spec.ts`, `e2e/capture.spec.ts`, `e2e/pwa.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 08. Make device/browser Back match the editor and picker flow. Keep photos and result data in memory, handle Forward and refresh gracefully, and verify normal page exit, live teardown, upload preservation, and the PWA path.

**Handoff record:** `mobile-ux`, based on `7f72d0e`. Browser Back closes the picker, returns from Results to Preview, and reaches Welcome before leaving the site. Forward can revisit the current result while it is in memory; a stale or refreshed session opens Welcome. The URL stays the same and history holds only the screen and navigation position. Tests exercise the offline PWA entry, live countdown teardown, and upload preservation. Physical back gestures are pending. Next: [phase 09](#phase-09--a-faster-path-for-repeat-users).

## Phase 09 — A faster path for repeat users

**Status:** Implemented in release `1bd3b2fcfa`.

**Scope:** Add a compact, labelled shortcut such as **Take a selfie as Classic Santa** for people with a known last-used look. Keep regular **Take a selfie** and **Choose a photo** available. Use a look explicitly chosen or saved through the normal flow, following the existing preference storage; never store media.

**Done when:** A returning user can reach a solo camera preview with their last look in one app tap, excluding the OS permission prompt. A fresh visitor sees no misleading “last look” shortcut. Corrupt or unavailable preference storage falls back to the ordinary path. The shortcut does not displace the primary Welcome actions on a short viewport.

**Start here:** `src/app/screens/welcome.screen.ts`, `src/app/core/app-state.service.ts`, `e2e/welcome.spec.ts`, `e2e/camera.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 09. Give returning users a labelled one-tap selfie path with their last explicit look. Keep the original choices visible, verify first-time and invalid-storage behavior, and recheck the compact Welcome layout from phase 02.

**Handoff record:** `mobile-ux`, based on `041303a`. Welcome shows **Take a selfie as [look]** after a valid look choice. The shortcut goes directly to solo Preview and browser Back returns to Welcome. Fresh, invalid, and blocked storage cases retain the standard options. Both mobile browser engines verified the shortcut and the three standard actions at compact portrait and landscape sizes. Next: [phase 10](#phase-10--help-at-the-point-of-need).

## Phase 10 — Help at the point of need

**Status:** Implemented in release `cc60f376b0`.

**Scope:** Add short guidance next to the action it supports: why the app asks for camera access, group limits and how to frame people, and where to find a download or share an image. Keep the on-device privacy explanation near the input choice. Put technical help for the separate Pet Mode prototype in its existing tester setup instructions. Avoid a compulsory tutorial or a help page users have to leave the flow to read.

**Done when:** Camera, group, and output guidance is reachable from the relevant screens and correctly describes the current behavior. Verify native save/share destinations on physical iOS Safari and Android Chrome before naming them in the UI. Repeat a first-use walkthrough with a fresh participant if available: they can start, find out why a face was missed, and locate the saved file without coaching. Record what was actually tested.

**Start here:** `src/app/screens/welcome.screen.ts`, `camera.screen.ts`, `results.screen.ts`, `README.md`, `e2e/welcome.spec.ts`.

> **Handoff prompt:** Read `docs/MOBILE-UX-ROADMAP.md` and implement only phase 10. Add short, contextual camera, group, and save guidance grounded in the shipped behavior. Verify platform-specific claims on physical devices or use platform-neutral copy. Recheck compact layouts, then record the remaining research or device gaps.

**Handoff record:** `mobile-ux`, based on `9d3e065`. Welcome explains camera permission and the upload alternative. Preview offers face and group framing tips, and Results explains where to look for the JPEG and when sharing is available. Mobile Chromium and WebKit exercised the help from camera denial through download at 200% text, including rotating through the flow. The production PWA smoke test opened the installed start URL online, waited for the shell and art to cache, then reopened it offline in landscape. Platform-specific save locations are left to the browser. A first-use walkthrough with a participant and native iOS and Android checks are pending.
