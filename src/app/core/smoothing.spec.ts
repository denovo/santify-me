import { describe, expect, it } from 'vitest';
import { interpolateAngle } from './accessory-geometry';
import { shortestAngleDelta, smoothPose, smoothValue } from './smoothing';
import type { FacePose } from './tracking.types';

const pose = (roll: number, x = 100): FacePose => ({
  centre: { x, y: 100 },
  leftCheek: { x: x - 40, y: 100 },
  rightCheek: { x: x + 40, y: 100 },
  leftEarBase: { x: x - 38, y: 110 },
  rightEarBase: { x: x + 38, y: 110 },
  foreheadLeft: { x: x - 29, y: 55 },
  foreheadRight: { x: x + 29, y: 55 },
  topOfHead: { x, y: 40 },
  chin: { x, y: 160 },
  leftJaw: { x: x - 34, y: 135 },
  rightJaw: { x: x + 34, y: 135 },
  lowerJawLeft: { x: x - 20, y: 151 },
  lowerJawRight: { x: x + 20, y: 151 },
  noseTip: { x, y: 110 },
  noseBase: { x, y: 114 },
  betweenEyes: { x, y: 85 },
  leftMouth: { x: x - 16, y: 125 },
  rightMouth: { x: x + 16, y: 125 },
  upperLip: { x, y: 125 },
  lowerLip: { x, y: 130 },
  lowerLipEdge: { x, y: 132 },
  mouthOpening: [],
  mouthCentre: { x, y: 125 },
  earCentre: { x, y: 100 },
  faceWidth: 80,
  faceHeight: 120,
  foreheadWidth: 58,
  jawWidth: 68,
  mouthWidth: 32,
  mouthToChin: 30,
  roll,
  yaw: 0,
  pitch: 0,
});

describe('angle helpers', () => {
  it('takes the shortest path across the 180 degree seam', () => {
    expect(shortestAngleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 6);
    expect(shortestAngleDelta(-Math.PI + 0.1, Math.PI - 0.1)).toBeCloseTo(-0.2, 6);
  });

  it('interpolates angles without spinning', () => {
    expect(interpolateAngle(Math.PI - 0.1, -Math.PI + 0.1, 0.5)).toBeGreaterThan(Math.PI - 0.1);
  });
});

describe('smoothing', () => {
  it('moves gradually toward a target and converges over repeated frames', () => {
    expect(smoothValue(0, 100, 16, 55)).toBeGreaterThan(0);
    expect(smoothValue(0, 100, 16, 55)).toBeLessThan(100);
    let value = 0;
    for (let i = 0; i < 40; i++) value = smoothValue(value, 100, 16, 55);
    expect(value).toBeCloseTo(100, 2);
  });

  it('smooths pose position, scale and roll together', () => {
    const result = smoothPose(pose(0, 100), pose(0.4, 140), 16);
    expect(result.centre.x).toBeGreaterThan(100);
    expect(result.centre.x).toBeLessThan(140);
    expect(result.faceWidth).toBe(80);
    expect(result.roll).toBeGreaterThan(0);
    expect(result.roll).toBeLessThan(0.4);
  });

  it('clamps large frame deltas to keep behaviour stable', () => {
    expect(smoothValue(0, 100, 5000, 55)).toBeCloseTo(smoothValue(0, 100, 100, 55), 6);
  });
});
