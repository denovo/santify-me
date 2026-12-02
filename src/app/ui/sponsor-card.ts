import { Component, OnDestroy, computed, signal } from '@angular/core';
import { DIRECT_SPONSOR, ETHICALADS_PUBLISHER, ETHICALADS_SCRIPT, type SponsorAd } from '../core/ad-config';

type AdState = 'hidden' | 'sponsor' | 'ethicalads';

function readStoredAd(): AdState {
  try {
    const value = localStorage.getItem('santify-ad');
    if (value === 'sponsor' || value === 'ethicalads') return value;
  } catch {
    // Storage may be unavailable; the slot simply stays hidden.
  }
  return 'hidden';
}

@Component({
  selector: 'app-sponsor-card',
  template: `
    @if (state() !== 'hidden') {
      <aside class="sponsor-card" [class.sponsor-card--network]="state() === 'ethicalads'">
        @if (state() === 'ethicalads') {
          <div
            class="ethical-ad"
            [attr.data-ea-publisher]="publisher"
            data-ea-type="image"
            data-ea-manual="true"
          ></div>
        } @else {
          <span class="sponsor-card__label">{{ ad.label }}</span>
          <div class="sponsor-card__body">
            <div>
              <strong class="sponsor-card__title">{{ ad.title }}</strong>
              <p class="sponsor-card__description">{{ ad.description }}</p>
            </div>
            <a class="sponsor-card__cta" [href]="ad.href" rel="noopener noreferrer" target="_blank">
              {{ ad.cta }}
            </a>
          </div>
        }
        <button class="sponsor-card__dismiss" type="button" (click)="dismiss()" aria-label="Hide this message">
          ×
        </button>
      </aside>
    }
  `,
})
export class SponsorCard implements OnDestroy {
  readonly state = signal<AdState>(readStoredAd());
  readonly publisher = ETHICALADS_PUBLISHER;
  readonly ad: SponsorAd = DIRECT_SPONSOR;
  readonly canUseNetwork = computed(() => Boolean(ETHICALADS_PUBLISHER));

  constructor() {
    if (this.state() === 'ethicalads') this.loadNetwork();
  }

  ngOnDestroy(): void {
    document.querySelector('script[data-santify-ad]')?.remove();
  }

  dismiss(): void {
    this.state.set('hidden');
    document.querySelector('script[data-santify-ad]')?.remove();
    try {
      localStorage.setItem('santify-ad', 'hidden');
    } catch {
      // Ignore storage failures; dismissal still applies for this session.
    }
  }

  private loadNetwork(): void {
    if (document.querySelector('script[data-santify-ad]')) return;
    const script = document.createElement('script');
    script.src = ETHICALADS_SCRIPT;
    script.async = true;
    script.dataset['santifyAd'] = 'true';
    document.head.appendChild(script);
  }
}
