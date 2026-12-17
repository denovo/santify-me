import {
  avatarFraming,
  bodyPoseFromFace,
  buildCoverTransform,
  buildCropTransform,
  placeAccessory,
  rotateOffset,
} from './accessory-geometry';
import type {
  AccessorySpec,
  AccessoryAnimation,
  BodyPose,
  DecorationEdit,
  DecorationEdits,
  FacePose,
  PlacedAccessory,
  Point,
  SceneTransform,
  Viewport,
} from './tracking.types';

export type ImageCache = Map<string, HTMLImageElement>;

interface LitAccessory extends PlacedAccessory {
  holly?: HTMLImageElement;
  lighting: SceneLighting;
  rasterize: boolean;
  editKey: string;
  faceWidth: number;
  faceRoll: number;
  trackId: number;
}

export interface PreviewScene {
  items: readonly LitAccessory[];
  animationTimeMs: number;
  transform: SceneTransform;
  viewport: Viewport;
  photoBounds?: { width: number; height: number };
}

const grainCache = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();
const outfitBitmaps = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function outfitBitmap(image: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
  const cached = outfitBitmaps.get(image);
  if (cached) return cached;
  // Render the SVG cloth and shadow filters once, at a fixed size. Live scaling
  // then resizes pixels instead of asking Safari to rerender the filters.
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return image;
  ctx.drawImage(image, 0, 0);
  outfitBitmaps.set(image, canvas);
  return canvas;
}

/** A cached, tileable screen-print grain. Cheap enough for every preview frame. */
export function applyGrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strength = 0.2,
): void {
  let pattern = grainCache.get(ctx);
  if (pattern === undefined) {
    const tile = document.createElement('canvas');
    tile.width = 96;
    tile.height = 96;
    const tileCtx = tile.getContext('2d');
    if (!tileCtx) return;
    const data = tileCtx.createImageData(96, 96);
    for (let i = 0; i < data.data.length; i += 4) {
      const value = 90 + Math.floor(Math.random() * 166);
      data.data[i] = value;
      data.data[i + 1] = value;
      data.data[i + 2] = value;
      data.data[i + 3] = 70;
    }
    tileCtx.putImageData(data, 0, 0);
    pattern = ctx.createPattern(tile, 'repeat');
    grainCache.set(ctx, pattern);
  }
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/** Preload SVG accessories so no request happens during capture. */
export function loadImages(assets: readonly string[]): Promise<ImageCache> {
  const cache: ImageCache = new Map();
  return Promise.all(
    [...new Set(assets)].map(
      (asset) =>
        new Promise<void>((resolve) => {
          const image = new Image();
          image.decoding = 'async';
          image.onload = () => {
            cache.set(asset, image);
            resolve();
          };
          image.onerror = () => resolve(); // missing art never blocks the camera
          image.src = asset;
        }),
    ),
  ).then(() => cache);
}

export function placeSceneAccessories(
  pose: FacePose,
  specs: readonly AccessorySpec[],
  images: ImageCache,
  opacity = 1,
  bodyPose?: BodyPose | null,
  animationTimeMs = 0,
): LitAccessory[] {
  const placed: LitAccessory[] = [];
  for (const spec of specs) {
    const image = images.get(spec.asset);
    if (!image?.naturalWidth) continue;
    placed.push({
      ...placeAccessory(pose, spec, image.naturalWidth, image.naturalHeight, opacity, bodyPose, animationTimeMs),
      lighting: pose,
      holly: spec.animation?.hollyAsset ? images.get(spec.animation.hollyAsset) : undefined,
      rasterize: spec.requiresToggle === 'outfit',
      editKey: `${pose.trackId ?? 0}:${spec.id}`,
      trackId: pose.trackId ?? 0,
      faceWidth: pose.faceWidth,
      faceRoll: pose.roll,
    });
  }
  return placed;
}

interface SceneLighting {
  yaw: number;
  pitch: number;
}

let sheenCanvas: HTMLCanvasElement | null = null;

/**
 * Build a lit copy of the artwork in a scratch canvas. The final destination-in
 * pass clips the gradient to the artwork's own alpha, so transparent corners
 * never tint the photograph underneath.
 */
function sheenedImage(
  image: HTMLImageElement,
  lighting: SceneLighting,
): HTMLImageElement | HTMLCanvasElement {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (!sheenCanvas) sheenCanvas = document.createElement('canvas');
  if (sheenCanvas.width !== width || sheenCanvas.height !== height) {
    sheenCanvas.width = width;
    sheenCanvas.height = height;
  }
  const ctx = sheenCanvas.getContext('2d');
  if (!ctx) return image;

  const offset = Math.max(-0.4, Math.min(0.4, lighting.yaw * 0.38));
  const lift = Math.max(-0.3, Math.min(0.3, lighting.pitch * 0.28));
  const center = width * (0.5 + offset * 0.5);
  const gradient = ctx.createLinearGradient(
    center - width * 0.45,
    height * (0.5 - lift),
    center + width * 0.45,
    height * (0.5 + lift),
  );
  gradient.addColorStop(0, 'rgba(38, 16, 8, 0.24)');
  gradient.addColorStop(0.38, 'rgba(255, 245, 228, 0)');
  gradient.addColorStop(0.58, 'rgba(255, 255, 255, 0.42)');
  gradient.addColorStop(1, 'rgba(38, 16, 8, 0.2)');

  ctx.globalCompositeOperation = 'source-over';
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'soft-light';
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  return sheenCanvas;
}

function drawMeshAccessory(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  item: PlacedAccessory,
  lighting: SceneLighting,
): void {
  const mesh = item.mesh;
  if (!mesh) return;
  const texture = item.sheen ? sheenedImage(image, lighting) : image;
  for (const triangle of mesh.triangles) {
    const [v0, v1, v2] = triangle.map((index) => mesh.vertices[index]);
    const [s0, s1, s2] = [v0.source, v1.source, v2.source];
    const [d0, d1, d2] = [v0.destination, v1.destination, v2.destination];
    const denominator =
      s0.x * (s1.y - s2.y) +
      s1.x * (s2.y - s0.y) +
      s2.x * (s0.y - s1.y);
    if (Math.abs(denominator) < 0.0001) continue;

    const solve = (q0: number, q1: number, q2: number): [number, number, number] => [
      (q0 * (s1.y - s2.y) + q1 * (s2.y - s0.y) + q2 * (s0.y - s1.y)) /
        denominator,
      (q0 * (s2.x - s1.x) + q1 * (s0.x - s2.x) + q2 * (s1.x - s0.x)) /
        denominator,
      (q0 * (s1.x * s2.y - s2.x * s1.y) +
        q1 * (s2.x * s0.y - s0.x * s2.y) +
        q2 * (s0.x * s1.y - s1.x * s0.y)) /
        denominator,
    ];
    const [a, c, e] = solve(d0.x, d1.x, d2.x);
    const [b, d, f] = solve(d0.y, d1.y, d2.y);

    // A tiny clip overlap avoids hairline seams between independently filtered triangles.
    const centre = {
      x: (d0.x + d1.x + d2.x) / 3,
      y: (d0.y + d1.y + d2.y) / 3,
    };
    const expanded = [d0, d1, d2].map((point) => {
      const dx = point.x - centre.x;
      const dy = point.y - centre.y;
      const length = Math.hypot(dx, dy) || 1;
      return { x: point.x + (dx / length) * 0.7, y: point.y + (dy / length) * 0.7 };
    });

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(expanded[0].x, expanded[0].y);
    ctx.lineTo(expanded[1].x, expanded[1].y);
    ctx.lineTo(expanded[2].x, expanded[2].y);
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, d, e, f);
    ctx.drawImage(texture, 0, 0);
    ctx.restore();
  }
}

const snowParticles = Array.from({ length: 22 }, (_, index) => {
  const side = index % 2 === 0 ? -1 : 1;
  return {
    x: 180 + side * (73 + (index * 31) % 55),
    start: (index * 71) % 272,
    radius: 1.3 + (index % 4) * 0.5,
    speed: 16 + (index % 5) * 3,
  };
});

function drawGlobeSnow(ctx: CanvasRenderingContext2D, width: number, height: number, timeMs: number): void {
  // Match the glass in deck-accessory-globe.svg, leaving the pedestal untouched.
  ctx.scale(width / 360, height / 360);
  ctx.beginPath();
  ctx.arc(180, 146, 131, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#FFF5E4';
  ctx.strokeStyle = 'rgba(46, 76, 72, .55)';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  const seconds = timeMs / 1000;
  for (const particle of snowParticles) {
    const x = particle.x + Math.sin(seconds + particle.start) * 5;
    const y = 10 + (particle.start + seconds * particle.speed) % 272;
    ctx.moveTo(x + particle.radius, y);
    ctx.arc(x, y, particle.radius, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
}

// Centres of the bulbs in deck-accessory-tree-lights.svg's 360-unit viewBox.
const bulbs = [
  [63, 127], [53, 187], [61, 254], [110, 314], [176, 327],
  [247, 315], [301, 256], [308, 188], [296, 126],
];
const lightColours = ['#ffcb36', '#ff384b', '#45f5eb'];

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, colour: string): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, '#fffde5');
  gradient.addColorStop(0.22, colour);
  gradient.addColorStop(1, colour + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawGlow(ctx: CanvasRenderingContext2D, item: LitAccessory, timeMs: number): void {
  ctx.save();
  const opacity = ctx.globalAlpha;
  if (item.animation?.glow === 'nose') {
    ctx.globalAlpha = opacity * (0.38 + 0.28 * Math.sin(timeMs / 320));
    glow(ctx, item.width / 2, item.height / 2, item.width * 0.82, '#ff392c');
  } else {
    ctx.scale(item.width / 360, item.height / 360);
    bulbs.forEach(([x, y], index) => {
      // A slow chase, keeping a little light in every bulb between peaks.
      const pulse = (1 + Math.cos(timeMs / 295 - index * 2.1)) / 2;
      ctx.globalAlpha = opacity * (0.26 + 0.74 * pulse);
      glow(ctx, x, y, 17 + 12 * pulse, lightColours[index % 3]);
      ctx.fillStyle = '#fffde6';
      ctx.beginPath();
      ctx.arc(x, y, 3 + 2 * pulse, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  ctx.restore();
}

function drawGlint(
  ctx: CanvasRenderingContext2D,
  glint: NonNullable<AccessoryAnimation['glint']>,
  width: number,
  height: number,
  timeMs: number,
): void {
  const progress = ((timeMs + glint.offsetMs) % 4600) / 950;
  if (progress >= 1) return;
  const pulse = Math.sin(progress * Math.PI) ** 2;
  const x = glint.x * width;
  const y = glint.y * height;
  const radius = glint.radius * Math.min(width, height) * (0.65 + 0.35 * pulse);
  ctx.globalAlpha *= pulse * 0.62;
  ctx.fillStyle = '#FFF5E4';
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.quadraticCurveTo(x + radius * 0.12, y - radius * 0.12, x + radius * 0.72, y);
  ctx.quadraticCurveTo(x + radius * 0.12, y + radius * 0.12, x, y + radius);
  ctx.quadraticCurveTo(x - radius * 0.12, y + radius * 0.12, x - radius * 0.72, y);
  ctx.quadraticCurveTo(x - radius * 0.12, y - radius * 0.12, x, y - radius);
  ctx.fill();
}

function editedPlacement(item: LitAccessory, edit: DecorationEdit): LitAccessory {
  const { scale, offset } = edit;
  const shift = rotateOffset({ x: offset.x * item.faceWidth, y: offset.y * item.faceWidth }, item.faceRoll);
  const anchor = { x: item.x + item.pivotX, y: item.y + item.pivotY };
  return {
    ...item,
    x: anchor.x + shift.x - item.pivotX * scale,
    y: anchor.y + shift.y - item.pivotY * scale,
    width: item.width * scale,
    height: item.height * scale,
    pivotX: item.pivotX * scale,
    pivotY: item.pivotY * scale,
    mesh: item.mesh && {
      ...item.mesh,
      vertices: item.mesh.vertices.map(({ source, destination }) => ({
        source,
        destination: {
          x: anchor.x + shift.x + (destination.x - anchor.x) * scale,
          y: anchor.y + shift.y + (destination.y - anchor.y) * scale,
        },
      })),
    },
  };
}

function drawAccessory(
  ctx: CanvasRenderingContext2D,
  item: LitAccessory,
  image: HTMLImageElement,
  clip: { x: number; y: number; width: number; height: number },
  animationTimeMs: number,
  hitTest = false,
): void {
  ctx.save();
  ctx.globalAlpha = item.opacity;
  if (item.mouthCutout?.length) {
    const [first, ...rest] = item.mouthCutout;
    ctx.beginPath();
    ctx.rect(clip.x, clip.y, clip.width, clip.height);
    ctx.moveTo(first.x, first.y);
    for (const point of rest) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    ctx.clip('evenodd');
  }
  if (item.mesh) {
    drawMeshAccessory(ctx, image, item, item.lighting);
  } else {
    ctx.translate(item.x + item.pivotX, item.y + item.pivotY);
    ctx.rotate(item.rotation);
    ctx.drawImage(
      item.rasterize ? outfitBitmap(image) : image,
      -item.pivotX, -item.pivotY, item.width, item.height,
    );
    if (item.animation) {
      ctx.translate(-item.pivotX, -item.pivotY);
      if (item.holly) {
        // Pivot at the berries, keeping the sprig attached to the icing.
        const phase = (animationTimeMs % 3400) / 1400;
        ctx.save();
        ctx.scale(item.width / 360, item.height / 360);
        ctx.translate(180, 51);
        if (phase < 1) ctx.rotate(0.23 * Math.sin(phase * Math.PI * 4) * Math.sin(phase * Math.PI));
        ctx.drawImage(item.holly, -72, -50, 144, 72);
        ctx.restore();
      }
    }
    if (item.animation && !hitTest) {
      if (item.animation.glow) drawGlow(ctx, item, animationTimeMs);
      if (item.animation.snow) {
        ctx.save();
        drawGlobeSnow(ctx, item.width, item.height, animationTimeMs);
        ctx.restore();
      }
      if (item.animation.glint) {
        drawGlint(ctx, item.animation.glint, item.width, item.height, animationTimeMs);
      }
    }
  }
  ctx.restore();
}

let hitContext: CanvasRenderingContext2D | null = null;

/** Prefer an exact hit, then the nearest painted edge within four display pixels. */
export function hitDecoration(
  scene: PreviewScene,
  point: Point,
  images: ImageCache,
  displayScale: number,
): LitAccessory | undefined {
  const { items, viewport, transform } = scene;
  const { scale, offsetX, offsetY } = transform;
  const x = ((viewport.mirror ? viewport.width - point.x : point.x) - offsetX) / scale;
  const y = (point.y - offsetY) / scale;
  if (scene.photoBounds && (x < 0 || y < 0 || x >= scene.photoBounds.width || y >= scene.photoBounds.height)) {
    return undefined;
  }
  if (!hitContext) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 9;
    hitContext = canvas.getContext('2d', { willReadFrequently: true });
  }
  const ctx = hitContext;
  if (!ctx) return undefined;
  const pixelsPerUnit = scale * displayScale;
  const padding = 4.5 / pixelsPerUnit;
  let nearest: LitAccessory | undefined;
  let bestDistance = 17;
  for (let index = items.length - 1; index >= 0; index--) {
    const item = items[index];
    const image = images.get(item.asset);
    if (!image || item.opacity <= 0) continue;
    const local = rotateOffset({ x: x - item.x - item.pivotX, y: y - item.y - item.pivotY }, -item.rotation);
    if (local.x < -item.pivotX - padding || local.x > item.width - item.pivotX + padding ||
        local.y < -item.pivotY - padding || local.y > item.height - item.pivotY + padding) continue;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 9, 9);
    ctx.translate(4.5, 4.5);
    ctx.scale(pixelsPerUnit, pixelsPerUnit);
    ctx.translate(-x, -y);
    const clip = { x: x - padding, y: y - padding, width: padding * 2, height: padding * 2 };
    drawAccessory(ctx, { ...item, sheen: false }, image, clip, scene.animationTimeMs, true);
    const pixels = ctx.getImageData(0, 0, 9, 9).data;
    for (let i = 0; i < 81; i++) {
      if (pixels[i * 4 + 3] <= 32) continue;
      const distance = (i % 9 - 4) ** 2 + (Math.floor(i / 9) - 4) ** 2;
      if (distance === 0) return item;
      if (distance < bestDistance) {
        bestDistance = distance;
        nearest = item;
      }
    }
  }
  return nearest;
}

/**
 * The single draw path used by both the live preview and the final export.
 * Mirroring is applied to the whole scene, so video and accessories agree.
 */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  placed: readonly LitAccessory[],
  images: ImageCache,
  transform: SceneTransform,
  viewport: Viewport,
  animationTimeMs = 0,
  edits?: DecorationEdits,
): PreviewScene {
  const { width, height, mirror, matte } = viewport;
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  if (matte) {
    ctx.fillStyle = '#FFF5E4';
    ctx.fillRect(0, 0, width, height);
  }
  if (mirror) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.translate(transform.offsetX, transform.offsetY);
  ctx.scale(transform.scale, transform.scale);
  ctx.drawImage(source, 0, 0);

  // Keep automatic framing based on the fitted decorations; dragging should
  // move the decoration across the preview without dragging the crop with it.
  const items = edits?.size ? placed.map((item) => {
    const edit = edits.get(item.editKey);
    return edit ? editedPlacement(item, edit) : item;
  }) : placed;
  const clip = {
    x: -transform.offsetX / transform.scale,
    y: -transform.offsetY / transform.scale,
    width: width / transform.scale,
    height: height / transform.scale,
  };
  for (const item of items) {
    const image = images.get(item.asset);
    if (image) drawAccessory(ctx, item, image, clip, animationTimeMs);
  }
  ctx.restore();
  return { items, transform, viewport, animationTimeMs };
}

type PhotoSource = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement;

function photoSourceSize(source: PhotoSource) {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  return { width: source.width, height: source.height };
}

/** Keep the source's proportions and avoid upscaling smaller photos. */
export function fullPhotoSize(source: PhotoSource, maxEdge: number) {
  const { width, height } = photoSourceSize(source);
  const scale = Math.min(1, maxEdge / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function placePhotoAccessories(
  poses: readonly FacePose[],
  specs: readonly AccessorySpec[],
  images: ImageCache,
  animationTimeMs: number,
  bodyPose: BodyPose | null,
): LitAccessory[] {
  if (poses.length === 1) {
    return placeSceneAccessories(poses[0], specs, images, 1, bodyPose, animationTimeMs);
  }
  // Newly added manual looks must be on top so they can be dragged away.
  // Keep automatic looks in approximate depth order.
  return [...poses]
    .sort((a, b) => {
      const manualA = Math.min(0, a.trackId ?? 0);
      const manualB = Math.min(0, b.trackId ?? 0);
      return manualB - manualA || a.faceWidth - b.faceWidth;
    })
    .flatMap((pose) => placeSceneAccessories(pose, specs, images, 1, null, animationTimeMs));
}

export function drawAvatarPhoto(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement,
  poses: readonly FacePose[],
  specs: readonly AccessorySpec[],
  images: ImageCache,
  viewport: Viewport,
  animationTimeMs: number,
  bodyPose: BodyPose | null,
  edits?: DecorationEdits,
): PreviewScene {
  const { width, height } = viewport;
  const { naturalWidth, naturalHeight } = source;
  const placed = placePhotoAccessories(poses, specs, images, animationTimeMs, bodyPose);
  // Use the usual portrait framing for one face, and a centred crop for
  // groups and photos without detections.
  // A manually dragged look must not pull the crop along with it.
  const pose = poses.length === 1 && (poses[0].trackId ?? 0) >= 0 ? poses[0] : null;
  const outfitBody = pose && specs.some((spec) => spec.scaleBasis === 'shoulderWidth')
    ? (bodyPose ?? bodyPoseFromFace(pose)) : null;
  const transform = pose
    ? (avatarFraming(placed, width) ?? buildCropTransform(naturalWidth, naturalHeight, width, pose, outfitBody))
    : buildCoverTransform(naturalWidth, naturalHeight, width, height);
  const scene = drawScene(ctx, source, placed, images, transform, { ...viewport, matte: true }, animationTimeMs, edits);
  applyGrain(ctx, width, height);
  return scene;
}

export function drawFullPhoto(
  ctx: CanvasRenderingContext2D,
  source: PhotoSource,
  poses: readonly FacePose[],
  specs: readonly AccessorySpec[],
  images: ImageCache,
  viewport: Viewport,
  animationTimeMs = 0,
  bodyPose: BodyPose | null = null,
  edits?: DecorationEdits,
): PreviewScene {
  const { width, height } = viewport;
  const sourceSize = photoSourceSize(source);
  const scale = Math.min(width / sourceSize.width, height / sourceSize.height);
  const offsetX = (width - sourceSize.width * scale) / 2;
  const offsetY = (height - sourceSize.height * scale) / 2;
  const placed = placePhotoAccessories(poses, specs, images, animationTimeMs, bodyPose);
  // Keep artwork inside the original frame even when the preview is letterboxed.
  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.rect(offsetX, offsetY, sourceSize.width * scale, sourceSize.height * scale);
  ctx.clip();
  const scene = drawScene(ctx, source, placed, images, { scale, offsetX, offsetY }, viewport, animationTimeMs, edits);
  applyGrain(ctx, width, height);
  ctx.restore();
  return { ...scene, photoBounds: sourceSize };
}
