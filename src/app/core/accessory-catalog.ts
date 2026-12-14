import type { AccessorySpec } from './tracking.types';

export type CharacterId = 'santa' | 'subtle' | 'rudolph' | 'elf' | 'tree' | 'wreath' | 'globe' | 'pudding';
export type ToggleId = 'beard' | 'moustache' | 'cheeks' | 'ears' | 'realistic' | 'outfit'
  | 'baubles' | 'lights' | 'tinsel' | 'branches' | 'plate' | 'sparkles';

export interface CharacterInfo {
  id: CharacterId;
  label: string;
  tagline: string;
  portrait: string;
  toggles: readonly ToggleId[];
  photoLine?: string;
}

export const CHARACTERS: readonly CharacterInfo[] = [
  {
    id: 'santa',
    label: 'Classic Santa',
    tagline: 'Big hat and fluffy beard',
    portrait: 'art/face-santa.svg',
    toggles: ['beard', 'moustache', 'cheeks', 'realistic', 'outfit'],
  },
  {
    id: 'subtle',
    label: 'Subtle Santa',
    tagline: 'Smaller hat and moustache',
    portrait: 'art/accessory-santa-hat-subtle.svg',
    toggles: ['moustache', 'cheeks', 'realistic', 'outfit'],
  },
  {
    id: 'rudolph',
    label: 'Rudolph',
    tagline: 'Lead the sleigh',
    portrait: 'art/face-rudolph.svg',
    toggles: ['ears', 'cheeks', 'realistic'],
  },
  {
    id: 'elf',
    label: 'Christmas Elf',
    tagline: 'Helpers’ union',
    portrait: 'art/face-elf.svg',
    toggles: ['ears', 'cheeks', 'outfit'],
  },
  {
    id: 'tree',
    label: 'Oh Christmas Tree!',
    tagline: 'Branch out',
    portrait: 'art/deck-icon-tree.svg',
    toggles: ['branches', 'baubles', 'lights', 'tinsel'],
    photoLine: "You're looking tree-mendous!",
  },
  {
    id: 'wreath',
    label: 'Wreath Yourself',
    tagline: 'Fresh off the front door',
    portrait: 'art/deck-icon-wreath.svg',
    toggles: ['baubles', 'lights'],
    photoLine: "Season's greetings, you absolute wreath!",
  },
  {
    id: 'globe',
    label: 'Snow Globe',
    tagline: 'A flurry in a hurry',
    portrait: 'art/deck-icon-globe.svg',
    toggles: ['sparkles'],
    photoLine: "You're snow joke.",
  },
  {
    id: 'pudding',
    label: 'Christmas Pudding',
    tagline: 'The proof is in the photo',
    portrait: 'art/deck-icon-pudding.svg',
    toggles: ['plate'],
    photoLine: "You're an absolute pudding.",
  },
];

export const TOGGLE_LABELS: Record<ToggleId, string> = {
  beard: 'Fluffy beard',
  moustache: 'Moustache',
  cheeks: 'Rosy cheeks',
  ears: 'Cartoon ears',
  realistic: 'Realistic style',
  outfit: 'Festive outfit',
  baubles: 'Baubles',
  lights: 'Fairy lights',
  tinsel: 'Tinsel',
  branches: 'Evergreen branches',
  plate: 'Festive plate',
  sparkles: 'Sparkles',
};

export const DEFAULT_TOGGLES: Record<ToggleId, boolean> = {
  beard: true,
  moustache: true,
  cheeks: false,
  ears: true,
  realistic: false,
  outfit: false,
  baubles: true,
  lights: true,
  tinsel: false,
  branches: true,
  plate: true,
  sparkles: true,
};

function frame(
  character: CharacterId,
  id: string,
  options: Pick<AccessorySpec, 'opening' | 'avatarBounds'> & Partial<AccessorySpec>,
): AccessorySpec {
  return {
    id,
    asset: `art/deck-accessory-${id}.svg`,
    anchor: 'centre',
    anchorRatio: { x: 0.5, y: 170 / 360 },
    scale: 1.08,
    offset: { x: 0, y: 0 },
    rotation: 'face',
    order: 10,
    characters: [character],
    ...options,
  };
}

const treeOpening = { width: 0.55, height: 0.62 };
const wreathOpening = { width: 0.58, height: 0.62 };
const globeOpening = { width: 0.68, height: 0.68, square: true };
const puddingOpening = { width: 0.56, height: 0.60 };
const santaSway = { sway: { distance: 0.045, offsetMs: 4750 } };
const subtleSway = { sway: { distance: 0.035, offsetMs: 4600 } };
const antlerSway = { sway: { distance: 0.038, offsetMs: 4500 } };

export const ACCESSORIES: readonly AccessorySpec[] = [
  {
    id: 'santa-hat',
    asset: 'art/accessory-santa-hat.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.81 },
    scale: 1.75,
    offset: { x: 0, y: 0.12 },
    rotation: 'face',
    fit: 'headwear',
    adjustableAngle: true,
    animation: santaSway,
    order: 10,
    characters: ['santa'],
    excludesToggle: 'realistic',
  },
  {
    id: 'santa-hat-realistic',
    asset: 'art/accessory-santa-hat-realistic.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.81 },
    scale: 1.84,
    offset: { x: 0, y: 0.12 },
    rotation: 'face',
    fit: 'headwear',
    adjustableAngle: true,
    animation: santaSway,
    order: 10,
    characters: ['santa'],
    requiresToggle: 'realistic',
  },
  {
    id: 'subtle-hat',
    asset: 'art/accessory-santa-hat-subtle.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.82 },
    scale: 1.95,
    offset: { x: 0, y: 0.12 },
    rotation: 'face',
    fit: 'headwear',
    adjustableAngle: true,
    animation: subtleSway,
    order: 10,
    characters: ['subtle'],
    excludesToggle: 'realistic',
  },
  {
    id: 'subtle-hat-realistic',
    asset: 'art/accessory-santa-hat-subtle-realistic.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.82 },
    scale: 1.98,
    offset: { x: 0, y: 0.12 },
    rotation: 'face',
    fit: 'headwear',
    adjustableAngle: true,
    animation: subtleSway,
    order: 10,
    characters: ['subtle'],
    requiresToggle: 'realistic',
  },
  {
    id: 'santa-outfit',
    asset: 'art/accessory-santa-outfit.svg',
    anchor: 'shoulderCentre',
    anchorRatio: { x: 0.5, y: 0.13 },
    scale: 1.5,
    scaleBasis: 'shoulderWidth',
    offset: { x: 0, y: 0.015 },
    rotation: 'body',
    order: 5,
    characters: ['santa', 'subtle'],
    requiresToggle: 'outfit',
  },
  {
    id: 'beard',
    asset: 'art/accessory-beard.svg',
    anchor: 'lowerLipEdge',
    anchorRatio: { x: 0.5, y: 0.08 },
    scale: 1.28,
    offset: { x: 0, y: 0.012 },
    rotation: 'face',
    fit: 'beard',
    order: 20,
    characters: ['santa'],
    toggle: 'beard',
  },
  {
    id: 'moustache',
    asset: 'art/accessory-moustache.svg',
    anchor: 'noseBase',
    anchorRatio: { x: 0.5, y: 0.32 },
    scale: 3,
    scaleBasis: 'mouthWidth',
    offset: { x: 0, y: 0.032 },
    rotation: 'face',
    fit: 'moustache',
    order: 21,
    characters: ['santa', 'subtle'],
    toggle: 'moustache',
  },
  {
    id: 'cheeks',
    asset: 'art/accessory-cheeks.svg',
    anchor: 'betweenEyes',
    anchorRatio: { x: 0.5, y: 0.5 },
    scale: 0.95,
    offset: { x: 0, y: 0.26 },
    rotation: 'face',
    order: 22,
    characters: ['santa', 'subtle', 'rudolph', 'elf'],
    toggle: 'cheeks',
  },
  {
    id: 'antlers',
    asset: 'art/accessory-antlers.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.86 },
    scale: 1.32,
    offset: { x: 0, y: -0.02 },
    rotation: 'face',
    fit: 'headwear',
    animation: antlerSway,
    order: 10,
    characters: ['rudolph'],
    excludesToggle: 'realistic',
  },
  {
    id: 'antlers-realistic',
    asset: 'art/accessory-antlers-realistic.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.86 },
    scale: 1.42,
    offset: { x: 0, y: -0.025 },
    rotation: 'face',
    fit: 'headwear',
    animation: antlerSway,
    order: 10,
    characters: ['rudolph'],
    requiresToggle: 'realistic',
  },
  {
    id: 'elf-outfit',
    asset: 'art/accessory-elf-outfit.svg',
    anchor: 'shoulderCentre',
    anchorRatio: { x: 0.5, y: 0.13 },
    scale: 1.5,
    scaleBasis: 'shoulderWidth',
    offset: { x: 0, y: 0.015 },
    rotation: 'body',
    order: 5,
    characters: ['elf'],
    requiresToggle: 'outfit',
  },
  {
    id: 'reindeer-ears',
    asset: 'art/accessory-ears.svg',
    anchor: 'earCentre',
    anchorRatio: { x: 0.5, y: 0.5 },
    scale: 1.8,
    offset: { x: 0, y: -0.035 },
    rotation: 'face',
    order: 11,
    characters: ['rudolph'],
    toggle: 'ears',
  },
  {
    id: 'red-nose',
    asset: 'art/accessory-nose.svg',
    animation: { glow: 'nose', glint: { x: 0.32, y: 0.32, radius: 0.15, offsetMs: 3600 } },
    anchor: 'noseTip',
    anchorRatio: { x: 0.5, y: 0.5 },
    scale: 0.3,
    offset: { x: 0, y: 0 },
    rotation: 'none',
    order: 30,
    characters: ['rudolph'],
  },
  {
    id: 'elf-hat',
    asset: 'art/accessory-elf-hat.svg',
    anchor: 'topOfHead',
    anchorRatio: { x: 0.5, y: 0.82 },
    scale: 1.72,
    offset: { x: 0, y: 0.12 },
    rotation: 'face',
    fit: 'headwear',
    adjustableAngle: true,
    animation: { sway: { distance: 0.052, offsetMs: 4900 } },
    order: 10,
    characters: ['elf'],
  },
  {
    id: 'elf-ears',
    asset: 'art/accessory-elf-ears.svg',
    anchor: 'earCentre',
    // The painted ear roots are at y = 65; lift them just above the cheek line.
    anchorRatio: { x: 0.5, y: 65 / 150 },
    scale: 1.8,
    offset: { x: 0, y: -0.055 },
    rotation: 'cheeks',
    order: 11,
    characters: ['elf'],
    toggle: 'ears',
  },
  frame('tree', 'tree', {
    opening: treeOpening, avatarBounds: [0.02, 0.10, 0.98, 0.98], toggle: 'branches',
  }),
  frame('tree', 'tree-star', {
    anchor: 'crown', anchorRatio: { x: 0.5, y: 0.84 }, scale: 0.78,
    avatarBounds: [0.01, 0.01, 0.99, 0.96], order: 30,
    animation: { glint: { x: 59 / 140, y: 46 / 112, radius: 0.10, offsetMs: 4100 } },
  }),
  ...(['leftEar', 'rightEar'] as const).map((anchor) =>
    frame('tree', `tree-bauble-${anchor === 'leftEar' ? 'left' : 'right'}`, {
      anchor, anchorRatio: { x: 0.5, y: 0.08 }, scale: 0.32,
      avatarBounds: [0.04, 0.01, 0.96, 0.98], order: 25, toggle: 'baubles',
    }),
  ),
  frame('tree', 'tree-lights', {
    opening: treeOpening, avatarBounds: [0.07, 0.20, 0.93, 0.94], order: 20, toggle: 'lights',
    animation: { glow: 'fairy-lights', glint: { x: 63 / 360, y: 127 / 360, radius: 0.023, offsetMs: 2400 } },
  }),
  frame('tree', 'tree-tinsel', {
    opening: treeOpening, avatarBounds: [0.05, 0.26, 0.95, 0.97], order: 18, requiresToggle: 'tinsel',
  }),
  frame('wreath', 'wreath', {
    opening: wreathOpening, avatarBounds: [0.01, 0.01, 0.99, 0.99],
    animation: { glint: { x: 178 / 360, y: 296 / 360, radius: 0.03, offsetMs: 3800 } },
  }),
  frame('wreath', 'wreath-baubles', {
    opening: wreathOpening, order: 20, toggle: 'baubles',
  }),
  frame('wreath', 'wreath-lights', {
    opening: wreathOpening, order: 21, toggle: 'lights',
  }),
  frame('globe', 'globe', {
    opening: globeOpening, rotation: 'none', anchorRatio: { x: 0.5, y: 146 / 360 },
    avatarBounds: [0.08, 0.01, 0.92, 0.985],
    animation: { snow: true, glint: { x: 81 / 360, y: 75 / 360, radius: 0.032, offsetMs: 4050 } },
  }),
  frame('globe', 'globe-sparkles', {
    opening: globeOpening, rotation: 'none', anchorRatio: { x: 0.5, y: 146 / 360 },
    order: 20, toggle: 'sparkles',
  }),
  frame('pudding', 'pudding-plate', {
    opening: puddingOpening, order: 5, toggle: 'plate', avatarBounds: [0.03, 0.80, 0.97, 0.99],
  }),
  frame('pudding', 'pudding', {
    opening: puddingOpening, avatarBounds: [0.05, 0.01, 0.95, 0.95],
    animation: {
      hollyAsset: 'art/deck-accessory-holly.svg',
      glint: { x: 163 / 360, y: 42 / 360, radius: 0.027, offsetMs: 4200 },
    },
  }),
];

/** Accessories for a character in painting order, respecting optional toggles. */
export function activeAccessories(
  character: CharacterId,
  toggles: Readonly<Record<string, boolean>>,
): readonly AccessorySpec[] {
  return ACCESSORIES.filter(
    (spec) =>
      spec.characters.includes(character) &&
      (!spec.toggle || toggles[spec.toggle] !== false) &&
      (!spec.requiresToggle || toggles[spec.requiresToggle] === true) &&
      (!spec.excludesToggle || toggles[spec.excludesToggle] !== true),
  ).sort((a, b) => a.order - b.order);
}

export function assetsForCharacter(character: CharacterId): string[] {
  return ACCESSORIES.filter((spec) => spec.characters.includes(character))
    .flatMap(({ asset, animation }) => animation?.hollyAsset ? [asset, animation.hollyAsset] : [asset]);
}
