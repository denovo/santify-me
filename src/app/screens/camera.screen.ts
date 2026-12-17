import {
  Component,
  ElementRef,
  OnDestroy,
  AfterViewInit,
  afterRenderEffect,
  computed,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  CHARACTERS,
  TOGGLE_LABELS,
  activeAccessories,
  assetsForCharacter,
  type CharacterId,
  type ToggleId,
} from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { count } from '../core/events';
import { AppNavigation } from '../core/app-navigation.service';
import { CameraService, classifyCameraError, type CameraErrorKind } from '../core/camera.service';
import { CaptureService } from '../core/capture.service';
import { FaceTracker, MAX_PHOTO_FACES } from '../core/face-tracker.service';
import { manualPose } from '../core/manual-look';
import { avatarFraming, buildCoverTransform } from '../core/accessory-geometry';
import { adjustDecoration, canvasPoint, DecorationGesture } from '../core/decoration-gesture';
import {
  applyGrain,
  drawAvatarPhoto,
  drawFullPhoto,
  drawScene,
  fullPhotoSize,
  hitDecoration,
  loadImages,
  placeSceneAccessories,
  type ImageCache,
  type PreviewScene,
} from '../core/scene-renderer';
import type { BodyPose, CropTransform, DecorationEdits, FacePose, Point } from '../core/tracking.types';
import { decodePhoto, UNREADABLE_PHOTO } from '../core/photo-file';
import { LookOptions } from '../ui/look-options';

type CameraProblem = CameraErrorKind | 'stopped';

const CAMERA_MESSAGES: Record<CameraProblem, string> = {
  denied: 'Camera access is blocked. Choose a photo to keep going.',
  'not-found': 'We couldn’t find a camera. Choose a photo to keep going.',
  busy: 'We couldn’t open the camera. Close other apps using it and try again, or choose a photo.',
  insecure: 'This page can’t access the camera. Choose a photo to keep going.',
  unsupported: 'This browser can’t open a camera. Choose a photo to keep going.',
  unknown: 'We couldn’t start the camera. Try again or choose a photo.',
  stopped: 'The camera preview stopped. Try again or choose a photo.',
};

@Component({
  selector: 'app-camera',
  imports: [LookOptions],
  providers: [CameraService, FaceTracker],
  template: `
    <main class="screen camera">
      <h1 #heading class="sr-only" tabindex="-1">Photo preview</h1>
      <header class="camera__header">
        <button class="text-btn text-btn--icon" type="button" (click)="navigation.home()">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v10H3zM9 20v-6h6v6" /></svg>
          <span>Home</span>
        </button>
        <button #lookTrigger class="text-btn camera__change-look" type="button"
          aria-haspopup="dialog" aria-controls="look-picker" aria-labelledby="change-look-label"
          aria-describedby="current-look"
          [attr.aria-expanded]="lookPickerOpen()"
          [disabled]="state.capturing() || state.countdown() !== null"
          (click)="navigation.show('looks')">
          <span id="change-look-label">Change look</span>
          <span id="current-look" class="current-look">{{ character()?.label }}</span>
        </button>
        @if (state.photo()) {
          <button class="text-btn camera__flip" type="button" [attr.aria-pressed]="state.photoFlipped()" (click)="flipPhoto()">
            Flip photo
          </button>
        } @else {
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
        }
        @if (hasEdits()) {
          <button class="text-btn camera__reset" type="button" [disabled]="state.capturing()" (click)="resetEdits()">
            Reset edits
          </button>
        }
      </header>

      <section class="camera__stage" aria-label="Photo preview">
        <div class="camera__view">
          <div class="photo-frame" [class.photo-frame--flash]="state.flash()">
            @if (!state.photo()) {
              <video
                #video
                class="photo-frame__video"
                [class.mirrored]="state.mirror()"
                [class.photo-frame__video--group]="state.groupSelfie()"
                playsinline
                muted
                aria-hidden="true"
              ></video>
            }
            <canvas
              #overlay
              class="photo-frame__overlay"
              [class.photo-frame__overlay--full]="state.photo() && photoFormat() === 'full'"
              [class.photo-frame__overlay--avatar]="state.photo() && photoFormat() === 'avatar'"
              [class.photo-frame__overlay--editable]="decorationOptions().length > 0"
              [attr.width]="photoPreviewSize()?.width ?? 720"
              [attr.height]="photoPreviewSize()?.height ?? 720"
              aria-hidden="true"
              (pointerdown)="startDecorationEdit($event)"
              (pointermove)="moveDecoration($event)"
              (wheel)="pinchDecoration($event)"
              (pointerup)="finishDecorationEdit($event)"
              (pointercancel)="finishDecorationEdit($event)"
              (lostpointercapture)="finishDecorationEdit($event)"
            ></canvas>
            @if (cameraStartup()) {
              <span class="camera-loader" aria-hidden="true"></span>
            }
            <img class="photo-frame__decoration" src="art/camera-frame.svg" alt="" aria-hidden="true" />
            @if (state.photo() !== null) {
              <span class="photo-frame__badge">Photo selected</span>
            } @else if (state.groupSelfie()) {
              <span class="photo-frame__badge">Group selfie</span>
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
        </div>
        @if (decorationOptions().length) {
          <p class="camera__edit-tip camera__touch-tip">{{ moveTogether() ? 'Drag the whole look. Pinch to resize.' : 'Drag to move. Pinch to resize.' }}</p>
          <div class="camera__resize" role="group" aria-label="Resize selected decoration">
            <div>
              <strong>{{ selectionLabel() }}</strong>
              <p class="camera__edit-tip">Drag a decoration to move it. Use − / + to resize.</p>
            </div>
            <button class="chip" type="button" aria-label="Shrink selection" [disabled]="state.capturing()"
              (click)="nudgeDecoration(0, 0, 1 / 1.1)">−</button>
            <button class="chip" type="button" aria-label="Enlarge selection" [disabled]="state.capturing()"
              (click)="nudgeDecoration(0, 0, 1.1)">+</button>
          </div>
        }
      </section>
      <div class="camera__sidebar">
        <div class="camera__feedback">
          <p id="camera-status" class="camera__status" role="status" aria-atomic="true">{{ statusText() }}</p>
          @if (state.photo() && previewReady()) {
            <div class="camera__recovery">
              <button class="text-btn" type="button" [disabled]="!captureReady() || photoPoses().length >= maxFaces"
                (click)="addLook()">+ Add look manually</button>
              @if (state.manualLooks().length) {
                <button class="chip" type="button" [attr.aria-pressed]="moveTogether()" [class.is-on]="moveTogether()"
                  (click)="moveTogether.set(!moveTogether())">Move together</button>
                <button class="text-btn" type="button" [disabled]="!captureReady()" (click)="removeLook()">Undo last addition</button>
              }
            </div>
          }
          <input
            #photoInput hidden type="file" accept="image/*" aria-label="Choose a photograph"
            [attr.aria-invalid]="uploadError() ? 'true' : null"
            aria-describedby="preview-upload-status"
            (change)="onFile($event)"
          />
          @if (cameraError() || canReplacePhoto()) {
            <div class="camera__recovery">
              <button #photoPicker class="btn btn--secondary" type="button" aria-describedby="camera-status preview-upload-status"
                [attr.aria-disabled]="readingPhoto() || null" (click)="!readingPhoto() && photoInput.click()">
                {{ cameraError() ? 'Choose a photo instead' : 'Replace photo' }}
              </button>
              @if (canRetryCamera()) {
                <button class="text-btn" type="button" [disabled]="readingPhoto()" (click)="retryCamera()">
                  Try camera again
                </button>
              }
            </div>
          } @else if (state.modelState() === 'error') {
            <div class="camera__recovery">
              <button class="btn btn--secondary" type="button" [disabled]="cameraChanging() || state.capturing() || state.countdown() !== null"
                (click)="retryTracking()">Retry tracking</button>
              <button class="text-btn" type="button" [disabled]="!captureReady()" (click)="generatePhoto(true)">
                Continue without decorations
              </button>
            </div>
          }
          <p id="preview-upload-status" class="inline-error" role="status">{{ uploadError() }}</p>
        </div>

        <section class="controls" aria-label="Festive controls">
          @if (state.photo()) {
            <div class="toggles photo-format" role="group" aria-label="Photo format">
              <button class="chip" type="button" [class.is-on]="photoFormat() === 'full'"
                [attr.aria-pressed]="photoFormat() === 'full'" (click)="state.photoFormat.set('full')">Full photo</button>
              <button class="chip" type="button" [class.is-on]="photoFormat() === 'avatar'"
                [attr.aria-pressed]="photoFormat() === 'avatar'" (click)="state.photoFormat.set('avatar')">Square avatar</button>
            </div>
            <button class="btn btn--primary" type="button" aria-describedby="camera-status"
              [disabled]="!canCapture()" (click)="generatePhoto()">Review photo</button>
          } @else {
            <div class="shutter-row">
              <button
                class="icon-btn"
                type="button"
                (click)="switchCamera()"
                aria-label="Switch camera"
                [disabled]="cameraError() !== null || cameraChanging() || state.capturing() || state.countdown() !== null"
              >
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M20 8a8 8 0 0 0-14-2M4 16a8 8 0 0 0 14 2" />
                  <path d="M20 3v5h-5M4 21v-5h5" />
                </svg>
              </button>
              <button
                [class.shutter]="state.countdown() === null"
                [class.btn]="state.countdown() !== null"
                [class.btn--secondary]="state.countdown() !== null"
                type="button"
                [attr.aria-label]="state.countdown() === null ? 'Take photo' : 'Cancel countdown'"
                aria-describedby="camera-status"
                [disabled]="state.countdown() === null && !canCapture()"
                (click)="state.countdown() === null ? generatePhoto() : cancelCountdown()"
              >
                @if (state.countdown() === null) {
                  <span class="shutter__disc"></span>
                } @else {
                  Cancel
                }
              </button>
              <label class="countdown-toggle">
                <input type="checkbox" [checked]="state.countdownEnabled()" (change)="setCountdown($event)" />
                <span>3s timer</span>
              </label>
            </div>
          }
        </section>
        <details class="camera__settings">
          <summary>
            <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4" />
            </svg>
            <span>Decoration settings</span>
            <svg class="action-icon camera__settings-chevron" viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div class="camera__settings-body">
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
            <h2 id="all-decorations">Adjust all decorations</h2>
            <div class="camera__adjustments" role="group" aria-labelledby="all-decorations">
              <div class="camera__adjustment">
                <label for="hat-angle">Hat angle</label>
                @if (canTiltHat()) {
                  <span aria-hidden="true">{{ state.hatAngle() }}°</span>
                } @else {
                  <span id="hat-angle-unavailable">No hat</span>
                }
                <input
                  #hatAngle
                  id="hat-angle"
                  type="range"
                  min="-30"
                  max="30"
                  [value]="state.hatAngle()"
                  [disabled]="!canTiltHat() || state.capturing()"
                  [attr.aria-valuetext]="state.hatAngle() + ' degrees'"
                  [attr.aria-describedby]="canTiltHat() ? null : 'hat-angle-unavailable'"
                  (input)="state.hatAngle.set(hatAngle.valueAsNumber)"
                />
              </div>
              <div class="camera__adjustment">
                <label for="accessory-size">Element size</label>
                <span aria-hidden="true">{{ state.accessorySize() }}%</span>
                <input
                  #accessorySize
                  id="accessory-size"
                  type="range"
                  min="70"
                  max="130"
                  step="5"
                  [value]="state.accessorySize()"
                  [disabled]="state.capturing()"
                  [attr.aria-valuetext]="state.accessorySize() + ' percent'"
                  (input)="state.accessorySize.set(accessorySize.valueAsNumber)"
                />
              </div>
            </div>
            <h2>Manual edits</h2>
            @if (decorationOptions().length) {
              <div class="manual-edits">
                <label for="manual-decoration">Decoration</label>
                <select #decoration id="manual-decoration"
                  (change)="selectDecoration(decoration.value)">
                  @for (option of decorationOptions(); track option.key) {
                    <option [value]="option.key" [selected]="option.key === selectedDecoration()">{{ option.label }}</option>
                  }
                </select>
                <div class="manual-edits__actions" role="group" aria-label="Move or resize selected decoration">
                  <button class="text-btn" type="button" aria-label="Move left" (click)="nudgeDecoration(-0.1, 0)">←</button>
                  <button class="text-btn" type="button" aria-label="Move up" (click)="nudgeDecoration(0, -0.1)">↑</button>
                  <button class="text-btn" type="button" aria-label="Move down" (click)="nudgeDecoration(0, 0.1)">↓</button>
                  <button class="text-btn" type="button" aria-label="Move right" (click)="nudgeDecoration(0.1, 0)">→</button>
                  <button class="text-btn" type="button" (click)="nudgeDecoration(0, 0, 0.9)">Smaller</button>
                  <button class="text-btn" type="button" (click)="nudgeDecoration(0, 0, 1.1)">Larger</button>
                </div>
              </div>
            } @else {
              <p>Once a decoration appears in the preview, you can select it here to edit it.</p>
            }
          </div>
        </details>
        <details class="context-help camera__help">
          @if (state.groupSelfie()) {
            <summary>Group selfie tips</summary>
            <p>
              Fit up to six faces in the frame. Try two rows, face the light and leave room for hats.
              Check the face count before taking the photo. If the preview is slow, choose a group photo from your device instead.
            </p>
          } @else {
            <summary>Tips for finding faces</summary>
            @if (state.photo()) {
              <p>Try a clear photo with people facing the camera in good light. Decorate up to 12 faces.
                Missed someone? Add a look manually and drag it into place. Turn off Move together to adjust individual pieces.
                You can also use the buttons in Decoration settings.</p>
            } @else {
              <p>Face the camera with the light in front of you. Keep your whole face and the top of your head in the frame.</p>
            }
          }
        </details>
      </div>
    </main>
    <dialog #lookPicker id="look-picker" class="look-picker" aria-labelledby="look-picker-title"
      (cancel)="$event.preventDefault(); navigation.back()"
      (click)="$event.target === lookPicker && navigation.back()">
      @if (lookPickerOpen()) {
        <div class="look-picker__panel">
          <header class="look-picker__header">
            <h2 id="look-picker-title">Choose a look</h2>
            <button class="text-btn text-btn--icon" type="button" autofocus (click)="navigation.back()">
              <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
              <span>Close</span>
            </button>
          </header>
          <app-look-options (chosen)="chooseLook($event)" />
        </div>
      }
    </dialog>
  `,
})
export class CameraScreen implements AfterViewInit, OnDestroy {
  readonly state = inject(AppState);
  readonly navigation = inject(AppNavigation);
  readonly cameraChanging = signal(false);
  readonly cameraStartup = signal<'requesting' | 'starting' | null>(null);
  readonly cameraError = signal<CameraProblem | null>(null);
  readonly previewReady = signal(false);
  readonly readingPhoto = signal(false);
  readonly uploadError = signal('');
  readonly lookPickerOpen = this.navigation.lookPickerOpen;
  readonly hasEdits = computed(() =>
    this.state.hatAngle() !== 0 || this.state.accessorySize() !== 100 || this.state.decorationEdits().size > 0 ||
    this.state.manualLooks().length > 0,
  );
  readonly decorationOptions = signal<readonly { key: string; label: string }[]>([]);
  private readonly selectedKey = signal('');
  readonly selectedDecoration = computed(() => {
    const options = this.decorationOptions();
    return options.find(({ key }) => key === this.selectedKey())?.key ?? options[0]?.key ?? '';
  });
  readonly selectionLabel = computed(() => {
    const key = this.selectedDecoration();
    if (this.editTogether(key)) return `Manual look ${-Number(key.split(':')[0])}`;
    return this.decorationOptions().find(option => option.key === key)?.label;
  });
  private readonly loadingLook = signal(false);
  readonly maxFaces = MAX_PHOTO_FACES;
  readonly moveTogether = signal(this.state.manualLooks().length > 0);
  private readonly detected = signal<readonly FacePose[]>([]);
  readonly photoPoses = computed(() => [...this.detected(), ...this.state.manualLooks().map(manualPose)]);
  private readonly selfieFaceCount = signal(0);
  private readonly previewMirrored = computed(() => this.state.photo() ? this.state.photoFlipped() : this.state.mirror());
  readonly isGroupPhoto = computed(() => this.photoPoses().length > 1);
  readonly photoFormat = computed(() => this.state.photoFormat() ?? (this.isGroupPhoto() ? 'full' : 'avatar'));
  readonly photoPreviewSize = computed(() => {
    const photo = this.state.photo();
    return photo && this.photoFormat() === 'full' ? fullPhotoSize(photo, 720) : null;
  });
  private readonly previewAvailable = computed(
    () =>
      this.previewReady() &&
      !this.cameraChanging() &&
      !this.cameraError() &&
      !this.state.capturing() &&
      this.state.countdown() === null,
  );
  readonly captureReady = computed(() => this.previewAvailable() && !this.readingPhoto() && !this.loadingLook());
  readonly canCapture = computed(() => this.captureReady() &&
    (this.state.modelState() !== 'error' || this.state.manualLooks().length > 0));
  readonly canReplacePhoto = computed(() =>
    this.state.photo() !== null && this.previewAvailable() && this.state.modelState() === 'ready' && !this.state.hasFace(),
  );
  readonly canRetryCamera = computed(() => {
    const error = this.cameraError();
    return error === 'busy' || error === 'unknown' || error === 'stopped';
  });
  readonly character = computed(() => CHARACTERS.find(({ id }) => id === this.state.character()));
  private readonly baseSpecs = computed(() => {
    const specs = activeAccessories(this.state.character(), this.state.toggles());
    return this.isGroupPhoto() || this.state.groupSelfie()
      ? specs.filter((spec) => spec.scaleBasis !== 'shoulderWidth')
      : specs;
  });
  readonly canTiltHat = computed(() => this.baseSpecs().some((spec) => spec.adjustableAngle));
  private readonly specs = computed(() => {
    const specs = this.baseSpecs();
    const scale = this.state.accessorySize() / 100;
    // Canvas mirroring reverses rotation. Keep positive values clockwise in the preview.
    const angle = (this.state.hatAngle() * Math.PI / 180) * (this.previewMirrored() ? -1 : 1);
    if (scale === 1 && angle === 0) return specs;
    return specs.map((spec) => ({
      ...spec,
      adjustment: { scale, angle: spec.adjustableAngle ? angle : 0 },
    }));
  });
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
  readonly headingRef = viewChild<ElementRef<HTMLHeadingElement>>('heading');
  readonly photoPickerRef = viewChild<ElementRef<HTMLButtonElement>>('photoPicker');
  private readonly lookPickerRef = viewChild.required<ElementRef<HTMLDialogElement>>('lookPicker');
  private readonly lookTriggerRef = viewChild.required<ElementRef<HTMLButtonElement>>('lookTrigger');

  private readonly camera = inject(CameraService);
  private readonly tracker = inject(FaceTracker);
  private readonly capture = inject(CaptureService);

  private raf = 0;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | undefined;
  private disposed = false;
  private readonly previewPrepared = signal(false);
  private readonly findingFaces = signal(false);
  private readonly photoBodyPose = signal<BodyPose | null>(null);
  private readonly images: ImageCache = new Map();
  private lookRequest = 0;
  private overlayCtx: CanvasRenderingContext2D | null = null;
  private readonly reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private animationTimeMs = 0;
  private lastAnimationFrame: number | null = null;
  private avatarCrop: CropTransform | null = null;
  private previewScene: PreviewScene | null = null;
  private decorationGesture: DecorationGesture | null = null;
  private readonly onVisibility = (): void => this.handleVisibility();

  constructor() {
    afterRenderEffect(() => {
      const dialog = this.lookPickerRef().nativeElement;
      if (this.lookPickerOpen() && !dialog.open) dialog.showModal();
      else if (!this.lookPickerOpen() && dialog.open) {
        dialog.close();
        this.lookTriggerRef().nativeElement.focus({ preventScroll: true });
      }
    });

    afterRenderEffect(() => {
      const photo = this.state.photo();
      const ctx = this.overlayCtx;
      if (!photo || !ctx) return;
      const prepared = this.previewPrepared();
      this.drawSelectedPhoto(ctx, photo, prepared ? this.photoPoses() : []);
      this.previewReady.set(prepared);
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
    if (this.state.capturing()) return 'Preparing your photo…';
    if (this.readingPhoto()) return 'Opening your photo…';
    if (this.cameraStartup() === 'requesting') return 'Waiting for camera permission…';
    if (this.cameraStartup() === 'starting') return 'Starting the camera…';
    const cameraError = this.cameraError();
    if (cameraError) return CAMERA_MESSAGES[cameraError];
    if (this.loadingLook()) return 'Loading your look…';
    const modelState = this.state.modelState();
    if (modelState === 'loading') return 'Loading face tracking…';
    if (modelState === 'ready' && this.findingFaces() && !this.previewReady()) return 'Finding faces…';
    const notice = this.state.notice();
    if (notice) return notice;
    if (this.state.manualLooks().length && this.previewReady()) {
      return `${this.detected().length} detected · ${this.state.manualLooks().length} added manually. ${
        this.moveTogether() ? 'Turn off Move together to drag individual pieces.' : 'Drag any decoration to adjust it.'}`;
    }
    if (modelState === 'error') {
      return 'We couldn’t track faces. Retry tracking or continue without decorations.';
    }
    if (!this.previewReady()) return 'Getting your preview ready…';
    if (this.isGroupPhoto()) {
      const count = this.photoPoses().length;
      return this.photoFormat() === 'full'
        ? `${count} faces found. The whole photo will be saved.`
        : `${count} faces found. The square crop will be saved.`;
    }
    if (this.state.groupSelfie()) {
      const count = this.selfieFaceCount();
      if (count === 0) return 'No faces in frame. Move into the light so everyone can be seen.';
      if (count === 1) return '1 face in frame. Make room for everyone.';
      return `${count} faces in frame. The whole photo will be saved.`;
    }
    if (this.state.hasFace()) return this.character()?.photoLine ?? 'Looking tree-mendous. Pick your festive look!';
    return this.state.photo()
      ? 'No face found. Add a look manually or replace the photo.'
      : 'No face found. Move into the light or take a photo without decorations.';
  }

  toggleLabel(id: ToggleId): string {
    return TOGGLE_LABELS[id];
  }

  async chooseLook(id: CharacterId): Promise<void> {
    this.navigation.back();
    const request = ++this.lookRequest;
    this.loadingLook.set(id !== this.state.character());
    if (!this.loadingLook()) return;
    await this.loadLookImages(id);
    if (this.disposed || request !== this.lookRequest) return;
    this.state.clearNotice();
    this.animationTimeMs = 0;
    this.lastAnimationFrame = null;
    this.state.setCharacter(id);
    this.loadingLook.set(false);
    if (this.state.photo() && this.previewPrepared()) {
      if (this.animated() && !this.raf) this.loop();
      if (!this.animated()) {
        cancelAnimationFrame(this.raf);
        this.raf = 0;
      }
    }
    if (this.availableToggles().includes('outfit') && this.state.toggles().outfit) {
      void this.enableOutfitTracking();
    }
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

  flipPhoto(): void {
    const flipped = !this.state.photoFlipped();
    this.state.photoFlipped.set(flipped);
    this.state.announce(flipped ? 'Photo flipped' : 'Original photo orientation');
  }

  addLook(): void {
    const photo = this.state.photo();
    if (!photo || !this.captureReady() || this.photoPoses().length >= this.maxFaces) return;
    const trackId = -1 - this.state.manualLooks().length;
    const edge = Math.min(photo.naturalWidth, photo.naturalHeight);
    this.state.photoFormat.set('full');
    const width = Math.min(edge * .3, this.photoPoses()[0]?.faceWidth ?? edge * .3);
    this.state.manualLooks.update(looks => [...looks, {
      x: photo.naturalWidth / 2, y: photo.naturalHeight / 2,
      width, trackId,
    }]);
    this.moveTogether.set(true);
    this.selectedKey.set(`${trackId}:${this.specs()[0]?.id}`);
    this.overlayRef()?.nativeElement.scrollIntoView({ block: 'nearest' });
  }

  removeLook(): void {
    const last = this.state.manualLooks().at(-1);
    if (!last) return;
    this.decorationGesture = null;
    this.state.manualLooks.update(looks => looks.slice(0, -1));
    this.state.decorationEdits.update(edits => new Map([...edits].filter(([key]) => !key.startsWith(`${last.trackId}:`))));
    if (!this.state.manualLooks().length) this.moveTogether.set(false);
  }

  private editTogether(key: string): boolean {
    return this.moveTogether() && key.startsWith('-');
  }

  private applyEdit(key: string, edit: ReturnType<typeof adjustDecoration>): void {
    const photo = this.state.photo();
    if (!photo || !this.editTogether(key)) {
      this.state.setDecorationEdit(key, edit);
      return;
    }
    const edge = Math.min(photo.naturalWidth, photo.naturalHeight);
    this.state.manualLooks.update(looks => looks.map(look => key.startsWith(`${look.trackId}:`) ? {
      ...look,
      x: Math.max(0, Math.min(photo.naturalWidth, look.x + edit.offset.x * look.width)),
      y: Math.max(0, Math.min(photo.naturalHeight, look.y + edit.offset.y * look.width)),
      width: Math.max(edge * .025, Math.min(edge, look.width * edit.scale)),
    } : look));
  }

  private decorationAt(event: MouseEvent) {
    const scene = this.previewScene;
    if (!scene) return;
    const { point, displayScale } = canvasPoint(event.currentTarget as HTMLCanvasElement,
      { x: event.clientX, y: event.clientY });
    const item = hitDecoration(scene, point, this.images, displayScale);
    if (item) return { item, displayScale, scene };
    return;
  }

  pinchDecoration(event: WheelEvent): void {
    // Chromium reports trackpad pinch as Ctrl+wheel. Leave page scrolling alone.
    if (!event.ctrlKey || this.state.capturing() || !event.cancelable) return;
    const hit = this.decorationAt(event);
    if (!hit) return;
    event.preventDefault();
    this.selectedKey.set(hit.item.editKey);
    this.nudgeDecoration(0, 0, Math.exp(-event.deltaY * .01));
  }

  startDecorationEdit(event: PointerEvent): void {
    if (event.button !== 0 || this.state.capturing()) return;
    const canvas = event.currentTarget as HTMLCanvasElement;
    const client = { x: event.clientX, y: event.clientY };
    if (!this.decorationGesture) {
      const hit = this.decorationAt(event);
      if (!hit) return;
      const { item, displayScale, scene } = hit;
      canvas.style.cursor = 'grabbing';
      this.selectedKey.set(item.editKey);
      this.decorationGesture = new DecorationGesture(
        item.editKey, item.faceWidth * scene.transform.scale * displayScale, item.faceRoll, scene.viewport.mirror,
      );
    }
    if (this.decorationGesture.add(event.pointerId, client)) canvas.setPointerCapture(event.pointerId);
  }

  moveDecoration(event: PointerEvent): void {
    const gesture = this.decorationGesture;
    if (this.state.capturing()) return;
    if (!gesture) {
      if (event.pointerType === 'mouse') {
        (event.currentTarget as HTMLCanvasElement).style.cursor = this.decorationAt(event) ? 'grab' : '';
      }
      return;
    }
    const edit = gesture.move(
      event.pointerId, { x: event.clientX, y: event.clientY },
      this.editTogether(gesture.key) ? undefined : this.state.decorationEdits().get(gesture.key),
    );
    if (edit) this.applyEdit(gesture.key, edit);
  }

  finishDecorationEdit(event: PointerEvent): void {
    if (this.decorationGesture?.remove(event.pointerId)) {
      this.decorationGesture = null;
      (event.currentTarget as HTMLCanvasElement).style.cursor = '';
    }
  }

  selectDecoration(key: string): void {
    this.selectedKey.set(key);
  }

  nudgeDecoration(x: number, y: number, sizeRatio = 1): void {
    const scene = this.previewScene;
    const item = scene?.items.find(({ editKey }) => editKey === this.selectedDecoration());
    if (!scene || !item || this.state.capturing()) return;
    const edit = this.editTogether(item.editKey) ? undefined : this.state.decorationEdits().get(item.editKey);
    this.applyEdit(item.editKey, adjustDecoration(edit, { x, y }, sizeRatio, item.faceRoll, scene.viewport.mirror));
  }

  resetEdits(): void {
    this.moveTogether.set(false);
    this.decorationGesture = null;
    this.state.resetEdits();
    this.lookTriggerRef().nativeElement.focus({ preventScroll: true });
    this.state.announce('Decoration edits reset');
  }

  setCountdown(event: Event): void {
    const enabled = (event.target as HTMLInputElement).checked;
    this.state.setCountdownEnabled(enabled);
    this.state.announce(enabled ? 'Countdown on' : 'Countdown off');
  }

  switchCamera(): void {
    if (
      this.state.photo() ||
      this.cameraError() ||
      this.cameraChanging() ||
      this.state.capturing() ||
      this.state.countdown() !== null
    ) return;
    void this.openCamera(true);
  }

  async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.readingPhoto() || (!this.cameraError() && !this.canReplacePhoto())) return;

    this.readingPhoto.set(true);
    this.uploadError.set('');
    const image = await decodePhoto(file).catch(() => null);
    if (this.disposed || this.state.screen() !== 'camera') return;
    this.readingPhoto.set(false);
    if (!image) {
      this.uploadError.set(UNREADABLE_PHOTO);
      if (document.activeElement === document.body) {
        this.photoPickerRef()?.nativeElement.focus({ preventScroll: true });
      }
      return;
    }
    this.headingRef()?.nativeElement.focus({ preventScroll: true });
    this.camera.stop();
    const video = this.videoRef()?.nativeElement;
    if (video) video.srcObject = null;
    this.cameraError.set(null);
    this.state.clearNotice();
    this.state.groupSelfie.set(false);
    this.state.decorationEdits.set(new Map());
    this.state.manualLooks.set([]);
    this.moveTogether.set(false);
    this.state.photo.set(image);
    this.tracker.reset();
    await this.preparePreview();
  }

  retryCamera(): void {
    if (!this.canRetryCamera() || this.readingPhoto()) return;
    this.headingRef()?.nativeElement.focus({ preventScroll: true });
    void this.openCamera(false);
  }

  retryTracking(): void {
    if (this.state.modelState() !== 'error' || this.cameraChanging() ||
        this.state.countdown() !== null || this.state.capturing()) return;
    this.headingRef()?.nativeElement.focus({ preventScroll: true });
    this.state.clearNotice();
    void this.preparePreview();
  }

  generatePhoto(withoutDecorations = false): void {
    if (withoutDecorations ? !this.captureReady() : !this.canCapture()) return;
    if (!this.state.photo() && this.state.countdownEnabled()) {
      this.state.countdown.set(3);
      this.state.announce('3');
      this.countdownTimer = setInterval(() => {
        const value = (this.state.countdown() ?? 1) - 1;
        if (value <= 0) {
          this.clearCountdown();
          void this.captureNow(withoutDecorations);
        } else {
          this.state.countdown.set(value);
          this.state.announce(String(value));
        }
      }, 1000);
      return;
    }
    void this.captureNow(withoutDecorations);
  }

  cancelCountdown(): void {
    this.clearCountdown();
    this.state.announce('Countdown cancelled');
  }

  private clearCountdown(): void {
    if (this.countdownTimer !== null) clearInterval(this.countdownTimer);
    this.countdownTimer = null;
    this.state.countdown.set(null);
  }

  private async begin(): Promise<void> {
    const overlay = this.overlayRef()?.nativeElement;
    if (overlay) this.overlayCtx = overlay.getContext('2d');

    if (this.state.photo()) await this.preparePreview();
    else await this.openCamera(false);
  }

  private async preparePreview(): Promise<void> {
    this.previewReady.set(false);
    this.previewPrepared.set(false);
    this.findingFaces.set(false);
    this.avatarCrop = null;
    this.photoBodyPose.set(null);
    this.lastAnimationFrame = null;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    const image = this.state.photo();
    if (!image) this.clearOverlay();
    await Promise.all([
      this.tracker.load(image ? 'IMAGE' : 'VIDEO', this.state.groupSelfie()),
      this.loadLookImages(this.state.character()),
    ]);
    if (this.disposed) return;
    if (this.state.modelState() === 'ready') {
      this.findingFaces.set(true);
      // Give the browser a paint before the first synchronous inference.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (this.disposed) return;
    }
    const detected = image ? await this.tracker.detectPhoto(image) : [];
    if (this.disposed) return;
    this.detected.set(detected.slice(0, this.maxFaces - this.state.manualLooks().length));
    if (image && !detected.length && this.state.modelState() === 'ready') count('no_face');
    this.previewPrepared.set(true);
    if (!image || this.animated()) this.loop();
  }

  private async loadLookImages(id: CharacterId): Promise<void> {
    const assets = assetsForCharacter(id).filter((asset) => !this.images.has(asset));
    for (const [asset, image] of await loadImages(assets)) this.images.set(asset, image);
  }

  private loop = (): void => {
    if (this.disposed || document.hidden) return;
    this.raf = requestAnimationFrame(this.loop);
    const ctx = this.overlayCtx;
    const overlay = this.overlayRef()?.nativeElement;
    if (!ctx || !overlay) return;

    const now = performance.now();
    const image = this.state.photo();
    if (!this.previewPrepared()) return;

    const animate = this.animated() && !this.reducedMotion.matches;
    if (!animate) this.lastAnimationFrame = null;
    if (image) {
      if (!animate || now - (this.lastAnimationFrame ?? 0) < 33) return;
      this.advanceAnimation(now);
      this.drawSelectedPhoto(ctx, image, this.photoPoses());
      return;
    }
    const video = this.videoRef()?.nativeElement;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
    const { videoWidth: sourceWidth, videoHeight: sourceHeight } = video;
    const specs = this.specs();
    const edits = this.state.decorationEdits();
    if (animate) this.advanceAnimation(now);
    if (this.state.groupSelfie()) {
      const poses = this.tracker.detectGroup(video, now);
      this.selfieFaceCount.set(poses.length);
      const scene = drawFullPhoto(ctx, video, poses, specs, this.images, {
        width: overlay.width,
        height: overlay.height,
        mirror: this.state.mirror(),
      }, this.animationTimeMs, null, edits);
      this.rememberScene(scene);
      this.previewReady.set(true);
      return;
    }

    const pose = this.tracker.detect(video, sourceWidth, sourceHeight, now);
    const wantsOutfit =
      this.state.toggles().outfit &&
      (this.state.character() === 'santa' ||
        this.state.character() === 'subtle' ||
        this.state.character() === 'elf');
    const bodyPose = wantsOutfit && pose
      ? this.tracker.detectBody(video, sourceWidth, sourceHeight, now)
      : null;

    const lost = this.tracker.lostForMs(now);
    const opacity = lost < 300 ? 1 : lost < 1200 ? 1 - ((lost - 300) / 900) * 0.65 : 0;
    const placed = pose
      ? placeSceneAccessories(pose, specs, this.images, opacity, bodyPose, this.animationTimeMs)
      : [];
    if (pose) this.avatarCrop = avatarFraming(placed, overlay.width);
    else if (lost >= 350) this.avatarCrop = null;
    const transform = this.avatarCrop ??
      buildCoverTransform(sourceWidth, sourceHeight, overlay.width, overlay.height);
    const scene = drawScene(ctx, video, placed, this.images, transform, {
      width: overlay.width,
      height: overlay.height,
      mirror: this.previewMirrored(),
      matte: this.avatarCrop !== null,
    }, this.animationTimeMs, edits);
    this.rememberScene(scene);
    applyGrain(ctx, overlay.width, overlay.height, 0.16);
    this.previewReady.set(true);
  };

  private drawSelectedPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, poses: readonly FacePose[]): void {
    const { width, height } = ctx.canvas;
    const viewport = { width, height, mirror: this.previewMirrored() };
    const drawPhoto = this.photoFormat() === 'full' ? drawFullPhoto : drawAvatarPhoto;
    const scene = drawPhoto(ctx, photo, poses, this.specs(), this.images, viewport, this.animationTimeMs,
      this.photoBodyPose(), this.state.decorationEdits());
    this.rememberScene(scene);
  }

  private rememberScene(scene: PreviewScene): void {
    this.previewScene = scene;
    const current = untracked(this.decorationOptions);
    const items = scene.items;
    if (current.length === items.length && current.every(({ key }, index) => key === items[index].editKey)) return;
    const faces = [...new Set(items.map(({ trackId }) => trackId))].filter(id => id >= 0).sort((a, b) => a - b);
    this.decorationOptions.set(items.map(({ id, editKey, trackId }) => {
      const name = id.replaceAll('-', ' ');
      const label = trackId < 0 ? `${name} — Manual ${-trackId}` :
        faces.length > 1 ? `${name} — Face ${faces.indexOf(trackId) + 1}` : name;
      return { key: editKey, label };
    }));
  }

  private clearOverlay(): void {
    this.previewScene = null;
    this.decorationGesture = null;
    this.decorationOptions.set([]);
    const ctx = this.overlayCtx;
    if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  private async openCamera(switching: boolean): Promise<void> {
    // A new group stream has no reliable association with the previous faces.
    if (this.state.groupSelfie() && this.state.decorationEdits().size) {
      this.state.decorationEdits.set(new Map());
    }
    this.cameraChanging.set(true);
    this.cameraStartup.set(switching ? 'starting' : 'requesting');
    this.previewReady.set(false);
    this.findingFaces.set(false);
    this.selfieFaceCount.set(0);
    this.cameraError.set(null);
    this.uploadError.set('');
    this.state.clearNotice();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.clearOverlay();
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
      this.cameraStartup.set('starting');
      await this.camera.attach(video);
    } catch (error) {
      if (!this.disposed) {
        this.camera.stop();
        this.cameraStartup.set(null);
        this.cameraChanging.set(false);
        this.cameraError.set(classifyCameraError(error));
        if (this.cameraError() === 'denied') count('permission_denied');
      }
      return;
    }
    if (this.disposed) return;
    this.cameraStartup.set(null);
    if (this.previewPrepared()) this.loop();
    else await this.preparePreview();
    this.cameraChanging.set(false);
  }

  private async captureNow(withoutDecorations: boolean): Promise<void> {
    if (!withoutDecorations && this.state.modelState() === 'error' && !this.state.manualLooks().length) return;
    const video = this.videoRef()?.nativeElement;
    const photo = this.state.photo();
    const source =
      photo ??
      (video && video.readyState >= 2 && this.camera.active ? video : null);
    if (!source) {
      this.previewReady.set(false);
      this.cameraError.set('stopped');
      return;
    }

    this.state.capturing.set(true);
    if (!photo) {
      this.state.flash.set(true);
      this.flashTimer = setTimeout(() => this.state.flash.set(false), 160);
    }

    try {
      const mirror = this.previewMirrored();
      const specs = withoutDecorations ? [] : this.specs();
      const edits = this.state.decorationEdits();
      let result;
      if (source instanceof HTMLImageElement) {
        const poses = withoutDecorations ? [] : this.photoPoses();
        const bodyPose = this.photoBodyPose();
        result = this.photoFormat() === 'full'
          ? await this.capture.captureFullPhoto(source, poses, specs, this.images, mirror, this.animationTimeMs, bodyPose, edits)
          : await this.capture.captureAvatarPhoto(source, poses, specs, this.images, mirror, this.animationTimeMs, bodyPose, edits);
      } else if (this.state.groupSelfie()) {
        result = await this.captureGroupSelfie(source, specs, mirror, withoutDecorations, edits);
      } else {
        const pose = !withoutDecorations && this.state.hasFace() ? this.tracker.currentPose : null;
        if (!withoutDecorations && !pose) count('no_face');
        result = await this.capture.capture(
          source, pose, pose ? specs : [], this.images, mirror, this.tracker.currentBodyPose, 1080, this.animationTimeMs, edits,
        );
      }
      if (!result) return;
      if (this.disposed || this.state.screen() !== 'camera') {
        URL.revokeObjectURL(result.jpegUrl);
        return;
      }
      this.camera.stop();
      this.state.resetResult();
      this.state.resultBlob.set(result.blob);
      this.state.resultUrl.set(result.jpegUrl);
      this.state.avatarUrl.set(result.avatarUrl);
      count('generated');
      this.state.notice.set(null);
      this.state.announce(photo ? 'Photo ready to save' : 'Photograph taken');
      this.navigation.show('results');
    } catch (error) {
      if (this.disposed) return;
      console.error('Capture failed', error);
      this.state.notice.set('We couldn’t prepare your photo. Try again.');
    } finally {
      if (!this.disposed) this.state.capturing.set(false);
    }
  }

  private captureGroupSelfie(
    video: HTMLVideoElement,
    specs: ReturnType<typeof activeAccessories>,
    mirror: boolean,
    withoutDecorations: boolean,
    edits: DecorationEdits,
  ) {
    // Detect on the same frame that is exported, including after a countdown.
    const frame = document.createElement('canvas');
    frame.width = video.videoWidth;
    frame.height = video.videoHeight;
    const ctx = frame.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(video, 0, 0);
    const poses = withoutDecorations ? [] : this.tracker.detectGroupCapture(frame, performance.now());
    if (!withoutDecorations && this.state.modelState() === 'error') return null;
    if (!withoutDecorations && !poses.length) count('no_face');
    return this.capture.captureFullPhoto(frame, poses, specs, this.images, mirror, this.animationTimeMs, null, edits);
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
    } else if ((!this.state.photo() || this.animated()) &&
        !this.cameraChanging() && this.previewPrepared() && this.raf === 0) {
      this.loop();
    }
  }

  private async enableOutfitTracking(): Promise<void> {
    await this.tracker.loadBody();
    const photo = this.state.photo();
    if (this.disposed || !photo) return;
    this.photoBodyPose.set(this.tracker.detectBody(
      photo,
      photo.naturalWidth,
      photo.naturalHeight,
      performance.now(),
    ));
  }
}
