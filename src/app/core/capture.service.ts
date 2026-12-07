import { Injectable } from '@angular/core';
import { bodyPoseFromFace, buildCropTransform } from './accessory-geometry';
import { APP_URL } from './app-config';
import {
  applyGrain,
  drawGroupPhoto,
  drawScene,
  groupPhotoSize,
  placeSceneAccessories,
  type ImageCache,
} from './scene-renderer';
import type { AccessorySpec, BodyPose, FacePose } from './tracking.types';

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
    leftEarBase: { x: centre.x - faceWidth * 0.48, y: centre.y + faceHeight * 0.1 },
    rightEarBase: { x: centre.x + faceWidth * 0.48, y: centre.y + faceHeight * 0.1 },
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
  ): Promise<CaptureResult> {
    const { width, height } = sourceSize(source);
    const effectivePose = pose ?? neutralPose(width, height);
    const outfitBody = specs.some((spec) => spec.scaleBasis === 'shoulderWidth')
      ? (bodyPose ?? bodyPoseFromFace(effectivePose))
      : null;
    const transform = buildCropTransform(width, height, size, effectivePose, outfitBody);

    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.fillStyle = '#FFF5E4';
    ctx.fillRect(0, 0, size, size);
    const placed = placeSceneAccessories(effectivePose, specs, images, 1, bodyPose);
    drawScene(ctx, source, placed, images, transform, { width: size, height: size, mirror });
    applyGrain(ctx, size, size, 0.2);
    const blob = await toBlob(canvas);
    const jpegUrl = URL.createObjectURL(blob);

    // Circular workplace avatar preview, same framing as the exported file.
    const avatarSize = 360;
    const avatar = document.createElement('canvas');
    avatar.width = avatarSize;
    avatar.height = avatarSize;
    const avatarCtx = avatar.getContext('2d');
    if (avatarCtx) {
      avatarCtx.save();
      avatarCtx.beginPath();
      avatarCtx.arc(avatarSize / 2, avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
      avatarCtx.clip();
      avatarCtx.fillStyle = '#FFF5E4';
      avatarCtx.fillRect(0, 0, avatarSize, avatarSize);
      const avatarTransform = buildCropTransform(
        width,
        height,
        avatarSize,
        effectivePose,
        outfitBody,
      );
      drawScene(avatarCtx, source, placed, images, avatarTransform, {
        width: avatarSize,
        height: avatarSize,
        mirror,
      });
      applyGrain(avatarCtx, avatarSize, avatarSize, 0.18);
      avatarCtx.restore();
    }

    return { blob, jpegUrl, avatarUrl: avatar.toDataURL('image/png') };
  }

  async captureGroup(
    source: HTMLImageElement | HTMLCanvasElement,
    poses: readonly FacePose[],
    specs: readonly AccessorySpec[],
    images: ImageCache,
    mirror: boolean,
  ): Promise<CaptureResult> {
    const { width, height } = groupPhotoSize(source, 2160);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    drawGroupPhoto(ctx, source, poses, specs, images, { width, height, mirror });
    // Round-off at the canvas edge, or transparency in the source, uses the app's matte.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#FFF5E4';
    ctx.fillRect(0, 0, width, height);
    const blob = await toBlob(canvas);
    return { blob, jpegUrl: URL.createObjectURL(blob), avatarUrl: null };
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
    text: string,
    filename = 'santa-ify-me.jpg',
  ): Promise<'shared' | 'download' | 'cancelled'> {
    const file = new File([blob], filename, { type: 'image/jpeg' });
    const fullText = text.includes(APP_URL) ? text : `${text}\n\nMake your own: ${APP_URL}`;
    const shareData: ShareData = {
      files: [file],
      title: 'Santify Me!',
      text: fullText,
      url: APP_URL,
    };
    if (navigator.canShare?.(shareData) && navigator.share) {
      try {
        await navigator.share(shareData);
        return 'shared';
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      }
    }
    this.download(blob, filename);
    return 'download';
  }
}
