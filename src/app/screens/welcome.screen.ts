import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CHARACTERS } from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { AppNavigation } from '../core/app-navigation.service';
import { decodePhoto, UNREADABLE_PHOTO } from '../core/photo-file';

@Component({
  selector: 'app-welcome',
  template: `
    <main class="screen welcome">
      <img
        class="welcome__logo"
        src="art/wordmark.svg"
        alt="Santify Me!"
        width="366"
        height="208"
      />

      <h1 tabindex="-1">Give your profile picture a little Christmas spirit.</h1>

      <div class="welcome__actions">
        <button class="btn btn--primary" type="button" (click)="start()">Santify me!</button>
        <button class="btn btn--secondary" type="button" aria-describedby="upload-status" (click)="fileInput.click()">
          Upload a photo
        </button>
        <button class="btn btn--secondary" type="button" (click)="start('group')">
          Group selfie (2–3 people)
        </button>
        @if (lastLook(); as look) {
          <button class="text-btn welcome__repeat" type="button" (click)="start('last-look')">
            Take a selfie as {{ look.label }}
          </button>
        }
        <input
          #fileInput
          hidden
          type="file"
          accept="image/*"
          aria-label="Upload a photograph"
          [attr.aria-invalid]="uploadError() ? 'true' : null"
          aria-describedby="upload-status"
          (change)="onFile($event)"
        />
      </div>
      <p id="upload-status" class="inline-error" role="status">{{ uploadError() }}</p>

      <p class="lede">
        Turn yourself into Santa, Rudolph or a Christmas elf in seconds.
        Decorate up to six faces in a group photo.
      </p>
      <p class="privacy-note">
        <span class="privacy-note__star" aria-hidden="true">✦</span>
        Your face stays on your device. Even Santa doesn’t get a copy.
      </p>
      <details class="context-help welcome__help">
        <summary>Why does Santify Me need camera access?</summary>
        <p>
          Allow camera access when prompted to see decorations on the live preview before you take a selfie.
          You can also use <strong>Upload a photo</strong> without allowing camera access.
        </p>
      </details>

      <div class="welcome__stage">
        <img class="welcome__star welcome__star--one" src="art/star.svg" alt="" aria-hidden="true" />
        <img class="welcome__star welcome__star--two" src="art/snowflake.svg" alt="" aria-hidden="true" />
        <img
          class="welcome__santa"
          src="art/santa-waving.svg"
          alt=""
          aria-hidden="true"
          width="400"
          height="440"
        />
      </div>
      <p class="tagline">Less corporate. More Christmas.</p>
    </main>
  `,
})
export class WelcomeScreen {
  readonly state = inject(AppState);
  readonly uploadError = signal('');
  readonly lastLook = computed(() => CHARACTERS.find(({ id }) => id === this.state.lastChosenCharacter()));
  private readonly destroyRef = inject(DestroyRef);
  private readonly navigation = inject(AppNavigation);
  private uploadRequest = 0;

  start(mode: 'solo' | 'group' | 'last-look' = 'solo'): void {
    this.uploadRequest++;
    this.state.clearNotice();
    this.state.groupSelfie.set(mode === 'group');
    this.state.selectPhoto(null);
    this.navigation.show(mode === 'last-look' && this.lastLook() ? 'camera' : 'character');
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void this.loadPhoto(file);
  }

  private async loadPhoto(file: File): Promise<void> {
    const request = ++this.uploadRequest;
    this.uploadError.set('');
    try {
      const image = await decodePhoto(file);
      if (this.destroyRef.destroyed || request !== this.uploadRequest) return;
      this.state.clearNotice();
      this.state.groupSelfie.set(false);
      this.state.selectPhoto(image);
      this.navigation.show('character');
    } catch {
      if (!this.destroyRef.destroyed && request === this.uploadRequest) {
        this.uploadError.set(UNREADABLE_PHOTO);
      }
    }
  }
}
