import { Component, inject } from '@angular/core';
import { AppState } from './core/app-state.service';
import { SnowOverlay } from './ui/snow-overlay';
import { SponsorCard } from './ui/sponsor-card';
import { CameraScreen } from './screens/camera.screen';
import { ResultsScreen } from './screens/results.screen';
import { WelcomeScreen } from './screens/welcome.screen';

@Component({
  selector: 'app-root',
  imports: [WelcomeScreen, CameraScreen, ResultsScreen, SponsorCard, SnowOverlay],
  template: `
    @if (state.screen() === 'welcome' || state.screen() === 'results') {
      <app-snow-overlay />
    }
    <div class="app-shell" [class.app-shell--camera]="state.screen() === 'camera'">
      @switch (state.screen()) {
        @case ('welcome') {
          <app-welcome />
        }
        @case ('camera') {
          <app-camera />
        }
        @case ('results') {
          <app-results />
        }
      }
      @if (state.screen() === 'welcome' || state.screen() === 'results') {
        <app-sponsor-card />
      }
      <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {{ state.announcement() }}
      </div>
    </div>
  `,
})
export class App {
  readonly state = inject(AppState);
}
