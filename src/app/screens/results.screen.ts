import { Component, computed, inject } from '@angular/core';
import { CHARACTERS } from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { CaptureService } from '../core/capture.service';

@Component({
  selector: 'app-results',
  template: `
    <main class="screen results">
      <header class="results__header">
        <img src="art/wordmark.svg" alt="Santify Me!" width="366" height="208" />
      </header>

      <div class="results__stage">
        <img class="results__santa" src="art/santa-thumbs-up.svg" alt="" aria-hidden="true" />
        <img
          class="results__sparkle"
          src="art/sparkle.svg"
          alt=""
          aria-hidden="true"
        />
      </div>

      <h1 tabindex="-1">Well, aren’t you looking festive!</h1>
      <p class="lede">{{ photoLine() }}</p>

      @if (state.resultUrl()) {
        <div class="results__photos">
          @if (state.avatarUrl(); as avatar) {
            <div class="results__photo results__square">
              <img [src]="state.resultUrl()" alt="Your square festive profile picture" width="1080" height="1080" />
            </div>
            <div class="results__avatar">
              <img [src]="avatar" alt="Circular preview of your festive avatar" width="360" height="360" />
              <span>Profile picture preview</span>
            </div>
          } @else {
            <div class="results__photo results__group">
              <img [src]="state.resultUrl()" alt="Your festive group photo" />
            </div>
          }
        </div>
      }

      <div class="results__actions">
        <button class="btn btn--primary" type="button" (click)="download()">Download image</button>
        <button class="btn btn--secondary" type="button" (click)="share()">Share</button>
        <button class="text-btn" type="button" (click)="retake()">
          {{ uploadedGroupResult() ? 'Choose another photo' : 'Retake' }}
        </button>
      </div>

      <p class="privacy-note">
        100% festive. 0% uploaded. Your face stays on your device.
      </p>
    </main>
  `,
})
export class ResultsScreen {
  readonly state = inject(AppState);
  readonly photoLine = computed(() =>
    CHARACTERS.find(({ id }) => id === this.state.character())?.photoLine ??
    'That’s a cracking Christmas look. Your colleagues aren’t ready for this.',
  );
  private readonly captureService = inject(CaptureService);

  download(): void {
    const blob = this.state.resultBlob();
    if (!blob) return;
    this.captureService.download(blob);
    this.state.announce('Download started');
  }

  async share(): Promise<void> {
    const blob = this.state.resultBlob();
    if (!blob) return;
    const outcome = await this.captureService.share(blob);
    if (outcome === 'shared') this.state.announce('Shared successfully');
    else if (outcome === 'download') this.state.announce('Sharing unavailable — your image was downloaded');
  }

  uploadedGroupResult(): boolean {
    return this.state.photo() !== null && this.state.resultUrl() !== null && this.state.avatarUrl() === null;
  }

  retake(): void {
    const choosePhoto = this.uploadedGroupResult();
    this.state.resetResult();
    this.state.photo.set(null);
    this.state.notice.set(null);
    this.state.screen.set(choosePhoto ? 'welcome' : 'camera');
  }
}
