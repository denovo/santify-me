import { Injectable, signal } from '@angular/core';
import { count } from './events';
import type { ManualLook } from './manual-look';
import { CHARACTERS, DEFAULT_TOGGLES, type CharacterId, type ToggleId } from './accessory-catalog';
import type { DecorationEdit, DecorationEdits } from './tracking.types';

export type Screen = 'welcome' | 'character' | 'camera' | 'results';
export type ModelState = 'idle' | 'loading' | 'ready' | 'error';
export type PhotoFormat = 'full' | 'avatar';

const PREFERENCES_KEY = 'santify-preferences';

interface StoredPreferences {
  character?: CharacterId;
  toggles?: Partial<Record<ToggleId, boolean>>;
  mirror?: boolean;
  facingMode?: 'user' | 'environment';
  countdownEnabled?: boolean;
}

@Injectable({ providedIn: 'root' })
export class AppState {
  readonly screen = signal<Screen>('welcome');
  readonly character = signal<CharacterId>('santa');
  readonly lastChosenCharacter = signal<CharacterId | null>(null);
  readonly toggles = signal<Record<ToggleId, boolean>>({ ...DEFAULT_TOGGLES });
  readonly mirror = signal(true);
  readonly facingMode = signal<'user' | 'environment'>('user');
  readonly countdownEnabled = signal(true);
  readonly groupSelfie = signal(false);
  readonly modelState = signal<ModelState>('idle');
  readonly hasFace = signal(false);
  readonly announcement = signal('');
  readonly notice = signal<string | null>(null);
  readonly capturing = signal(false);
  readonly flash = signal(false);
  readonly countdown = signal<number | null>(null);
  readonly resultBlob = signal<Blob | null>(null);
  readonly resultUrl = signal<string | null>(null);
  readonly avatarUrl = signal<string | null>(null);
  /** Set by the upload flow; the camera screen uses it instead of a live stream. */
  readonly photo = signal<HTMLImageElement | null>(null);
  readonly photoFlipped = signal(false);
  readonly photoFormat = signal<PhotoFormat | null>(null);
  readonly hatAngle = signal(0);
  readonly accessorySize = signal(100);
  readonly decorationEdits = signal<DecorationEdits>(new Map());
  readonly manualLooks = signal<readonly ManualLook[]>([]);

  private lastAnnouncement = '';

  constructor() {
    this.restorePreferences();
  }

  announce(message: string): void {
    // Re-announcing identical text needs a clearing frame for screen readers.
    if (this.lastAnnouncement === message) this.announcement.set('');
    this.lastAnnouncement = message;
    setTimeout(() => this.announcement.set(message), 20);
  }

  setToggle(id: ToggleId, value: boolean): void {
    this.toggles.update((current) => ({ ...current, [id]: value }));
    this.persistPreferences();
  }

  setCharacter(id: CharacterId): void {
    count(`look_${id}`);
    this.character.set(id);
    this.lastChosenCharacter.set(id);
    this.announce(`${CHARACTERS.find((character) => character.id === id)?.label ?? id} selected`);
    this.persistPreferences();
  }

  setMirror(value: boolean): void {
    this.mirror.set(value);
    this.persistPreferences();
  }

  setFacingMode(value: 'user' | 'environment'): void {
    this.facingMode.set(value);
    this.persistPreferences();
  }

  setCountdownEnabled(value: boolean): void {
    this.countdownEnabled.set(value);
    this.persistPreferences();
  }

  selectPhoto(photo: HTMLImageElement | null): void {
    this.photoFlipped.set(false);
    this.photoFormat.set(null);
    this.resetEdits();
    this.photo.set(photo);
  }

  resetEdits(): void {
    this.manualLooks.set([]);
    this.hatAngle.set(0);
    this.accessorySize.set(100);
    this.decorationEdits.set(new Map());
  }

  setDecorationEdit(key: string, edit: DecorationEdit): void {
    this.decorationEdits.update((current) => {
      const edits = new Map(current);
      if (Math.abs(edit.offset.x) < 1e-6 && Math.abs(edit.offset.y) < 1e-6 && Math.abs(edit.scale - 1) < 1e-6) {
        edits.delete(key);
      } else {
        edits.set(key, edit);
      }
      return edits;
    });
  }

  resetResult(): void {
    if (this.resultUrl()) URL.revokeObjectURL(this.resultUrl()!);
    this.resultBlob.set(null);
    this.resultUrl.set(null);
    this.avatarUrl.set(null);
  }

  clearNotice(): void {
    this.notice.set(null);
  }

  private restorePreferences(): void {
    try {
      const raw = localStorage.getItem(PREFERENCES_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as StoredPreferences;
      const character = CHARACTERS.find(({ id }) => id === saved.character);
      if (character) {
        this.character.set(character.id);
        this.lastChosenCharacter.set(character.id);
      }
      for (const id of Object.keys(DEFAULT_TOGGLES) as ToggleId[]) {
        const value = saved.toggles?.[id];
        if (typeof value === 'boolean') this.toggles.update((current) => ({ ...current, [id]: value }));
      }
      if (typeof saved.mirror === 'boolean') this.mirror.set(saved.mirror);
      if (saved.facingMode === 'user' || saved.facingMode === 'environment') {
        this.facingMode.set(saved.facingMode);
      }
      if (typeof saved.countdownEnabled === 'boolean') {
        this.countdownEnabled.set(saved.countdownEnabled);
      }
    } catch {
      // Corrupt or unavailable storage simply falls back to defaults.
    }
  }

  private persistPreferences(): void {
    try {
      const saved: StoredPreferences = {
        character: this.lastChosenCharacter() ?? undefined,
        toggles: this.toggles(),
        mirror: this.mirror(),
        facingMode: this.facingMode(),
        countdownEnabled: this.countdownEnabled(),
      };
      localStorage.setItem(PREFERENCES_KEY, JSON.stringify(saved));
    } catch {
      // Private browsing can block storage; preferences stay in memory.
    }
  }
}
