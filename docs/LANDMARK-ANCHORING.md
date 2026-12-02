# Facial landmark anchoring system

## 1. Purpose

A single, reusable contract for placing illustrated accessories on a face. Geometry only:
we read landmark coordinates and never use them for identity, recognition or storage.

MediaPipe Face Landmarker supplies 478 normalised landmarks per face. For MVP we request
`numFaces: 1` and ignore everything except geometry.

## 2. Face frame (derived from landmarks)

All positions are expressed in **source video pixel space**, so they are independent of
canvas size, device pixel ratio and mirroring.

```text
p(i)             = { x: landmark[i].x * sourceWidth, y: landmark[i].y * sourceHeight }
leftCheek        = p(234)
rightCheek       = p(454)
topOfHead        = p(10)
chin             = p(152)
noseTip          = p(1)
betweenEyes      = p(168)

faceWidth        = distance(leftCheek, rightCheek)
faceHeight       = distance(topOfHead, chin)
faceCentre       = midpoint(leftCheek, rightCheek)
roll             = atan2(rightCheek.y - leftCheek.y, rightCheek.x - leftCheek.x)
```

`faceWidth` is the unit of accessory scale and offset. Using a single unit makes hats,
antlers and ears scale together and keeps behaviour stable across camera distances.

## 3. Accessory specification

`accessory-catalog.ts` defines data, never drawing code:

```ts
interface AccessorySpec {
  id: string;
  asset: string;                  // URL of the SVG
  anchor: Anchor;                 // landmark id or derived frame point
  anchorRatio: { x: number; y: number }; // point inside the SVG that sits on the anchor
  scale: number;                  // multiples of faceWidth
  offset: { x: number; y: number };// multiples of faceWidth, in face-local axes
  rotation: 'face' | 'none' | number; // face = follow roll, none = upright, number = fixed deg
  order: number;                  // painting order (low first)
  visibleWhen: (toggles) => boolean;
}
```

`Anchor` is one of `topOfHead`, `betweenEyes`, `noseTip`, `faceCentre`, `leftCheek`,
`rightCheek`, `chin`. Anchors are resolved from the *smoothed* face frame.

Local axes are rotated by `roll`: +x follows the cheek line, +y points down the face.
This is what makes a hat track a tilted head instead of floating horizontally.

### MVP placements

| Accessory | Anchor | Scale (× faceWidth) | Offset (x,y) | Rotation | Order |
|---|---|---|---|---|---|
| santa hat (Classic) | topOfHead | 1.55 | 0, -0.06 | face | 10 |
| santa hat (Subtle) | topOfHead | 1.28 | 0, -0.04 | face | 10 |
| beard | chin | 1.22 | 0, 0.10 | face | 20 |
| moustache | noseTip | 0.62 | 0, 0.11 | face | 21 |
| cheeks | betweenEyes | 0.95 | 0, 0.26 | face | 22 |
| antlers | topOfHead | 1.42 | 0, -0.10 | face | 10 |
| ears | betweenEyes | 1.30 | 0, -0.02 | face | 11 |
| nose | noseTip | 0.30 | 0, 0 | none | 30 |
| elf hat | topOfHead | 1.48 | 0, -0.08 | face | 10 |
| elf ears | betweenEyes | 1.34 | 0, 0 | face | 11 |

Fine offsets are tuned so the hat **brim** (the anchor point of the SVG, not its box) lands
just above the eyebrows. `anchorRatio` is the fractional position of that brim inside the
SVG viewBox (e.g. `0.5, 0.72` for the Santa hat). This avoids the classic "floating hat"
failure and is covered by a unit test.

## 4. Smoothing

`smoothing.ts` applies a velocity-aware adaptive exponential filter to `faceCentre`,
`faceWidth`, `faceHeight` and `roll` separately:

```text
alpha = 1 - exp(-dt / tau)          tau ≈ 55ms for centre, 90ms for scale, 70ms for roll
smoothed += (target - smoothed) * alpha
```

Fast movement increases alpha (less lag), slow drift decreases it (less jitter). Angular
roll is interpolated on the shortest arc so −179° → +179° never spins the hat.

## 5. Tracking loss and recovery

| Condition | Behaviour |
|---|---|
| ≤ 300 ms without a face | Hold last pose, no flicker |
| 300–1200 ms | Hold and gently fade accessory opacity to 0.35, show "Finding your face…" |
| > 1200 ms | Hide accessories, show a friendly status message, keep camera running |
| Face returns | Snap to new pose if displacement > 0.4 × faceWidth, else smooth back in |

Confidence filtering: discard poses below the model's detection threshold and ignore
implausible frames (faceWidth outside 8%–90% of frame width).

## 6. Rendering pipeline

1. `detectForVideo()` (or `detect()` for uploads) returns landmarks at an adaptive cadence.
2. Pure functions produce `FacePose` → `PlacedAccessory[]`.
3. `drawScene(ctx, source, placed, viewport, mirror)` applies the source→destination
   transform, then draws video and accessories in `order`.
4. Preview uses a square cover viewport; export uses a face-centred crop with ~0.9×
   faceHeight of headroom, clamped to the source bounds.

Mirroring is applied once, as a canvas transform to the whole scene, so accessories and
video can never disagree.

## 7. Unit-test contract

These pure functions are tested directly:

- `deriveFacePose()` with synthetic landmarks (front-facing, tilted, near, far).
- `placeAccessory()` offsets follow roll and scale with faceWidth.
- `shortestAngleDelta()` across the −180° boundary.
- `buildCoverTransform()` and `buildCropTransform()` map source points exactly.
- `applyMirror()` reverses x consistently for video and accessories.
