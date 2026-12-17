import { Injectable, type WritableSignal } from '@angular/core';
import type {
  FaceLandmarker as MediaPipeFaceLandmarker,
  FaceLandmarkerResult,
  PoseLandmarker as MediaPipePoseLandmarker,
} from '@mediapipe/tasks-vision';
import { deriveBodyPose, deriveFacePose } from './accessory-geometry';
import { smoothBodyPose, smoothGroupPoses, smoothPose } from './smoothing';
import { AppState } from './app-state.service';
import { count } from './events';
import type {
  BodyPose,
  FacePose,
  Landmark,
} from './tracking.types';

type ImageSource = Parameters<MediaPipeFaceLandmarker['detectForVideo']>[0];
const BODY_INPUT_MAX_EDGE = 512;
const BODY_INFERENCE_INTERVAL_MS = 150;
const GROUP_MISSED_DETECTIONS = 6;
const MAX_LIVE_FACES = 6;
export const MAX_PHOTO_FACES = 12;
let nextGroupTrackId = 1;

// GPU inference on software WebGL (e.g. headless Chromium) blocks the UI
// for seconds per frame. Use MediaPipe's native CPU path on those devices.
function usesSoftwareWebGL(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  try {
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return !!info && /SwiftShader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  } finally {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

@Injectable()
export class FaceTracker {
  private disposed = false;
  private landmarker: MediaPipeFaceLandmarker | null = null;
  private runningMode: 'IMAGE' | 'VIDEO' | null = null;
  private liveGroup = false;
  private bodyLandmarker: MediaPipePoseLandmarker | null = null;
  private bodyLoad: Promise<void> | null = null;
  private bodyInput: CanvasRenderingContext2D | null = null;
  private pose: FacePose | null = null;
  private groupPoses: readonly FacePose[] = [];
  private lastGroupUpdate = 0;
  private readonly groupTracks = new Map<number, { pose: FacePose; misses: number }>();
  private bodyPose: BodyPose | null = null;
  private lastPoseUpdate = 0;
  private lastInfer = 0;
  private lastTimestamp = 0;
  private lastBodyTimestamp = 0;
  private lastBodyInfer = 0;
  private lastBodyUpdate = 0;
  private lastSeenAt = 0;
  private intervalMs = 42;
  private durationMs = 0;

  /** Shared with the UI so detection, status copy and loading overlays update together. */
  readonly hasFace: WritableSignal<boolean>;

  constructor(private readonly state: AppState) {
    this.hasFace = state.hasFace;
  }

  get currentPose(): FacePose | null {
    return this.pose;
  }

  get currentBodyPose(): BodyPose | null {
    return this.bodyPose;
  }

  get lastInferenceMs(): number {
    return this.durationMs;
  }

  get inferenceIntervalMs(): number {
    return this.intervalMs;
  }

  lostForMs(now: number): number {
    return this.lastSeenAt === 0 ? Number.POSITIVE_INFINITY : now - this.lastSeenAt;
  }

  /** Loads MediaPipe on demand. Geometry only; no identity outputs are requested. */
  async load(mode: 'IMAGE' | 'VIDEO' = 'VIDEO', groupSelfie = false): Promise<void> {
    const liveGroup = mode === 'VIDEO' && groupSelfie;
    if ((this.landmarker && this.runningMode === mode && this.liveGroup === liveGroup) ||
        this.state.modelState() === 'loading') return;
    this.landmarker?.close();
    this.landmarker = null;
    this.state.modelState.set('loading');
    try {
      const { FilesetResolver, FaceLandmarker } = await import('@mediapipe/tasks-vision');
      if (this.disposed) return;
      const fileset = await FilesetResolver.forVisionTasks('/wasm');
      const delegate = usesSoftwareWebGL() ? 'CPU' : 'GPU';
      const options = {
        baseOptions: {
          modelAssetPath: '/models/face_landmarker.task',
          delegate,
        } as const,
        runningMode: mode,
        numFaces: mode === 'IMAGE' ? MAX_PHOTO_FACES : liveGroup ? MAX_LIVE_FACES : 1,
        minFaceDetectionConfidence: 0.5,
        minFacePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
      };
      let landmarker: MediaPipeFaceLandmarker;
      try {
        landmarker = await FaceLandmarker.createFromOptions(fileset, options);
      } catch (error) {
        if (this.disposed) return;
        if (delegate === 'CPU') throw error;
        landmarker = await FaceLandmarker.createFromOptions(fileset, {
          ...options,
          baseOptions: { ...options.baseOptions, delegate: 'CPU' },
        });
      }
      if (this.disposed) {
        landmarker.close();
        return;
      }
      this.landmarker = landmarker;
      this.runningMode = mode;
      this.liveGroup = liveGroup;
      this.state.modelState.set('ready');
    } catch (error) {
      if (this.disposed) return;
      console.error('FaceLandmarker failed to initialise', error);
      count('tracking_error');
      this.state.modelState.set('error');
    }
  }

  async detectPhoto(image: HTMLImageElement): Promise<FacePose[]> {
    if (!this.landmarker) return [];
    try {
      const poses = this.facePoses(this.landmarker.detect(image), image.naturalWidth, image.naturalHeight);
      const portrait = poses.length === 1 && poses[0].faceWidth > Math.max(image.naturalWidth, image.naturalHeight) * 0.28;
      if (poses.length < MAX_PHOTO_FACES && !portrait) {
        await this.scanPhotoTiles(image, poses);
        if (this.disposed) return [];
      }
      this.hasFace.set(poses.length > 0);
      return poses
        .sort((a, b) => a.centre.x - b.centre.x || a.centre.y - b.centre.y)
        .map((pose, trackId) => ({ ...pose, trackId }));
    } catch (error) {
      console.error('Photo face inference failed', error);
      this.failTracking();
      return [];
    }
  }

  // The detector shrinks the whole frame, losing small faces in team photos.
  // Overlap by half a tile so a face on a seam gets a second, complete view.
  private async scanPhotoTiles(image: HTMLImageElement, poses: FacePose[]): Promise<void> {
    const width = image.naturalWidth / 2;
    const height = image.naturalHeight / 2;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 768 / Math.max(width, height));
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx || !this.landmarker) return;
    try {
      for (const row of [0, 1, 0.5]) {
        for (const col of [0, 1, 0.5]) {
          // Yield between synchronous scans so navigation and input still work.
          await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
          if (this.disposed || !this.landmarker) return;
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(image, col * width, row * height, width, height, 0, 0, canvas.width, canvas.height);
          const result = this.landmarker.detect(canvas);
          for (const [i, landmarks] of result.faceLandmarks.entries()) {
            const pose = deriveFacePose(landmarks.map(({ x, y }) => ({
              x: x + col, y: y + row,
            })), width, height, result.facialTransformationMatrixes[i]);
            if (!pose || poses.some(p =>
              Math.hypot(p.centre.x - pose.centre.x, p.centre.y - pose.centre.y) <
              Math.max(p.faceWidth, pose.faceWidth) * 0.55)) continue;
            poses.push(pose);
            if (poses.length === MAX_PHOTO_FACES) return;
          }
        }
      }
    } catch {
      // Extra passes are optional; keep any successful full-frame detections.
    }
  }

  /** Lazily load upper-body tracking only when an outfit is requested. */
  async loadBody(): Promise<void> {
    if (this.bodyLandmarker) return;
    if (this.bodyLoad) return this.bodyLoad;
    this.bodyLoad = (async () => {
      try {
        const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
        if (this.disposed) return;
        const fileset = await FilesetResolver.forVisionTasks('/wasm');
        const landmarker = await PoseLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: '/models/pose_landmarker_lite.task',
            // Keep the optional shoulder tracker off the GPU used by face tracking.
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
          minPoseDetectionConfidence: 0.45,
          minPosePresenceConfidence: 0.45,
          minTrackingConfidence: 0.45,
          outputSegmentationMasks: false,
        });
        if (this.disposed) {
          landmarker.close();
          return;
        }
        this.bodyLandmarker = landmarker;
        this.state.announce('Outfit tracking ready');
      } catch (error) {
        if (this.disposed) return;
        console.error('PoseLandmarker failed to initialise', error);
        this.state.notice.set(
          "We couldn't start shoulder tracking. The outfit will use an approximate position instead.",
        );
      } finally {
        this.bodyLoad = null;
      }
    })();
    return this.bodyLoad;
  }

  /** Throttled inference; smoothing happens on every accepted result. */
  detect(source: ImageSource, sourceWidth: number, sourceHeight: number, now: number): FacePose | null {
    const targets = this.inferVideo(source, sourceWidth, sourceHeight, now);
    if (!targets) return this.hasFace() ? this.pose : null;
    const target = targets[0];
    if (!target) {
      this.hasFace.set(false);
      return null;
    }
    const delta = this.pose ? now - this.lastPoseUpdate : 16;
    this.pose = this.pose ? smoothPose(this.pose, target, delta) : target;
    this.lastPoseUpdate = now;
    this.lastSeenAt = now;
    this.hasFace.set(true);
    return this.pose;
  }

  detectGroup(video: HTMLVideoElement, now: number): readonly FacePose[] {
    const targets = this.inferVideo(video, video.videoWidth, video.videoHeight, now);
    if (targets) {
      // Slow inference is not evidence that a face left the scene. Only age a
      // track when a completed detection cannot match it to a face.
      for (const track of this.groupTracks.values()) track.misses++;
      this.groupPoses = smoothGroupPoses(
        this.recentGroupPoses(), targets, now - this.lastGroupUpdate,
      ).map((pose) => {
        const trackId = pose.trackId ?? nextGroupTrackId++;
        const tracked = { ...pose, trackId };
        this.groupTracks.set(trackId, { pose: tracked, misses: 0 });
        return tracked;
      });
      for (const [trackId, track] of this.groupTracks) {
        if (track.misses >= GROUP_MISSED_DETECTIONS) this.groupTracks.delete(trackId);
      }
      this.lastGroupUpdate = now;
    }
    return this.groupPoses;
  }

  detectGroupCapture(frame: HTMLCanvasElement, now: number): readonly FacePose[] {
    const targets = this.inferVideo(frame, frame.width, frame.height, now, true) ?? [];
    return smoothGroupPoses(this.recentGroupPoses(), targets);
  }

  private recentGroupPoses(): FacePose[] {
    return Array.from(this.groupTracks.values(), ({ pose }) => pose);
  }

  /** Throttled shoulder and torso inference for outfit overlays. */
  detectBody(
    source: HTMLImageElement | HTMLVideoElement,
    sourceWidth: number,
    sourceHeight: number,
    now: number,
  ): BodyPose | null {
    if (!this.bodyLandmarker || sourceWidth === 0 || sourceHeight === 0) return this.bodyPose;
    if (now - this.lastBodyInfer < BODY_INFERENCE_INTERVAL_MS) return this.bodyPose;
    this.lastBodyInfer = now;
    const timestamp = Math.max(now, this.lastBodyTimestamp + 1);
    this.lastBodyTimestamp = timestamp;
    let landmarks: readonly Landmark[] | undefined;
    try {
      const scale = BODY_INPUT_MAX_EDGE / Math.max(sourceWidth, sourceHeight);
      let input: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement = source;
      if (scale < 1) {
        const ctx = this.bodyInput ??= document.createElement('canvas').getContext('2d');
        if (!ctx) return null;
        const width = Math.max(1, Math.round(sourceWidth * scale));
        const height = Math.max(1, Math.round(sourceHeight * scale));
        if (ctx.canvas.width !== width) ctx.canvas.width = width;
        if (ctx.canvas.height !== height) ctx.canvas.height = height;
        ctx.drawImage(source, 0, 0, width, height);
        input = ctx.canvas;
      }
      landmarks = this.bodyLandmarker.detectForVideo(input, timestamp).landmarks[0];
    } catch (error) {
      console.error('Body inference failed', error);
      this.bodyPose = null;
      return null;
    }
    if (!landmarks?.length) {
      this.bodyPose = null;
      return null;
    }
    const target = deriveBodyPose(landmarks, sourceWidth, sourceHeight);
    if (!target) {
      this.bodyPose = null;
      return null;
    }
    const delta = this.bodyPose ? now - this.lastBodyUpdate : 16;
    this.bodyPose = this.bodyPose ? smoothBodyPose(this.bodyPose, target, delta) : target;
    this.lastBodyUpdate = now;
    return this.bodyPose;
  }

  reset(): void {
    this.pose = null;
    this.groupPoses = [];
    this.lastGroupUpdate = 0;
    this.groupTracks.clear();
    this.lastInfer = 0;
    this.intervalMs = 42;
    this.bodyPose = null;
    this.lastSeenAt = 0;
    this.lastPoseUpdate = 0;
    this.lastBodyUpdate = 0;
    this.lastBodyInfer = 0;
    this.hasFace.set(false);
  }

  private inferVideo(
    source: ImageSource,
    width: number,
    height: number,
    now: number,
    force = false,
  ): FacePose[] | null {
    if (!this.landmarker || width === 0 || height === 0) return null;
    if (!force && now - this.lastInfer < this.intervalMs) return null;
    this.lastInfer = now;
    const timestamp = Math.max(now, this.lastTimestamp + 1);
    this.lastTimestamp = timestamp;
    const started = performance.now();
    try {
      const result = this.landmarker.detectForVideo(source, timestamp);
      this.durationMs = performance.now() - started;
      if (!force) this.adaptCadence(this.durationMs);
      return this.facePoses(result, width, height);
    } catch (error) {
      console.error('Face inference failed', error);
      this.failTracking();
      return null;
    }
  }

  private failTracking(): void {
    count('tracking_error');
    const landmarker = this.landmarker;
    this.landmarker = null;
    this.reset();
    this.state.modelState.set('error');
    landmarker?.close();
  }

  private facePoses(result: FaceLandmarkerResult, width: number, height: number): FacePose[] {
    return result.faceLandmarks.flatMap((landmarks, index) => {
      const pose = deriveFacePose(landmarks, width, height, result.facialTransformationMatrixes[index]);
      return pose ? [pose] : [];
    });
  }

  destroy(): void {
    this.disposed = true;
    this.reset();
    this.landmarker?.close();
    this.landmarker = null;
    this.bodyLandmarker?.close();
    this.bodyLandmarker = null;
    this.bodyInput = null;
    this.bodyLoad = null;
    this.state.modelState.set('idle');
  }

  private adaptCadence(duration: number): void {
    if (this.liveGroup) {
      // Inference runs synchronously. Budget ~40% of the main thread for it,
      // leaving time to paint video, animate decorations and handle taps.
      // Even a very slow pass must yield before another detection starts.
      const target = Math.min(180, Math.max(50, duration * 2.5));
      this.intervalMs = Math.max(duration + 24, target, this.intervalMs * 0.85);
      return;
    }
    if (duration > 28) this.intervalMs = Math.min(84, this.intervalMs + 6);
    else if (duration < 14) this.intervalMs = Math.max(38, this.intervalMs - 3);
  }
}
