import { Injectable } from '@angular/core';
import { avatarFraming, bodyPoseFromFace, buildCropTransform } from './accessory-geometry';
import { APP_URL } from './app-config';
import {
  applyGrain,
  drawAvatarPhoto,
  drawFullPhoto,
  drawScene,
  fullPhotoSize,
  placeSceneAccessories,
  type ImageCache,
} from './scene-renderer';
import type { AccessorySpec, BodyPose, DecorationEdits, FacePose } from './tracking.types';

export interface CaptureResult {
  blob: Blob;
  jpegUrl: string;
  avatarUrl: string | null;
}

function sourceSize(source: CanvasImageSource): { width: number; height: number } {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth, height: source.videoHeight };
  }
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  if (source instanceof HTMLCanvasElement) {
    return { width: source.width, height: source.height };
  }
  return { width: 1280, height: 1280 };
}

/** Used when no face was detected: a centred, unadorned square crop. */
function neutralPose(width: number, height: number): FacePose {
  const faceWidth = Math.min(width, height) * 0.4;
  const faceHeight = Math.min(width, height) * 0.5;
  const centre = { x: width / 2, y: height / 2 };
  return {
    centre,
    leftCheek: { x: centre.x - faceWidth / 2, y: centre.y },
    rightCheek: { x: centre.x + faceWidth / 2, y: centre.y },
    foreheadLeft: {
      x: centre.x - faceWidth * 0.36,
      y: centre.y - faceHeight * 0.38,
    },
    foreheadRight: {
      x: centre.x + faceWidth * 0.36,
      y: centre.y - faceHeight * 0.38,
    },
    topOfHead: { x: centre.x, y: centre.y - faceHeight / 2 },
    chin: { x: centre.x, y: centre.y + faceHeight / 2 },
    leftJaw: { x: centre.x - faceWidth * 0.43, y: centre.y + faceHeight * 0.28 },
    rightJaw: { x: centre.x + faceWidth * 0.43, y: centre.y + faceHeight * 0.28 },
    lowerJawLeft: { x: centre.x - faceWidth * 0.24, y: centre.y + faceHeight * 0.44 },
    lowerJawRight: { x: centre.x + faceWidth * 0.24, y: centre.y + faceHeight * 0.44 },
    noseTip: centre,
    noseBase: centre,
    betweenEyes: { x: centre.x, y: centre.y - faceHeight * 0.1 },
    leftMouth: { x: centre.x - faceWidth * 0.2, y: centre.y + faceHeight * 0.12 },
    rightMouth: { x: centre.x + faceWidth * 0.2, y: centre.y + faceHeight * 0.12 },
    upperLip: { x: centre.x, y: centre.y + faceHeight * 0.12 },
    lowerLip: { x: centre.x, y: centre.y + faceHeight * 0.15 },
    lowerLipEdge: { x: centre.x, y: centre.y + faceHeight * 0.15 },
    mouthOpening: [],
    mouthCentre: { x: centre.x, y: centre.y + faceHeight * 0.12 },
    earCentre: centre,
    faceWidth,
    faceHeight,
    foreheadWidth: faceWidth * 0.72,
    jawWidth: faceWidth * 0.86,
    mouthWidth: faceWidth * 0.4,
    mouthToChin: faceHeight * 0.35,
    roll: 0,
    yaw: 0,
    pitch: 0,
  };
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('Image encoding failed'))),
      'image/jpeg',
      0.92,
    );
  });
}

@Injectable({ providedIn: 'root' })
export class CaptureService {
  async capture(
    source: CanvasImageSource,
    pose: FacePose | null,
    specs: readonly AccessorySpec[],
    images: ImageCache,
    mirror: boolean,
    bodyPose: BodyPose | null = null,
    size = 1080,
    animationTimeMs = 0,
    edits?: DecorationEdits,
  ): Promise<CaptureResult> {
    const { width, height } = sourceSize(source);
    const effectivePose = pose ?? neutralPose(width, height);
    const outfitBody = specs.some((spec) => spec.scaleBasis === 'shoulderWidth')
      ? (bodyPose ?? bodyPoseFromFace(effectivePose))
      : null;
    const placed = placeSceneAccessories(effectivePose, specs, images, 1, bodyPose, animationTimeMs);
    const transform = avatarFraming(placed, size) ??
      buildCropTransform(width, height, size, effectivePose, outfitBody);

    return this.captureSquare(size, (ctx) => {
      drawScene(ctx, source, placed, images, transform, { width: size, height: size, mirror, matte: true }, animationTimeMs, edits);
      applyGrain(ctx, size, size, 0.2);
    });
  }

  captureAvatarPhoto(
    source: HTMLImageElement,
    poses: readonly FacePose[],
    specs: readonly AccessorySpec[],
    images: ImageCache,
    mirror: boolean,
    animationTimeMs: number,
    bodyPose: BodyPose | null,
    edits?: DecorationEdits,
  ): Promise<CaptureResult> {
    const size = 1080;
    return this.captureSquare(size, (ctx) => {
      drawAvatarPhoto(ctx, source, poses, specs, images, { width: size, height: size, mirror }, animationTimeMs, bodyPose, edits);
    });
  }

  async captureFullPhoto(
    source: HTMLImageElement | HTMLCanvasElement,
    poses: readonly FacePose[],
    specs: readonly AccessorySpec[],
    images: ImageCache,
    mirror: boolean,
    animationTimeMs = 0,
    bodyPose: BodyPose | null = null,
    edits?: DecorationEdits,
  ): Promise<CaptureResult> {
    const { width, height } = fullPhotoSize(source, 2160);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    drawFullPhoto(ctx, source, poses, specs, images, { width, height, mirror }, animationTimeMs, bodyPose, edits);
    // Round-off at the canvas edge, or transparency in the source, uses the app's matte.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#FFF5E4';
    ctx.fillRect(0, 0, width, height);
    const blob = await toBlob(canvas);
    return { blob, jpegUrl: URL.createObjectURL(blob), avatarUrl: null };
  }

  private async captureSquare(size: number, draw: (ctx: CanvasRenderingContext2D) => void): Promise<CaptureResult> {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas unavailable');
    draw(ctx);
    const blob = await toBlob(canvas);
    const jpegUrl = URL.createObjectURL(blob);
    // The results screen clips the actual JPEG to a circle in CSS.
    return { blob, jpegUrl, avatarUrl: jpegUrl };
  }

  download(blob: Blob, filename = 'santa-ify-me.jpg'): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async share(
    blob: Blob,
    filename = 'santa-ify-me.jpg',
  ): Promise<'shared' | 'unavailable' | 'failed' | 'cancelled'> {
    if (typeof File !== 'function' || !navigator.canShare) return 'unavailable';
    return this.shareData({ files: [new File([blob], filename, { type: 'image/jpeg' })] });
  }

  shareWebsite() {
    return this.shareData({ url: APP_URL });
  }

  private async shareData(shareData: ShareData): Promise<'shared' | 'unavailable' | 'failed' | 'cancelled'> {
    try {
      if (!navigator.share || navigator.canShare?.(shareData) === false) return 'unavailable';
      await navigator.share(shareData);
      return 'shared';
    } catch (error) {
      return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
}
