import type { AccessorySpec } from './tracking.types';

export type CharacterId = 'santa' | 'subtle' | 'rudolph' | 'elf';
export type ToggleId = 'beard' | 'moustache' | 'cheeks' | 'ears' | 'realistic' | 'outfit';

export interface CharacterInfo {
  id: CharacterId;
  label: string;
  tagline: string;
  portrait: string;
  toggles: readonly ToggleId[];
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
];

export const TOGGLE_LABELS: Record<ToggleId, string> = {
  beard: 'Fluffy beard',
  moustache: 'Moustache',
  cheeks: 'Rosy cheeks',
  ears: 'Cartoon ears',
  realistic: 'Realistic style',
  outfit: 'Festive outfit',
};

export const DEFAULT_TOGGLES: Record<ToggleId, boolean> = {
  beard: true,
  moustache: true,
  cheeks: false,
  ears: true,
  realistic: false,
  outfit: false,
};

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
  return activeAccessories(character, {
    beard: true,
    moustache: true,
    cheeks: true,
    ears: true,
  }).map((spec) => spec.asset);
}
