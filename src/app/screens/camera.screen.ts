import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  computed,
  inject,
  viewChild,
} from '@angular/core';
import {
  ACCESSORIES,
  CHARACTERS,
  TOGGLE_LABELS,
  activeAccessories,
  type CharacterId,
  type ToggleId,
} from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { CameraService, classifyCameraError } from '../core/camera.service';
import { CaptureService } from '../core/capture.service';
import { FaceTracker } from '../core/face-tracker.service';
import { buildCoverTransform } from '../core/accessory-geometry';
import {
  applyGrain,
  drawScene,
  loadImages,
  placeSceneAccessories,
  type ImageCache,
} from '../core/scene-renderer';
import type { BodyPose, FacePose } from '../core/tracking.types';

const CAMERA_MESSAGES: Record<string, string> = {
  denied: 'Camera access was blocked. Allow it in your browser settings, or upload a photo instead.',
  'not-found': 'No camera was found. You can upload a photo instead.',
  busy: 'Your camera is being used by another app. Close it and try again.',
  insecure: 'Camera access needs a secure (HTTPS) connection. Upload a photo instead.',
  unsupported: 'This browser cannot open a camera. Upload a photo instead.',
  unknown: 'The camera could not start. Upload a photo instead.',
};

@Component({
  selector: 'app-camera',
  template: `
    <main class="screen camera">
      <header class="camera__header">
        <button class="icon-btn" type="button" (click)="back()" aria-label="Back to welcome">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
        </button>
        <img class="camera__wordmark" src="art/wordmark.svg" alt="Santify Me!" width="366" height="208" />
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
        <img class="camera__peek" src="art/santa-peeking.svg" alt="" aria-hidden="true" />
        <div class="photo-frame" [class.photo-frame--flash]="state.flash()">
          <video
            #video
            class="photo-frame__video"
            [class.mirrored]="state.mirror()"
            playsinline
            muted
            aria-label="Live camera preview"
          ></video>
          <canvas #overlay class="photo-frame__overlay" width="720" height="720" aria-hidden="true"></canvas>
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
          }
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
        </div>
        <p class="camera__status" role="status">{{ statusText() }}</p>
      </section>

      <section class="controls" aria-label="Festive controls">
        <div class="characters" role="radiogroup" aria-label="Choose a Christmas character">
          @for (character of characters; track character.id) {
            <button
              class="character"
              type="button"
              role="radio"
              [class.is-active]="state.character() === character.id"
              [attr.aria-checked]="state.character() === character.id"
              (click)="selectCharacter(character.id)"
            >
              <img [src]="character.portrait" alt="" aria-hidden="true" width="200" height="200" />
              <span class="character__label">{{ character.label }}</span>
              @if (state.character() === character.id) {
                <span class="character__check" aria-hidden="true">✓</span>
              }
            </button>
          }
        </div>

        @if (availableToggles().length > 0) {
          <div class="toggles" aria-label="Accessories">
            @for (toggle of availableToggles(); track toggle) {
              <button
                class="chip"
                type="button"
                [class.is-on]="state.toggles()[toggle]"
                [attr.aria-pressed]="state.toggles()[toggle]"
                (click)="toggleAccessory(toggle)"
              >
                <span class="chip__mark" aria-hidden="true">{{ state.toggles()[toggle] ? '✓' : '+' }}</span>
                {{ toggleLabel(toggle) }}
              </button>
            }
          </div>
        }

        <div class="shutter-row">
          <button class="icon-btn" type="button" (click)="switchCamera()" aria-label="Switch camera">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M20 8a8 8 0 0 0-14-2M4 16a8 8 0 0 0 14 2" />
              <path d="M20 3v5h-5M4 21v-5h5" />
            </svg>
          </button>
          <button
            class="shutter"
            type="button"
            aria-label="Take photo"
            [disabled]="state.capturing()"
            (click)="shutter()"
          >
            <span class="shutter__disc"></span>
          </button>
          <label class="countdown-toggle">
            <input type="checkbox" [checked]="countdownEnabled" (change)="setCountdown($event)" />
            <span aria-hidden="true">⏱</span>
            <span class="sr-only">Use a three second countdown</span>
          </label>
        </div>

        <button class="text-btn" type="button" (click)="fileInput.click()">Or upload a photo</button>
        <input
          #fileInput
          class="sr-only"
          type="file"
          accept="image/*"
          aria-label="Upload a photograph instead of using the camera"
          (change)="onFile($event)"
        />
      </section>
    </main>
  `,
})
export class CameraScreen implements AfterViewInit, OnDestroy {
  readonly state = inject(AppState);
  readonly characters = CHARACTERS;
  readonly availableToggles = computed(
    () => CHARACTERS.find((character) => character.id === this.state.character())?.toggles ?? [],
  );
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
  private countdownEnabled = false;
  private started = false;
  private disposed = false;
  private photoSource: HTMLImageElement | null = null;
  private photoPose: FacePose | null = null;
  private photoBodyPose: BodyPose | null = null;
  private images: ImageCache = new Map();
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private lostNoticeShown = false;
  private readonly onVisibility = (): void => this.handleVisibility();

  ngAfterViewInit(): void {
    document.addEventListener('visibilitychange', this.onVisibility);
    void this.begin();
  }

  ngOnDestroy(): void {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this.onVisibility);
    cancelAnimationFrame(this.raf);
    if (this.countdownTimer) clearInterval(this.countdownTimer);
    this.camera.stop();
    this.tracker.destroy();
  }

  statusText(): string {
    const notice = this.state.notice();
    if (notice) return notice;
    if (this.state.modelState() === 'loading') return 'Warming up the festive tracking…';
    if (this.photoSource) return 'Lovely photo! Pick your festive look.';
    if (this.state.hasFace()) return 'Looking tree-mendous. Pick your festive look!';
    return 'Ho ho hold still — we’re looking for your face.';
  }

  showTrackingLoader(): boolean {
    if (this.state.notice()) return false;
    if (this.state.countdown() !== null) return false;
    const modelState = this.state.modelState();
    const hasPhoto = this.photoSource !== null || this.state.photo() !== null;
    if (modelState === 'idle' || modelState === 'loading') return true;
    return modelState === 'ready' && !hasPhoto && !this.state.hasFace();
  }

  toggleLabel(id: ToggleId): string {
    return TOGGLE_LABELS[id];
  }

  back(): void {
    this.state.screen.set('welcome');
  }

  selectCharacter(id: CharacterId): void {
    this.state.setCharacter(id);
  }

  toggleAccessory(id: ToggleId): void {
    const next = !this.state.toggles()[id];
    this.state.setToggle(id, next);
    this.state.announce(`${TOGGLE_LABELS[id]} ${next ? 'on' : 'off'}`);
    if (id === 'outfit' && next) void this.enableOutfitTracking();
  }

  toggleMirror(): void {
    const next = !this.state.mirror();
    this.state.mirror.set(next);
    this.state.announce(next ? 'Preview mirrored' : 'Preview unmirrored');
  }

  setCountdown(event: Event): void {
    this.countdownEnabled = (event.target as HTMLInputElement).checked;
    this.state.announce(this.countdownEnabled ? 'Countdown on' : 'Countdown off');
  }

  switchCamera(): void {
    if (this.photoSource) {
      this.state.notice.set('Uploaded photo in use — go back to use your camera.');
      return;
    }
    void this.doSwitch();
  }

  shutter(): void {
    if (this.state.capturing() || this.state.countdown() !== null) return;
    if (this.countdownEnabled) {
      this.state.countdown.set(3);
      this.state.announce('3');
      this.countdownTimer = setInterval(() => {
        const value = (this.state.countdown() ?? 1) - 1;
        if (value <= 0) {
          if (this.countdownTimer) clearInterval(this.countdownTimer);
          this.countdownTimer = null;
          this.state.countdown.set(null);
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

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void this.usePhoto(file);
  }

  private async begin(): Promise<void> {
    if (this.started || this.disposed) return;
    this.started = true;
    const overlay = this.overlayRef()?.nativeElement;
    if (overlay) this.overlayCtx = overlay.getContext('2d');

    this.photoSource = this.state.photo();
    if (this.photoSource) {
      await this.tracker.load();
      const image = this.photoSource;
      this.photoPose = this.tracker.detect(image, image.naturalWidth, image.naturalHeight, performance.now());
    } else {
      try {
        const stream = await this.camera.start(this.state.facingMode());
        const video = this.videoRef()?.nativeElement;
        if (video) await this.camera.attach(video);
        void stream;
      } catch (error) {
        const kind = classifyCameraError(error);
        this.state.notice.set(CAMERA_MESSAGES[kind]);
        this.state.announce(CAMERA_MESSAGES[kind]);
      }
      await this.tracker.load();
    }

    this.images = await loadImages(ACCESSORIES.map((accessory) => accessory.asset));
    if (this.disposed) return;
    this.loop();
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
    if (!source) return;

    const sourceWidth = image ? image.naturalWidth : (video as HTMLVideoElement).videoWidth;
    const sourceHeight = image ? image.naturalHeight : (video as HTMLVideoElement).videoHeight;
    if (!sourceWidth || !sourceHeight) return;

    const pose = image
      ? this.photoPose
      : this.tracker.detect(source, sourceWidth, sourceHeight, now);
    const wantsOutfit =
      this.state.toggles().outfit &&
      (this.state.character() === 'santa' ||
        this.state.character() === 'subtle' ||
        this.state.character() === 'elf');
    const bodyPose = wantsOutfit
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

    if (!image && !this.lostNoticeShown && this.tracker.lostForMs(now) > 1200) {
      this.lostNoticeShown = true;
      this.state.announce('We can’t see your face just now. Move into the light and try again.');
    } else if (this.state.hasFace()) {
      this.lostNoticeShown = false;
    }

    const lost = image ? 0 : this.tracker.lostForMs(now);
    const opacity = lost < 300 ? 1 : lost < 1200 ? 1 - ((lost - 300) / 900) * 0.65 : 0;
    const transform = buildCoverTransform(sourceWidth, sourceHeight, overlay.width, overlay.height);
    const specs = activeAccessories(this.state.character(), this.state.toggles());
    const placed = pose
      ? placeSceneAccessories(pose, specs, this.images, opacity, bodyPose)
      : [];
    drawScene(ctx, source, placed, this.images, transform, {
      width: overlay.width,
      height: overlay.height,
      mirror: this.state.mirror(),
    }, pose ? { yaw: pose.yaw, pitch: pose.pitch } : undefined);
    applyGrain(ctx, overlay.width, overlay.height, 0.16);
  };

  private async doSwitch(): Promise<void> {
    const next = this.state.facingMode() === 'user' ? 'environment' : 'user';
    try {
      const result = await this.camera.switch(next);
      this.state.facingMode.set(result.facingMode);
      const video = this.videoRef()?.nativeElement;
      if (video) await this.camera.attach(video);
      this.state.mirror.set(result.facingMode === 'user');
      this.state.notice.set(null);
      this.tracker.reset();
      this.state.announce('Camera switched');
    } catch {
      this.state.notice.set('That camera could not be opened. The other one is still available.');
    }
  }

  private async usePhoto(file: File): Promise<void> {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.src = url;
    try {
      await image.decode();
      this.camera.stop();
      this.photoSource = image;
      this.state.photo.set(image);
      await this.tracker.load();
      this.photoPose = this.tracker.detect(image, image.naturalWidth, image.naturalHeight, performance.now());
      this.photoBodyPose = null;
      this.state.notice.set(null);
      this.state.announce('Photo uploaded');
    } catch {
      this.state.notice.set('That photo could not be opened. Please try another image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  private async captureNow(): Promise<void> {
    const source: CanvasImageSource | null =
      this.photoSource ??
      (this.videoRef()?.nativeElement.readyState === 4 ? this.videoRef()!.nativeElement : null);
    if (!source) {
      this.state.notice.set('The camera is still warming up. Try the shutter again in a moment.');
      return;
    }

    const pose = this.photoSource ? this.photoPose : this.tracker.currentPose;
    const bodyPose = this.photoSource ? this.photoBodyPose : this.tracker.currentBodyPose;
    const accessories = pose
      ? activeAccessories(this.state.character(), this.state.toggles())
      : [];
    this.state.capturing.set(true);
    this.state.flash.set(true);
    setTimeout(() => this.state.flash.set(false), 160);

    try {
      const result = await this.capture.capture(
        source,
        pose,
        accessories,
        this.images,
        this.state.mirror(),
        bodyPose,
      );
      this.state.resultBlob.set(result.blob);
      this.state.resultUrl.set(result.jpegUrl);
      this.state.avatarUrl.set(result.avatarUrl);
      this.state.notice.set(null);
      this.state.announce('Photograph taken. Well, aren’t you looking festive!');
      this.state.screen.set('results');
    } catch (error) {
      console.error('Capture failed', error);
      this.state.notice.set('The photo could not be saved. Please try again.');
      this.state.announce('The photo could not be saved');
    } finally {
      this.state.capturing.set(false);
    }
  }

  private handleVisibility(): void {
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (this.started && this.raf === 0) {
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
