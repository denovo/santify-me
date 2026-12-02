import { Injectable, signal } from '@angular/core';
import { DEFAULT_TOGGLES, type CharacterId, type ToggleId } from './accessory-catalog';

export type Screen = 'welcome' | 'camera' | 'results';
export type ModelState = 'idle' | 'loading' | 'ready' | 'error';

@Injectable({ providedIn: 'root' })
export class AppState {
  readonly screen = signal<Screen>('welcome');
  readonly character = signal<CharacterId>('santa');
  readonly toggles = signal<Record<ToggleId, boolean>>({ ...DEFAULT_TOGGLES });
  readonly mirror = signal(true);
  readonly facingMode = signal<'user' | 'environment'>('user');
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

  private lastAnnouncement = '';

  announce(message: string): void {
    // Re-announcing identical text needs a clearing frame for screen readers.
    if (this.lastAnnouncement === message) this.announcement.set('');
    this.lastAnnouncement = message;
    setTimeout(() => this.announcement.set(message), 20);
  }

  setToggle(id: ToggleId, value: boolean): void {
    this.toggles.update((current) => ({ ...current, [id]: value }));
  }

  setCharacter(id: CharacterId): void {
    this.character.set(id);
    this.announce(`${id} selected`);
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
}
