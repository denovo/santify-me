import { describe, expect, it } from 'vitest';
import { activeAccessories, assetsForCharacter, CHARACTERS, DEFAULT_TOGGLES } from './accessory-catalog';
import { AppState } from './app-state.service';
import { CameraService, classifyCameraError } from './camera.service';
import { CaptureService } from './capture.service';
import { FaceTracker } from './face-tracker.service';

describe('accessory catalog', () => {
  it('includes core accessories and honours optional toggles', () => {
    const all = activeAccessories('santa', { beard: true, moustache: true, cheeks: true, ears: true });
    expect(all.map((spec) => spec.id)).toEqual(['santa-hat', 'beard', 'moustache', 'cheeks']);

    const minimal = activeAccessories('santa', {
      beard: false,
      moustache: false,
      cheeks: false,
      ears: true,
    });
    expect(minimal.map((spec) => spec.id)).toEqual(['santa-hat']);
  });

  it('gives each priority character its defining accessories', () => {
    const toggles = { beard: true, moustache: true, cheeks: true, ears: true };
    expect(activeAccessories('subtle', toggles).map((spec) => spec.id)).toEqual([
      'subtle-hat',
      'moustache',
      'cheeks',
    ]);
    expect(activeAccessories('rudolph', toggles).map((spec) => spec.id)).toEqual([
      'antlers',
      'reindeer-ears',
      'cheeks',
      'red-nose',
    ]);
    expect(activeAccessories('elf', toggles).map((spec) => spec.id)).toEqual([
      'elf-hat',
      'elf-ears',
      'cheeks',
    ]);
  });

  it('preloads every asset needed by a character', () => {
    const assets = assetsForCharacter('rudolph');
    expect(assets).toContain('art/accessory-antlers.svg');
    expect(assets).toContain('art/accessory-nose.svg');
    expect(new Set(assets).size).toBe(assets.length);
  });

  it('gives the Deck Yourself characters distinct portraits and paints their layers in order', () => {
    const newCharacters = CHARACTERS.filter(({ photoLine }) => photoLine);
    expect(newCharacters.map(({ id }) => id)).toEqual(['tree', 'wreath', 'globe', 'pudding']);
    expect(new Set(newCharacters.map(({ portrait }) => portrait)).size).toBe(4);
    const layers = (id: typeof CHARACTERS[number]['id'], toggles = DEFAULT_TOGGLES) =>
      activeAccessories(id, toggles).map((spec) => spec.id);
    expect(layers('tree')).toEqual(['tree', 'tree-lights', 'tree-bauble-left', 'tree-bauble-right', 'tree-star']);
    expect(layers('tree', { ...DEFAULT_TOGGLES, branches: false, lights: false, baubles: false, tinsel: true }))
      .toEqual(['tree-tinsel', 'tree-star']);
    expect(layers('wreath')).toEqual(['wreath', 'wreath-baubles', 'wreath-lights']);
    expect(layers('globe')).toEqual(['globe', 'globe-sparkles']);
    expect(layers('pudding')).toEqual(['pudding-plate', 'pudding']);
    expect(layers('pudding', { ...DEFAULT_TOGGLES, plate: false })).toEqual(['pudding']);
  });

  it('swaps realistic headwear and adds shoulder-aware outfits', () => {
    const santa = activeAccessories('santa', {
      beard: true,
      moustache: true,
      cheeks: false,
      ears: true,
      realistic: true,
      outfit: true,
    });
    expect(santa.map((spec) => spec.id)).toEqual([
      'santa-outfit',
      'santa-hat-realistic',
      'beard',
      'moustache',
    ]);
    expect(santa.map((spec) => spec.id)).not.toContain('santa-hat');

    const rudolph = activeAccessories('rudolph', {
      ears: true,
      cheeks: false,
      realistic: true,
    });
    expect(rudolph.map((spec) => spec.id)).toEqual([
      'antlers-realistic',
      'reindeer-ears',
      'red-nose',
    ]);
  });

  it('keeps every hat generously oversized, including subtle variants', () => {
    const scales = Object.fromEntries(
      ['santa-hat', 'santa-hat-realistic', 'subtle-hat', 'subtle-hat-realistic', 'elf-hat'].map(
        (id) => {
          const spec = activeAccessories(
            id.startsWith('subtle') ? 'subtle' : id === 'elf-hat' ? 'elf' : 'santa',
            {
              beard: true,
              moustache: true,
              cheeks: false,
              ears: true,
              realistic: id.endsWith('realistic'),
            },
          ).find((accessory) => accessory.id === id);
          return [id, spec?.scale ?? 0];
        },
      ),
    );

    expect(scales['santa-hat']).toBeGreaterThanOrEqual(1.7);
    expect(scales['santa-hat-realistic']).toBeGreaterThanOrEqual(1.8);
    expect(scales['subtle-hat']).toBeGreaterThanOrEqual(1.9);
    expect(scales['subtle-hat-realistic']).toBeGreaterThanOrEqual(1.9);
    expect(scales['elf-hat']).toBeGreaterThanOrEqual(1.7);
  });
});

describe('camera error classification', () => {
  it('maps browser exceptions to friendly states', () => {
    expect(classifyCameraError(new DOMException('no', 'NotAllowedError'))).toBe('denied');
    expect(classifyCameraError(new DOMException('no', 'NotFoundError'))).toBe('not-found');
    expect(classifyCameraError(new DOMException('no', 'NotReadableError'))).toBe('busy');
    // jsdom is not a secure context, so a generic error falls through to 'insecure'.
    expect(['unknown', 'insecure']).toContain(classifyCameraError(new Error('other')));
  });

  it('reports whether a stream is active', () => {
    expect(new CameraService().active).toBe(false);
  });
});

describe('share payload', () => {
  it('shares the JPEG and website in separate payloads', async () => {
    const service = new CaptureService();
    const captured: ShareData[] = [];
    const originalShare = navigator.share;
    const originalCanShare = navigator.canShare;
    Object.defineProperty(navigator, 'canShare', {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: (data: ShareData) => {
        captured.push(data);
        return Promise.resolve();
      },
    });

    try {
      const blob = new Blob(['photo'], { type: 'image/jpeg' });
      expect(await service.share(blob)).toBe('shared');
      expect(await service.shareWebsite()).toBe('shared');
      expect(captured).toEqual([{
        files: [expect.any(File)],
      }, {
        url: 'https://santify.me',
      }]);
      const [photo] = captured[0].files!;
      expect(photo.name).toBe('santa-ify-me.jpg');
      expect(photo.type).toBe('image/jpeg');
    } finally {
      Object.defineProperty(navigator, 'share', { configurable: true, value: originalShare });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: originalCanShare });
    }
  });
});

describe('face tracking state', () => {
  it('uses the same face-detected signal as the camera UI', () => {
    const state = new AppState();
    const tracker = new FaceTracker(state);

    tracker.hasFace.set(true);
    expect(state.hasFace()).toBe(true);

    tracker.reset();
    expect(state.hasFace()).toBe(false);
  });
});
