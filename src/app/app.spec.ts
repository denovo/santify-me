import { TestBed } from '@angular/core/testing';
import { SwUpdate, type VersionEvent } from '@angular/service-worker';
import { Subject } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { App } from './app';
import { AppState } from './core/app-state.service';

describe('Santify Me shell', () => {
  let versionUpdates: Subject<VersionEvent>;

  beforeEach(async () => {
    versionUpdates = new Subject<VersionEvent>();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: SwUpdate,
          useValue: {
            isEnabled: true,
            versionUpdates,
            checkForUpdate: async () => false,
          },
        },
      ],
    }).compileComponents();
  });

  it('renders the welcome screen first', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('h1')?.textContent).toContain('Give your profile picture');
    expect(element.querySelector('.btn--primary')?.textContent).toContain('Santify me!');
    expect(element.textContent).toContain('Even Santa doesn’t get a copy');
  });

  it('switches screens through shared state', async () => {
    const fixture = TestBed.createComponent(App);
    const state = TestBed.inject(AppState);
    state.screen.set('results');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
      'festive',
    );
  });

  it('offers a ready update on the welcome screen after leaving results', async () => {
    const fixture = TestBed.createComponent(App);
    const state = TestBed.inject(AppState);
    const element = fixture.nativeElement as HTMLElement;
    state.screen.set('results');
    versionUpdates.next({ type: 'VERSION_DETECTED', version: { hash: 'next' } });
    await fixture.whenStable();
    expect(element.querySelector('.app-update')).toBeNull();

    versionUpdates.next({
      type: 'VERSION_READY',
      currentVersion: { hash: 'current' },
      latestVersion: { hash: 'next' },
    });
    await fixture.whenStable();
    expect(element.querySelector('.app-update')).toBeNull();

    state.screen.set('welcome');
    await fixture.whenStable();
    expect(element.querySelector('.app-update')?.textContent).toContain('New version available');
    expect(element.querySelector('.app-update button')?.textContent).toBe('Update');
  });
});
