import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { App } from './app';
import { AppState } from './core/app-state.service';

describe('Santify Me shell', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [App] }).compileComponents();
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
});
