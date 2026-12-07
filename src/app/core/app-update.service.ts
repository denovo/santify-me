import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SwUpdate } from '@angular/service-worker';
import { EMPTY, catchError, exhaustMap, filter, from, fromEvent, merge, switchMap, timer } from 'rxjs';

const CURRENT_RELEASE = '__RELEASE__';
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class AppUpdate {
  private readonly available = signal(false);
  readonly updateAvailable = this.available.asReadonly();

  constructor() {
    const updates = inject(SwUpdate);
    if (!updates.isEnabled) return;

    updates.versionUpdates.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event.type === 'VERSION_READY') {
        const latest = event.latestVersion.appData as { release?: string } | undefined;
        this.available.set(latest?.release !== CURRENT_RELEASE);
      } else if (event.type === 'NO_NEW_VERSION_DETECTED') {
        // Another window may have already installed the update.
        const latest = event.version.appData as { release?: string } | undefined;
        if (latest?.release) this.available.set(latest.release !== CURRENT_RELEASE);
      }
    });

    merge(
      timer(0, CHECK_INTERVAL_MS),
      fromEvent(document, 'visibilitychange'),
      fromEvent(window, 'focus'),
      fromEvent(window, 'online'),
      fromEvent(window, 'pageshow'),
    )
      .pipe(
        filter(() => !document.hidden && navigator.onLine),
        exhaustMap(() =>
          from(updates.checkForUpdate()).pipe(
            // On a first load that began before the worker took control, Angular
            // can install an update without sending this page VERSION_READY.
            switchMap((installed) =>
              installed && !this.available() ? updates.checkForUpdate() : EMPTY,
            ),
            catchError(() => EMPTY),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  reload(): void {
    // Angular serves the ready version on navigation, keeping the running
    // page and its lazy-loaded code on the same version until then.
    window.location.reload();
  }
}
