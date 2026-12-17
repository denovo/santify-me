import { Component, inject } from '@angular/core';
import type { CharacterId } from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';
import { AppNavigation } from '../core/app-navigation.service';
import { LookOptions } from '../ui/look-options';

@Component({
  selector: 'app-character',
  imports: [LookOptions],
  template: `
    <main class="screen character-picker">
      <header class="character-picker__header">
        <button class="text-btn text-btn--icon" type="button" (click)="navigation.back()" aria-label="Back to welcome">
          <svg class="action-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H5m6-6-6 6 6 6" /></svg>
          <span>Back</span>
        </button>
        <img src="art/wordmark.svg" alt="Santify Me!" width="366" height="208" />
      </header>
      <h1 tabindex="-1">Choose your character</h1>
      <p class="lede">
        @if (state.groupSelfie()) {
          Pick a look for everyone, then allow camera access for your group selfie.
        } @else {
          {{ state.photo() ? 'Pick a look for your photo.' : 'Pick a look, then allow camera access to preview it.' }}
        }
      </p>
      <app-look-options (chosen)="choose($event)" />
    </main>
  `,
})
export class CharacterScreen {
  readonly state = inject(AppState);
  readonly navigation = inject(AppNavigation);
  choose(id: CharacterId): void {
    this.state.setCharacter(id);
    this.navigation.show('camera');
  }
}
