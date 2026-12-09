import { Component, inject, output } from '@angular/core';
import { CHARACTERS, type CharacterId } from '../core/accessory-catalog';
import { AppState } from '../core/app-state.service';

@Component({
  selector: 'app-look-options',
  template: `
    @for (collection of collections; track collection.title) {
      <section class="character-collection" [attr.aria-label]="collection.title">
        <h2>{{ collection.title }}</h2>
        <div class="characters">
          @for (character of collection.characters; track character.id) {
            <button
              class="character"
              type="button"
              [class.is-active]="state.character() === character.id"
              [attr.aria-pressed]="state.character() === character.id"
              [attr.aria-labelledby]="character.id + '-label'"
              [attr.aria-describedby]="character.id + '-details'"
              (click)="chosen.emit(character.id)"
            >
              <img [src]="character.portrait" alt="" width="200" height="200" loading="lazy" decoding="async" />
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
      </section>
    }
  `,
})
export class LookOptions {
  readonly state = inject(AppState);
  readonly chosen = output<CharacterId>();
  readonly collections = [
    { title: 'Classic looks', characters: CHARACTERS.filter(({ photoLine }) => !photoLine) },
    { title: 'Deck Yourself', characters: CHARACTERS.filter(({ photoLine }) => photoLine) },
  ];
}
