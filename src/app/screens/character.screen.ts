import { Component, ElementRef, afterNextRender, inject, viewChild } from '@angular/core';
import { CHARACTERS, type CharacterId } from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';

@Component({
  selector: 'app-character',
  template: `
    <main class="screen character-picker">
      <header class="character-picker__header">
        <button class="icon-btn" type="button" (click)="back()" aria-label="Back to welcome">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
        </button>
        <img src="art/wordmark.svg" alt="Santify Me!" width="366" height="208" />
      </header>
      <h1 #heading tabindex="-1">Choose your character</h1>
      <p class="lede">
        {{ state.photo() ? 'Pick a look for your photo.' : 'Pick a look to open your camera.' }}
      </p>
      <div class="characters">
        @for (character of characters; track character.id) {
          <button
            class="character"
            type="button"
            [class.is-active]="state.character() === character.id"
            [attr.aria-labelledby]="character.id + '-label'"
            [attr.aria-describedby]="character.id + '-details'"
            (click)="choose(character.id)"
          >
            <img [src]="character.portrait" alt="" width="200" height="200" />
            <span class="character__label" [id]="character.id + '-label'">{{ character.label }}</span>
            <span class="character__details" [id]="character.id + '-details'">
              {{ character.tagline }}
              @if (state.character() === character.id) {
                <span class="sr-only">. Current choice</span>
              }
            </span>
            @if (state.character() === character.id) {
              <span class="character__check" aria-hidden="true">✓</span>
            }
          </button>
        }
      </div>
    </main>
  `,
})
export class CharacterScreen {
  readonly state = inject(AppState);
  readonly characters = CHARACTERS;
  private readonly heading = viewChild.required<ElementRef<HTMLHeadingElement>>('heading');

  constructor() {
    afterNextRender(() => this.heading().nativeElement.focus());
  }

  choose(id: CharacterId): void {
    this.state.setCharacter(id);
    this.state.screen.set('camera');
  }

  back(): void {
    this.state.photo.set(null);
    this.state.screen.set('welcome');
  }
}
