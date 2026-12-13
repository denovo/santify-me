import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { CHARACTERS } from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { AppNavigation } from '../core/app-navigation.service';
import { CaptureService } from '../core/capture.service';
import { APP_URL } from '../core/app-config';
import { count } from '../core/events';

@Component({
  selector: 'app-results',
  template: `
    <main class="screen results">
      <h1 tabindex="-1">Well, aren’t you looking festive!</h1>

      @if (state.resultUrl()) {
        <div class="results__photos">
          @if (state.avatarUrl(); as avatar) {
            <div class="results__photo results__square">
              <img [src]="state.resultUrl()" alt="Your square festive profile picture" width="1080" height="1080" />
            </div>
            <div class="results__avatar">
              <img [src]="avatar" alt="Circular preview of your festive avatar" width="360" height="360" />
              <span>Circle preview · Saves as a 1080 × 1080 JPEG</span>
            </div>
          } @else {
            <div class="results__photo results__group">
              <img [src]="state.resultUrl()" [alt]="state.photo() ? 'Your full festive photo' : 'Your festive group photo'" />
            </div>
          }
        </div>
      }

      <div class="results__actions">
        <button class="btn btn--primary" type="button" (click)="download()">
          {{ shareError() ? 'Download instead' : 'Download photo' }}
        </button>
        <button class="btn btn--secondary" type="button" aria-describedby="share-status"
          [attr.aria-disabled]="sharing() || null" (click)="share()">Share photo</button>
        <button class="text-btn text-btn--icon" type="button" (click)="navigation.back()">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true">
            @if (state.photo()) {
              <path d="M20 12H5m6-6-6 6 6 6" />
            } @else {
              <path d="M4 6v5h5m-5 0a8 8 0 1 1 2 7" />
            }
          </svg>
          <span>{{ state.photo() ? 'Back to edit' : 'Retake' }}</span>
        </button>
      </div>
      <p id="share-status" class="inline-error" role="status">{{ shareError() }}</p>
      <div class="results__website">
        <button class="text-btn" type="button" [attr.aria-disabled]="sharing() || null"
          (click)="shareWebsite()">Share website</button>
        <p role="status">{{ websiteStatus() }}</p>
      </div>

      <details class="context-help results__help">
        <summary>Help with downloading and sharing</summary>
        <p>
          After tapping <strong>Download photo</strong>, check your browser’s downloads for
          <strong>santa-ify-me.jpg</strong>.
        </p>
        <p>
          <strong>Share photo</strong> opens your device’s sharing options when supported.
          If sharing is unavailable, use <strong>Download instead</strong> to save a copy.
        </p>
      </details>

      <p class="lede">{{ photoLine() }}</p>
      <p class="privacy-note">
        100% festive. 0% uploaded. Your face stays on your device.
      </p>
      <div class="results__stage">
        <img class="results__logo" src="art/wordmark.svg" alt="Santify Me!" width="366" height="208" />
        <img class="results__santa" src="art/santa-thumbs-up.svg" alt="" aria-hidden="true" />
        <img class="results__sparkle" src="art/sparkle.svg" alt="" aria-hidden="true" />
      </div>
    </main>
  `,
})
export class ResultsScreen {
  readonly state = inject(AppState);
  readonly navigation = inject(AppNavigation);
  readonly shareError = signal('');
  readonly sharing = signal(false);
  readonly websiteStatus = signal('');
  readonly photoLine = computed(() =>
    CHARACTERS.find(({ id }) => id === this.state.character())?.photoLine ??
    'That’s a cracking Christmas look. Your colleagues aren’t ready for this.',
  );
  private readonly captureService = inject(CaptureService);
  private readonly destroyRef = inject(DestroyRef);

  download(): void {
    const blob = this.state.resultBlob();
    if (!blob) return;
    this.captureService.download(blob);
    count('download');
    this.state.announce('Download started');
  }

  async shareWebsite(): Promise<void> {
    if (this.sharing()) return;
    this.sharing.set(true);
    this.websiteStatus.set('');
    try {
      const outcome = await this.captureService.shareWebsite();
      if (this.destroyRef.destroyed || outcome === 'cancelled') return;
      if (outcome === 'shared') {
        count('website_shared');
        this.websiteStatus.set('Website shared');
      } else if (outcome === 'unavailable' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(APP_URL);
        count('link_copied');
        this.websiteStatus.set('Website link copied. Paste it into a message.');
      } else {
        this.websiteStatus.set(`Copy this link to share the website: ${APP_URL}`);
      }
    } catch {
      this.websiteStatus.set(`Copy this link to share the website: ${APP_URL}`);
    } finally {
      this.sharing.set(false);
    }
  }

  async share(): Promise<void> {
    const blob = this.state.resultBlob();
    if (!blob || this.sharing()) return;
    this.sharing.set(true);
    const outcome = await this.captureService.share(blob);
    count(outcome === 'shared' ? 'photo_shared' : `photo_share_${outcome}`);
    if (this.destroyRef.destroyed) return;
    this.sharing.set(false);
    this.shareError.set(
      outcome === 'unavailable' ? 'This browser can’t share the photo directly. Download it to save a copy.'
        : outcome === 'failed' ? 'We couldn’t share the photo. Download it to save a copy.'
          : '',
    );
    if (outcome === 'shared') this.state.announce('Shared successfully');
  }
}
