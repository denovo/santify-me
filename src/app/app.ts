import { Component, ElementRef, afterRenderEffect, inject } from '@angular/core';
import { AppState } from './core/app-state.service';
import { TEAM_PAGE } from './core/app-config';
import { count } from './core/events';
import { AppNavigation } from './core/app-navigation.service';
import { AppUpdate } from './core/app-update.service';
import { SnowOverlay } from './ui/snow-overlay';
import { SponsorCard } from './ui/sponsor-card';
import { CameraScreen } from './screens/camera.screen';
import { CharacterScreen } from './screens/character.screen';
import { ResultsScreen } from './screens/results.screen';
import { WelcomeScreen } from './screens/welcome.screen';

@Component({
  selector: 'app-root',
  imports: [WelcomeScreen, CharacterScreen, CameraScreen, ResultsScreen, SponsorCard, SnowOverlay],
  host: { '[class.app-in-flow]': "state.screen() !== 'welcome'" },
  template: `
    @if (state.screen() === 'welcome' || state.screen() === 'results') {
      <app-snow-overlay />
    }
    <div class="app-shell" [class.app-shell--camera]="state.screen() === 'camera'"
      [class.app-shell--team]="team && state.screen() === 'welcome'">
      @if (state.screen() === 'welcome' && updates.updateAvailable()) {
        <div class="app-update">
          <strong role="status">New version available</strong>
          <button class="btn btn--primary" type="button" (click)="updates.reload()">Update</button>
        </div>
      }
      @switch (state.screen()) {
        @case ('welcome') {
          <app-welcome />
        }
        @case ('character') {
          <app-character />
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
  readonly team = TEAM_PAGE;
  readonly state = inject(AppState);
  readonly updates = inject(AppUpdate);

  constructor() {
    count('page_view');
    inject(AppNavigation);
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    let previous = this.state.screen();
    afterRenderEffect(() => {
      const screen = this.state.screen();
      if (screen === previous) return;
      previous = screen;
      const scroller = host.ownerDocument.scrollingElement;
      if (scroller) scroller.scrollTop = 0;
      host.querySelector<HTMLHeadingElement>('main h1')?.focus({ preventScroll: true });
    });
  }
}
