import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { AppState, type Screen } from './app-state.service';

type Step = Screen | 'looks';

interface Entry {
  page: string;
  depth: number;
  step: Step;
}

@Injectable({ providedIn: 'root' })
export class AppNavigation {
  private readonly state = inject(AppState);
  private readonly browser = inject(DOCUMENT).defaultView!;
  private readonly history = this.browser.history;
  private readonly page = this.browser.crypto.randomUUID();
  private current: Entry = { page: this.page, depth: 0, step: 'welcome' };
  private traversing = false;
  private readonly picker = signal(false);
  readonly lookPickerOpen = this.picker.asReadonly();

  constructor() {
    const scrollRestoration = this.history.scrollRestoration;
    this.history.scrollRestoration = 'manual';
    // A reload starts a new in-memory session, regardless of the previous step.
    this.writeEntry(this.current, true);
    this.browser.addEventListener('popstate', this.onPopState);
    inject(DestroyRef).onDestroy(() => {
      this.browser.removeEventListener('popstate', this.onPopState);
      this.history.scrollRestoration = scrollRestoration;
    });
  }

  show(step: Exclude<Step, 'welcome'>): void {
    if (step === this.current.step || this.traversing) return;
    const entry = { page: this.page, depth: this.current.depth + 1, step };
    this.writeEntry(entry);
    this.render(entry);
  }

  back(): void {
    if (this.current.depth > 0) this.traverse(-1);
  }

  home(): void {
    if (this.current.depth > 0) this.traverse(-this.current.depth);
  }

  private readonly onPopState = (event: PopStateEvent): void => {
    this.traversing = false;
    const entry = event.state?.santify as Entry | undefined;
    if (!entry || entry.page !== this.page) {
      const welcome: Entry = { page: this.page, depth: 0, step: 'welcome' };
      this.writeEntry(welcome, true);
      this.render(welcome);
    } else if (this.current.step === 'welcome' && entry.depth > 0) {
      // Leaving at Welcome discards the source. Skip Forward into that old session.
      this.traverse(-entry.depth);
    } else {
      this.render(entry);
    }
  };

  private traverse(distance: number): void {
    if (this.traversing) return;
    this.traversing = true;
    this.history.go(distance);
  }

  private writeEntry(entry: Entry, replace = false): void {
    const state = { santify: entry };
    if (replace) this.history.replaceState(state, '');
    else this.history.pushState(state, '');
  }

  private render(entry: Entry): void {
    this.current = entry;
    const screen = entry.step === 'looks' ? 'camera' : entry.step;
    if (screen !== this.state.screen()) this.state.clearNotice();
    if (screen === 'welcome') {
      this.state.selectPhoto(null);
      this.state.groupSelfie.set(false);
      this.state.resetResult();
    }
    this.picker.set(entry.step === 'looks');
    this.state.screen.set(screen);
  }
}
