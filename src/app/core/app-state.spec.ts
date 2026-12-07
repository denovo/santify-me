import { beforeEach, describe, expect, it } from 'vitest';
import { AppState } from './app-state.service';

describe('app preferences', () => {
  beforeEach(() => localStorage.clear());

  it('restores character, toggles and camera settings between visits', () => {
    const first = new AppState();
    first.setCharacter('rudolph');
    first.setToggle('cheeks', true);
    first.setMirror(false);
    first.setFacingMode('environment');
    first.setCountdownEnabled(false);

    const second = new AppState();
    expect(second.character()).toBe('rudolph');
    expect(second.toggles().cheeks).toBe(true);
    expect(second.mirror()).toBe(false);
    expect(second.facingMode()).toBe('environment');
    expect(second.countdownEnabled()).toBe(false);
  });

  it('uses defaults when stored preferences are corrupt', () => {
    localStorage.setItem('santify-preferences', '{not json');
    const state = new AppState();
    expect(state.character()).toBe('santa');
    expect(state.countdownEnabled()).toBe(true);
  });
});
