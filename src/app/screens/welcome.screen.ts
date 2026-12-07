import { Component, DestroyRef, inject, signal } from '@angular/core';
import { AppState } from '../core/app-state.service';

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

      <h1 tabindex="-1">Give your profile picture a little Christmas spirit.</h1>
      <p class="lede">
        Turn yourself into Santa, Rudolph or a Christmas elf in seconds.
        Decorate up to six faces in a group photo. Your photos stay on your device.
      </p>

      <div class="welcome__actions">
        <button class="btn btn--primary" type="button" (click)="start()">Santify me!</button>
        <button class="btn btn--secondary" type="button" (click)="start(true)">
          Group selfie (2–3 people)
        </button>
        <button class="btn btn--secondary" type="button" aria-describedby="upload-status" (click)="fileInput.click()">
          Upload a photo
        </button>
        <input
          #fileInput
          hidden
          type="file"
          accept="image/*"
          aria-label="Upload a photograph"
          (change)="onFile($event)"
        />
      </div>
      <p id="upload-status" class="welcome__upload-status" role="status">{{ uploadError() }}</p>

      <p class="privacy-note">
        <span class="privacy-note__star" aria-hidden="true">✦</span>
        Your face stays on your device. Even Santa doesn’t get a copy.
      </p>
      <p class="tagline">Less corporate. More Christmas.</p>
    </main>
  `,
})
export class WelcomeScreen {
  readonly state = inject(AppState);
  readonly uploadError = signal('');
  private readonly destroyRef = inject(DestroyRef);

  start(groupSelfie = false): void {
    this.state.clearNotice();
    this.state.groupSelfie.set(groupSelfie);
    this.state.photo.set(null);
    this.state.screen.set('character');
  }

  onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    void this.loadPhoto(file);
  }

  private async loadPhoto(file: File): Promise<void> {
    this.uploadError.set('');
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.src = url;
    try {
      await image.decode();
      if (this.destroyRef.destroyed) return;
      this.state.clearNotice();
      this.state.groupSelfie.set(false);
      this.state.photo.set(image);
      this.state.screen.set('character');
    } catch {
      this.uploadError.set('That photo could not be opened. Try another image.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}
