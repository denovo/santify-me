import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  afterRenderEffect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  CHARACTERS,
  TOGGLE_LABELS,
  activeAccessories,
  assetsForCharacter,
  type ToggleId,
} from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { CameraService, classifyCameraError } from '../core/camera.service';
import { CaptureService } from '../core/capture.service';
import { FaceTracker } from '../core/face-tracker.service';
import { avatarFraming, buildCoverTransform } from '../core/accessory-geometry';
import {
  applyGrain,
  drawGroupPhoto,
  drawScene,
  groupPhotoSize,
  loadImages,
  placeSceneAccessories,
  type ImageCache,
} from '../core/scene-renderer';
import type { BodyPose, CropTransform, FacePose } from '../core/tracking.types';

const CAMERA_MESSAGES: Record<string, string> = {
  denied: 'Camera access was blocked. Allow camera access in your browser settings, or go back to upload a photo.',
  'not-found': 'No camera was found. Go back to upload a photo.',
  busy: 'Another app is using your camera. Close it and try again, or go back to upload a photo.',
  insecure: 'Camera access needs a secure (HTTPS) connection. Go back to upload a photo.',
  unsupported: 'This browser cannot open a camera. Go back to upload a photo.',
  unknown: 'The camera could not start. Go back to upload a photo.',
};

@Component({
  selector: 'app-camera',
  providers: [CameraService, FaceTracker],
  template: `
    <main class="screen camera">
      <h1 class="sr-only" tabindex="-1">Photo preview</h1>
      <header class="camera__header">
        <button class="icon-btn" type="button" (click)="back()" aria-label="Back to welcome">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10H3zM9 20v-6h6v6" /></svg>
        </button>
        <button class="text-btn camera__change-look" type="button" (click)="changeLook()">Change look</button>
        <button
          class="icon-btn"
          type="button"
          (click)="toggleMirror()"
          [attr.aria-pressed]="state.mirror()"
          aria-label="Mirror the preview"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 3v18M8 7 3 12l5 5M16 7l5 5-5 5" />
          </svg>
        </button>
      </header>

      <section class="camera__stage" aria-label="Photo preview">
        <div class="photo-frame" [class.photo-frame--flash]="state.flash()">
          <video
            #video
            class="photo-frame__video"
            [class.mirrored]="state.mirror()"
            [class.photo-frame__video--group]="state.groupSelfie()"
            playsinline
            muted
            aria-hidden="true"
          ></video>
          <canvas
            #overlay
            class="photo-frame__overlay"
            [class.photo-frame__overlay--group]="isGroupPhoto()"
            [attr.width]="groupPreviewSize()?.width ?? 720"
            [attr.height]="groupPreviewSize()?.height ?? 720"
            aria-hidden="true"
          ></canvas>
          @if (showTrackingLoader()) {
            <div class="tracking-loader" aria-hidden="true">
              <div class="tracking-loader__card">
                <span class="tracking-loader__spark tracking-loader__spark--one">✦</span>
                <span class="tracking-loader__spark tracking-loader__spark--two">✦</span>
                <span class="tracking-loader__spinner">
                  <span class="tracking-loader__orbit">
                    <svg viewBox="0 0 84 84">
                      <path
                        class="tracking-loader__cane-outline"
                        d="M55 72V31c0-13-8-20-19-20S17 19 17 30"
                      />
                      <path
                        class="tracking-loader__cane-base"
                        d="M55 72V31c0-13-8-20-19-20S17 19 17 30"
                      />
                      <path
                        class="tracking-loader__cane-stripes"
                        d="M55 72V31c0-13-8-20-19-20S17 19 17 30"
                      />
                    </svg>
                  </span>
                  <span class="tracking-loader__spinner-centre">✦</span>
                </span>
                <span class="tracking-loader__label">Finding your face…</span>
              </div>
            </div>
          }
          <img class="photo-frame__decoration" src="art/camera-frame.svg" alt="" aria-hidden="true" />
          @if (state.photo() !== null) {
            <span class="photo-frame__badge">Photo uploaded</span>
          } @else if (state.groupSelfie()) {
            <span class="photo-frame__badge">Group selfie</span>
          }
        </div>
      </section>
      <p id="camera-status" class="camera__status" role="status">{{ statusText() }}</p>

      <section class="controls" aria-label="Festive controls">
        @if (availableToggles().length > 0) {
          <div class="toggles" role="group" aria-label="Accessories">
            @for (toggle of availableToggles(); track toggle) {
              <button
                class="chip"
                type="button"
                [class.is-on]="state.toggles()[toggle]"
                [attr.aria-pressed]="state.toggles()[toggle]"
                [disabled]="state.photo() !== null && !previewReady()"
                (click)="toggleAccessory(toggle)"
              >
                <span class="chip__mark" aria-hidden="true">{{ state.toggles()[toggle] ? '✓' : '+' }}</span>
                {{ toggleLabel(toggle) }}
              </button>
            }
          </div>
        }

        <div class="shutter-row">
          <button
            class="icon-btn"
            type="button"
            (click)="switchCamera()"
            aria-label="Switch camera"
            [disabled]="state.photo() !== null || cameraChanging() || state.capturing() || state.countdown() !== null"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 8a8 8 0 0 0-14-2M4 16a8 8 0 0 0 14 2" />
              <path d="M20 3v5h-5M4 21v-5h5" />
            </svg>
          </button>
          <button
            class="shutter"
            type="button"
            aria-label="Take photo"
            aria-describedby="camera-status"
            [disabled]="!canCapture()"
            (click)="shutter()"
          >
            <span class="shutter__disc"></span>
          </button>
          <label class="countdown-toggle">
            <input type="checkbox" [checked]="state.countdownEnabled()" (change)="setCountdown($event)" />
            <span aria-hidden="true">⏱</span>
            <span class="sr-only">Use a three second countdown</span>
          </label>
        </div>
      </section>
    </main>
    @for (number of activeCountdown(); track number) {
      <div
        class="countdown"
        role="timer"
        aria-live="assertive"
        [attr.aria-label]="'Taking photo in ' + number"
      >
        <span class="countdown__ring" aria-hidden="true"></span>
        <span class="countdown__number">{{ number }}</span>
        <span class="countdown__label">Get ready!</span>
        <span class="countdown__spark countdown__spark--one" aria-hidden="true">✦</span>
        <span class="countdown__spark countdown__spark--two" aria-hidden="true">✦</span>
        <span class="countdown__spark countdown__spark--three" aria-hidden="true">✦</span>
      </div>
    }
  `,
})
export class CameraScreen implements AfterViewInit, OnDestroy {
  readonly state = inject(AppState);
  readonly cameraChanging = signal(false);
  readonly previewReady = signal(false);
  private readonly photoPoses = signal<readonly FacePose[]>([]);
  private readonly selfieFaceCount = signal(0);
  readonly isGroupPhoto = computed(() => this.photoPoses().length > 1);
  readonly groupPreviewSize = computed(() => {
    const photo = this.state.photo();
    return photo && this.isGroupPhoto() ? groupPhotoSize(photo, 720) : null;
  });
  readonly canCapture = computed(
    () =>
      this.previewReady() &&
      !this.cameraChanging() &&
      !this.state.capturing() &&
      this.state.countdown() === null,
  );
  private readonly character = computed(() => CHARACTERS.find(({ id }) => id === this.state.character()));
  private readonly specs = computed(() => activeAccessories(this.state.character(), this.state.toggles()));
  private readonly animated = computed(() => this.specs().some((spec) => spec.animation));
  readonly availableToggles = computed(() => {
    const toggles = this.character()?.toggles ?? [];
    return this.isGroupPhoto() || this.state.groupSelfie()
      ? toggles.filter((toggle) => toggle !== 'outfit')
      : toggles;
  });
  readonly activeCountdown = computed(() => {
    const number = this.state.countdown();
    return number === null ? [] : [number];
  });

  readonly videoRef = viewChild<ElementRef<HTMLVideoElement>>('video');
  readonly overlayRef = viewChild<ElementRef<HTMLCanvasElement>>('overlay');

  private readonly camera = inject(CameraService);
  private readonly tracker = inject(FaceTracker);
  private readonly capture = inject(CaptureService);

  private raf = 0;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  private previewPrepared = false;
  private photoSource: HTMLImageElement | null = null;
  private photoBodyPose: BodyPose | null = null;
  private images: ImageCache = new Map();
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private animationTimeMs = 0;
  private lastAnimationFrame: number | null = null;
  private avatarCrop: CropTransform | null = null;
  private readonly onVisibility = (): void => this.handleVisibility();

  constructor() {
    afterRenderEffect(() => {
      const size = this.groupPreviewSize();
      const photo = this.state.photo();
      const ctx = this.overlayCtx;
      if (!this.previewPrepared || !size || !photo || !ctx) return;
      drawGroupPhoto(ctx, photo, this.photoPoses(), this.specs(), this.images, {
        ...size,
        mirror: this.state.mirror(),
      }, this.animationTimeMs);
      this.previewReady.set(true);
    });
  }

  ngAfterViewInit(): void {
    document.addEventListener('visibilitychange', this.onVisibility);
    void this.begin();
  }

  ngOnDestroy(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onVisibility);
    cancelAnimationFrame(this.raf);
    clearTimeout(this.flashTimer);
    this.clearCountdown();
    this.camera.stop();
    this.state.capturing.set(false);
    this.state.flash.set(false);
    this.tracker.destroy();
  }

  statusText(): string {
    const notice = this.state.notice();
    if (notice) return notice;
    if (this.state.modelState() === 'error') {
      return 'Face tracking couldn’t start. You can still take a photo without decorations.';
    }
    if (this.state.modelState() === 'loading') return 'Warming up the festive tracking…';
    if (this.cameraChanging()) return 'Getting your camera ready…';
    if (!this.previewReady()) return 'Getting your preview ready…';
    if (this.isGroupPhoto()) {
      return `${this.photoPoses().length} faces found. The whole photo will be saved.`;
    }
    if (this.state.groupSelfie()) {
      const count = this.selfieFaceCount();
      if (count === 0) return 'No faces in frame. Move into the light so everyone can be seen.';
      if (count === 1) return '1 face in frame. Make room for everyone.';
      return `${count} faces in frame. The whole photo will be saved.`;
    }
    if (this.state.hasFace()) return this.character()?.photoLine ?? 'Looking tree-mendous. Pick your festive look!';
    return this.state.photo()
      ? 'No face found. Try another photo or take this one without decorations.'
      : 'No face found. Move into the light or take a photo without decorations.';
  }

  showTrackingLoader(): boolean {
    if (this.state.notice()) return false;
    if (this.state.countdown() !== null) return false;
    const modelState = this.state.modelState();
    const hasPhoto = this.photoSource !== null || this.state.photo() !== null;
    if (modelState === 'idle' || modelState === 'loading') return true;
    return modelState === 'ready' && !hasPhoto && !this.previewReady();
  }

  toggleLabel(id: ToggleId): string {
    return TOGGLE_LABELS[id];
  }

  back(): void {
    this.camera.stop();
    this.state.photo.set(null);
    this.state.screen.set('welcome');
  }

  changeLook(): void {
    this.state.clearNotice();
    this.state.screen.set('character');
  }

  toggleAccessory(id: ToggleId): void {
    const next = !this.state.toggles()[id];
    this.state.setToggle(id, next);
    this.state.announce(`${TOGGLE_LABELS[id]} ${next ? 'on' : 'off'}`);
    if (id === 'outfit' && next) void this.enableOutfitTracking();
  }

  toggleMirror(): void {
    const next = !this.state.mirror();
    this.state.setMirror(next);
    this.state.announce(next ? 'Preview mirrored' : 'Preview unmirrored');
  }

  setCountdown(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.state.setCountdownEnabled(enabled);
    this.state.announce(enabled ? 'Countdown on' : 'Countdown off');
  }

  switchCamera(): void {
    if (
      this.photoSource ||
      this.cameraChanging() ||
      this.state.capturing() ||
      this.state.countdown() !== null
    ) return;
    void this.openCamera(true);
  }

  shutter(): void {
    if (!this.canCapture()) return;
    if (this.state.countdownEnabled()) {
      this.state.countdown.set(3);
      this.state.announce('3');
      this.countdownTimer = setInterval(() => {
        const value = (this.state.countdown() ?? 1) - 1;
        if (value <= 0) {
          this.clearCountdown();
          void this.captureNow();
        } else {
          this.state.countdown.set(value);
          this.state.announce(String(value));
        }
      }, 1000);
      return;
    }
    void this.captureNow();
  }

  private clearCountdown(): void {
    if (this.countdownTimer !== null) clearInterval(this.countdownTimer);
    this.countdownTimer = null;
    this.state.countdown.set(null);
  }

  private async begin(): Promise<void> {
    const overlay = this.overlayRef()?.nativeElement;
    if (overlay) this.overlayCtx = overlay.getContext('2d');

    this.photoSource = this.state.photo();
    if (this.photoSource) await this.preparePreview();
    else await this.openCamera(false);
  }

  private async preparePreview(): Promise<void> {
    const image = this.photoSource;
    await this.tracker.load(image ? 'IMAGE' : 'VIDEO', this.state.groupSelfie());
    if (this.disposed) return;
    const photoPoses = image ? this.tracker.detectPhoto(image) : [];
    const character = this.state.character();
    this.images = await loadImages(assetsForCharacter(character));
    if (this.disposed) return;
    this.previewPrepared = true;
    this.photoPoses.set(photoPoses);
    if (!this.isGroupPhoto() || this.animated()) this.loop();
  }

  private loop = (): void => {
    if (this.disposed || document.hidden) return;
    this.raf = requestAnimationFrame(this.loop);
    const ctx = this.overlayCtx;
    const overlay = this.overlayRef()?.nativeElement;
    if (!ctx || !overlay) return;

    const now = performance.now();
    const image = this.photoSource;
    const video = this.videoRef()?.nativeElement;
    const source: CanvasImageSource | null = image ?? (video && video.readyState >= 2 ? video : null);
    if (!source || !this.previewPrepared) return;

    const sourceWidth = image ? image.naturalWidth : (video as HTMLVideoElement).videoWidth;
    const sourceHeight = image ? image.naturalHeight : (video as HTMLVideoElement).videoHeight;
    if (!sourceWidth || !sourceHeight) return;

    const specs = this.specs();
    const animate = this.animated() && !this.reducedMotion.matches;
    if (!animate) this.lastAnimationFrame = null;
    if (this.isGroupPhoto()) {
      // The render effect handles the initial still and changes to mirror or toggles.
      if (!image || !animate || now - (this.lastAnimationFrame ?? 0) < 33) return;
      this.advanceAnimation(now);
      drawGroupPhoto(ctx, image, this.photoPoses(), specs, this.images, {
        width: overlay.width, height: overlay.height, mirror: this.state.mirror(),
      }, this.animationTimeMs);
      return;
    }
    if (animate) this.advanceAnimation(now);
    if (!image && video && this.state.groupSelfie()) {
      const poses = this.tracker.detectGroup(video, now);
      this.selfieFaceCount.set(poses.length);
      drawGroupPhoto(ctx, video, poses, specs, this.images, {
        width: overlay.width,
        height: overlay.height,
        mirror: this.state.mirror(),
      }, this.animationTimeMs);
      this.previewReady.set(true);
      return;
    }

    const pose = image
      ? this.photoPoses()[0]
      : this.tracker.detect(source, sourceWidth, sourceHeight, now);
    const wantsOutfit =
      this.state.toggles().outfit &&
      (this.state.character() === 'santa' ||
        this.state.character() === 'subtle' ||
        this.state.character() === 'elf');
    const bodyPose = wantsOutfit && pose
      ? image
        ? (this.photoBodyPose ??
          (this.photoBodyPose = this.tracker.detectBody(
            source,
            sourceWidth,
            sourceHeight,
            now,
          )))
        : this.tracker.detectBody(source, sourceWidth, sourceHeight, now)
      : null;

    const lost = image ? 0 : this.tracker.lostForMs(now);
    const opacity = lost < 300 ? 1 : lost < 1200 ? 1 - ((lost - 300) / 900) * 0.65 : 0;
    const placed = pose
      ? placeSceneAccessories(pose, specs, this.images, opacity, bodyPose, this.animationTimeMs)
      : [];
    if (pose) this.avatarCrop = avatarFraming(placed, overlay.width);
    else if (lost >= 350) this.avatarCrop = null;
    const transform = this.avatarCrop ??
      buildCoverTransform(sourceWidth, sourceHeight, overlay.width, overlay.height);
    drawScene(ctx, source, placed, this.images, transform, {
      width: overlay.width,
      height: overlay.height,
      mirror: this.state.mirror(),
      matte: this.avatarCrop !== null,
    }, this.animationTimeMs);
    applyGrain(ctx, overlay.width, overlay.height, 0.16);
    this.previewReady.set(true);
  };

  private async openCamera(switching: boolean): Promise<void> {
    this.cameraChanging.set(true);
    this.previewReady.set(false);
    this.selfieFaceCount.set(0);
    this.state.clearNotice();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.tracker.reset();
    this.avatarCrop = null;
    const video = this.videoRef()!.nativeElement;
    video.srcObject = null;
    const current = this.state.facingMode();
    try {
      if (switching) {
        const result = await this.camera.switch(current === 'user' ? 'environment' : 'user');
        if (this.disposed) return;
        this.state.setFacingMode(result.facingMode);
        this.state.setMirror(result.facingMode === 'user');
      } else {
        await this.camera.start(current);
        if (this.disposed) return;
      }
      await this.camera.attach(video);
    } catch (error) {
      if (!this.disposed) {
        this.camera.stop();
        this.cameraChanging.set(false);
        this.state.notice.set(CAMERA_MESSAGES[classifyCameraError(error)]);
      }
      return;
    }
    if (this.disposed) return;
    if (this.previewPrepared) this.loop();
    else await this.preparePreview();
    this.cameraChanging.set(false);
  }

  private async captureNow(): Promise<void> {
    const video = this.videoRef()?.nativeElement;
    const source =
      this.photoSource ??
      (video && video.readyState >= 2 && this.camera.active ? video : null);
    if (!source) {
      this.previewReady.set(false);
      this.state.notice.set('The camera preview stopped. Reopen the camera or go back to upload a photo.');
      return;
    }

    const pose = this.state.hasFace()
      ? (this.photoSource ? (this.photoPoses()[0] ?? null) : this.tracker.currentPose)
      : null;
    const bodyPose = this.photoSource ? this.photoBodyPose : this.tracker.currentBodyPose;
    const accessories = this.specs();
    this.state.capturing.set(true);
    this.state.flash.set(true);
    this.flashTimer = setTimeout(() => this.state.flash.set(false), 160);

    try {
      const mirror = this.state.mirror();
      const result = source instanceof HTMLVideoElement && this.state.groupSelfie()
        ? await this.captureGroupSelfie(source, accessories, mirror)
        : this.photoSource && this.isGroupPhoto()
          ? await this.capture.captureGroup(this.photoSource, this.photoPoses(), accessories, this.images, mirror, this.animationTimeMs)
          : await this.capture.capture(source, pose, pose ? accessories : [], this.images, mirror, bodyPose, 1080, this.animationTimeMs);
      if (this.disposed || this.state.screen() !== 'camera') {
        URL.revokeObjectURL(result.jpegUrl);
        return;
      }
      this.camera.stop();
      this.state.resultBlob.set(result.blob);
      this.state.resultUrl.set(result.jpegUrl);
      this.state.avatarUrl.set(result.avatarUrl);
      this.state.notice.set(null);
      this.state.announce('Photograph taken. Well, aren’t you looking festive!');
      this.state.screen.set('results');
    } catch (error) {
      if (this.disposed) return;
      console.error('Capture failed', error);
      this.state.notice.set('The photo could not be saved. Please try again.');
      this.state.announce('The photo could not be saved');
    } finally {
      if (!this.disposed) this.state.capturing.set(false);
    }
  }

  private captureGroupSelfie(video: HTMLVideoElement, specs: ReturnType<typeof activeAccessories>, mirror: boolean) {
    // Detect on the same frame that is exported, including after a countdown.
    const frame = document.createElement('canvas');
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    const ctx = frame.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(video, 0, 0);
    const poses = this.tracker.detectGroupCapture(frame, performance.now());
    return this.capture.captureGroup(frame, poses, specs, this.images, mirror, this.animationTimeMs);
  }

  private advanceAnimation(now: number): void {
    if (this.lastAnimationFrame !== null) {
      this.animationTimeMs += Math.min(now - this.lastAnimationFrame, 50);
    }
    this.lastAnimationFrame = now;
  }

  private handleVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.lastAnimationFrame = null;
    } else if ((!this.isGroupPhoto() || this.animated()) &&
        !this.cameraChanging() && this.previewPrepared && this.raf === 0) {
      this.loop();
    }
  }

  private async enableOutfitTracking(): Promise<void> {
    await this.tracker.loadBody();
    if (!this.photoSource) return;
    this.photoBodyPose = this.tracker.detectBody(
      this.photoSource,
      this.photoSource.naturalWidth,
      this.photoSource.naturalHeight,
      performance.now(),
    );
  }
}
