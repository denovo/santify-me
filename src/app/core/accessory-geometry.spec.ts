import { describe, expect, it } from 'vitest';
import {
  buildCoverTransform,
  buildCropTransform,
  deriveBodyPose,
  deriveFacePose,
  headOrientationFromMatrix,
  placeAccessory,
  rotateOffset,
} from './accessory-geometry';
import { ACCESSORIES } from './accessory-catalog';
import { smoothGroupPoses } from './smoothing';
import type { AccessorySpec, Landmark } from './tracking.types';

function landmarks(overrides: Record<number, { x: number; y: number }>): Landmark[] {
  const points: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  for (const [index, point] of Object.entries(overrides)) points[Number(index)] = point;
  return points;
}

const FRONT = landmarks({
  234: { x: 0.4, y: 0.5 },
  454: { x: 0.6, y: 0.5 },
  93: { x: 0.405, y: 0.545 },
  323: { x: 0.595, y: 0.55 },
  103: { x: 0.43, y: 0.3 },
  332: { x: 0.57, y: 0.3 },
  10: { x: 0.5, y: 0.2 },
  152: { x: 0.5, y: 0.8 },
  172: { x: 0.42, y: 0.69 },
  397: { x: 0.58, y: 0.69 },
  149: { x: 0.46, y: 0.76 },
  378: { x: 0.54, y: 0.76 },
  1: { x: 0.5, y: 0.55 },
  2: { x: 0.5, y: 0.565 },
  168: { x: 0.5, y: 0.42 },
  33: { x: 0.43, y: 0.42 },
  133: { x: 0.48, y: 0.42 },
  362: { x: 0.52, y: 0.42 },
  263: { x: 0.57, y: 0.42 },
  13: { x: 0.5, y: 0.61 },
  14: { x: 0.5, y: 0.611 },
  17: { x: 0.5, y: 0.65 },
  61: { x: 0.46, y: 0.62 },
  291: { x: 0.54, y: 0.62 },
});

const HAT = ACCESSORIES.find((spec) => spec.id === 'santa-hat') as AccessorySpec;
const BEARD = ACCESSORIES.find((spec) => spec.id === 'beard') as AccessorySpec;
const MOUSTACHE = ACCESSORIES.find((spec) => spec.id === 'moustache') as AccessorySpec;
const OUTFIT = ACCESSORIES.find((spec) => spec.id === 'santa-outfit') as AccessorySpec;

describe('smoothGroupPoses', () => {
  it('follows nearby faces when the detector reorders them and someone new enters', () => {
    const faceAt = (x: number) =>
      deriveFacePose(FRONT.map((point) => ({ ...point, x: point.x + x })), 640, 480)!;
    const left = faceAt(-0.2);
    const right = faceAt(0.2);
    const movedRight = faceAt(0.21);
    const movedLeft = faceAt(-0.19);
    const newcomer = faceAt(0);

    const [first, second, third] = smoothGroupPoses(
      [left, right],
      [movedRight, newcomer, movedLeft],
      16,
    );
    expect(first.centre.x).toBeGreaterThan(right.centre.x);
    expect(first.centre.x).toBeLessThan(movedRight.centre.x);
    expect(second).toBe(newcomer);
    expect(third.centre.x).toBeGreaterThan(left.centre.x);
    expect(third.centre.x).toBeLessThan(movedLeft.centre.x);
    expect(smoothGroupPoses([first, second, third], [], 16)).toEqual([]);
  });
});

describe('deriveFacePose', () => {
  it('derives geometry in source pixels from normalised landmarks', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    expect(pose).not.toBeNull();
    expect(pose.leftCheek).toEqual({ x: 256, y: 240 });
    expect(pose.rightCheek).toEqual({ x: 384, y: 240 });
    expect(pose.topOfHead).toEqual({ x: 320, y: 96 });
    expect(pose.faceWidth).toBeCloseTo(128, 4);
    expect(pose.faceHeight).toBeCloseTo(288, 4);
    expect(pose.roll).toBeCloseTo(0, 6);
  });

  it('measures head roll from the more stable eye line', () => {
    const tilted = landmarks({
      ...Object.fromEntries(FRONT.map((point, index) => [index, point])),
      362: { x: 0.52, y: 0.48 },
      263: { x: 0.57, y: 0.48 },
    });
    const pose = deriveFacePose(tilted, 640, 480)!;
    expect(pose.roll).toBeGreaterThan(0.1);
  });

  it('rejects incomplete or implausible detections', () => {
    expect(deriveFacePose([], 640, 480)).toBeNull();
    expect(deriveFacePose(landmarks({ 234: { x: 0.01, y: 0.5 } }), 640, 480)).toBeNull();
  });

  it('uses MediaPipe canonical transform data for 3D head orientation', () => {
    const yaw = 0.42;
    const cosine = Math.cos(yaw);
    const sine = Math.sin(yaw);
    const orientation = headOrientationFromMatrix(
      {
        rows: 4,
        columns: 4,
        // Column-major rotation around the Y axis.
        data: [
          cosine, 0, -sine, 0,
          0, 1, 0, 0,
          sine, 0, cosine, 0,
          0, 0, 0, 1,
        ],
      },
      0,
      yaw,
    )!;
    expect(orientation.yaw).toBeCloseTo(yaw, 5);
    expect(orientation.pitch).toBeCloseTo(0, 5);
    expect(orientation.roll).toBeCloseTo(0, 5);
  });
});

describe('deriveBodyPose', () => {
  it('derives shoulder geometry for outfit placement', () => {
    const bodyLandmarks = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.5,
      visibility: 1,
    }));
    bodyLandmarks[11] = { x: 0.3, y: 0.36, visibility: 1 };
    bodyLandmarks[12] = { x: 0.7, y: 0.38, visibility: 1 };
    bodyLandmarks[23] = { x: 0.4, y: 0.76, visibility: 1 };
    bodyLandmarks[24] = { x: 0.6, y: 0.78, visibility: 1 };
    const body = deriveBodyPose(bodyLandmarks, 1000, 800)!;
    expect(body.shoulderCentre).toEqual({ x: 500, y: 296 });
    expect(body.shoulderWidth).toBeCloseTo(400.32, 1);
    expect(body.roll).toBeGreaterThan(0);
  });
});

describe('placeAccessory', () => {
  it('places the hat brim on the forehead using its anchor ratio', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const placed = placeAccessory(pose, HAT, 300, 240);
    expect(placed.width).toBeCloseTo(HAT.scale * 128, 4);
    expect(placed.height).toBeGreaterThan(placed.width * (240 / 300));
    expect(placed.height).toBeLessThan(placed.width * (240 / 300) + pose.faceHeight * 0.1);
    expect(placed.mesh?.vertices).toHaveLength(9);
    expect(placed.sheen).toBe(true);
    // The brim pivot lands on the forehead anchor plus its face-local offset.
    expect(placed.y + placed.pivotY).toBeCloseTo(96 + HAT.offset.y * 128, 3);
    expect(placed.x + placed.pivotX).toBeCloseTo(320, 3);
    expect(placed.rotation).toBeCloseTo(0, 6);
  });

  it('rotates offsets with the face instead of floating horizontally', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const rotated = rotateOffset({ x: 10, y: 0 }, Math.PI / 2);
    expect(rotated.x).toBeCloseTo(0, 6);
    expect(rotated.y).toBeCloseTo(10, 6);
    const tilted = placeAccessory(
      {
        ...pose,
        foreheadLeft: { x: pose.foreheadLeft.x, y: pose.foreheadLeft.y - 10 },
        foreheadRight: { x: pose.foreheadRight.x, y: pose.foreheadRight.y + 10 },
        roll: 0.3,
      },
      HAT,
      300,
      240,
    );
    const leftBrim = tilted.mesh!.vertices[3].destination;
    const rightBrim = tilted.mesh!.vertices[5].destination;
    expect(Math.atan2(rightBrim.y - leftBrim.y, rightBrim.x - leftBrim.x)).toBeGreaterThan(0.1);
  });

  it('sizes and rotates an outfit from the measured shoulders', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const body = {
      leftShoulder: { x: 180, y: 320 },
      rightShoulder: { x: 460, y: 340 },
      shoulderCentre: { x: 320, y: 330 },
      leftHip: { x: 220, y: 470 },
      rightHip: { x: 420, y: 470 },
      hipCentre: { x: 320, y: 470 },
      shoulderWidth: Math.hypot(280, 20),
      torsoHeight: 140,
      roll: Math.atan2(20, 280),
    };
    const placed = placeAccessory(pose, OUTFIT, 700, 640, 1, body);
    expect(placed.width).toBeCloseTo(OUTFIT.scale * body.shoulderWidth, 4);
    expect(placed.rotation).toBeCloseTo(body.roll, 6);
    const offset = OUTFIT.offset.y * body.shoulderWidth;
    expect(placed.x + placed.pivotX).toBeCloseTo(320 - Math.sin(body.roll) * offset, 4);
    expect(placed.y + placed.pivotY).toBeCloseTo(330 + Math.cos(body.roll) * offset, 4);
  });

  it('warps the beard around the jaw and extends it below the chin', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const placed = placeAccessory(pose, BEARD, 320, 250);
    expect(placed.mesh?.vertices).toHaveLength(15);
    expect(placed.mesh?.triangles).toHaveLength(16);
    const topLeft = placed.mesh!.vertices[3].destination;
    const topRight = placed.mesh!.vertices[5].destination;
    const leftMid = placed.mesh!.vertices[6].destination;
    const rightMid = placed.mesh!.vertices[8].destination;
    const lowerLeft = placed.mesh!.vertices[9].destination;
    const lowerRight = placed.mesh!.vertices[11].destination;
    const bottomLeft = placed.mesh!.vertices[12].destination;
    const bottomCentre = placed.mesh!.vertices[13].destination;
    const bottomRight = placed.mesh!.vertices[14].destination;
    const topWidth = topRight.x - topLeft.x;
    expect(placed.y + placed.pivotY).toBeCloseTo(
      pose.lowerLipEdge.y + BEARD.offset.y * pose.faceWidth,
      3,
    );
    expect(topLeft.x).toBeLessThan(pose.leftCheek.x - pose.faceWidth * 0.1);
    expect(topRight.x).toBeGreaterThan(pose.rightCheek.x + pose.faceWidth * 0.1);
    const topCentre = placed.mesh!.vertices[4].destination;
    expect(topLeft.y).toBeLessThan(topCentre.y - pose.faceHeight * 0.06);
    expect(topRight.y).toBeLessThan(topCentre.y - pose.faceHeight * 0.06);
    expect(rightMid.x - leftMid.x).toBeGreaterThan(topWidth * 0.82);
    expect(lowerLeft.x).toBeLessThan(pose.lowerJawLeft.x);
    expect(lowerRight.x).toBeGreaterThan(pose.lowerJawRight.x);
    expect(bottomRight.x - bottomLeft.x).toBeGreaterThan(topWidth * 0.72);
    expect(bottomCentre.y).toBeGreaterThan(pose.chin.y + pose.faceHeight * 0.25);
    expect(bottomCentre.y - bottomLeft.y).toBeGreaterThan(pose.faceHeight * 0.05);
    expect(bottomCentre.y - bottomLeft.y).toBeLessThan(pose.faceHeight * 0.11);
  });

  it('anchors the moustache at the nose and separates both pieces of facial hair as the jaw opens', () => {
    const closed = deriveFacePose(FRONT, 640, 480)!;
    const openLandmarks = [...FRONT];
    openLandmarks[13] = { x: 0.5, y: 0.605 };
    openLandmarks[14] = { x: 0.5, y: 0.69 };
    openLandmarks[17] = { x: 0.5, y: 0.72 };
    openLandmarks[152] = { x: 0.5, y: 0.86 };
    const open = deriveFacePose(openLandmarks, 640, 480)!;
    const moustacheClosed = placeAccessory(closed, MOUSTACHE, 180, 80);
    const moustacheOpen = placeAccessory(open, MOUSTACHE, 180, 80);
    const beardClosed = placeAccessory(closed, BEARD, 320, 250);
    const beardOpen = placeAccessory(open, BEARD, 320, 250);

    expect(moustacheOpen.x + moustacheOpen.pivotX).toBeCloseTo(open.noseBase.x);
    expect(moustacheOpen.y + moustacheOpen.pivotY).toBeGreaterThan(open.noseBase.y);
    expect(moustacheOpen.y + moustacheOpen.pivotY)
      .toBeLessThan(moustacheClosed.y + moustacheClosed.pivotY);
    expect(beardOpen.y + beardOpen.pivotY).toBeGreaterThan(open.lowerLipEdge.y);
    expect(beardOpen.y + beardOpen.pivotY - beardClosed.y - beardClosed.pivotY)
      .toBeCloseTo(open.lowerLipEdge.y - closed.lowerLipEdge.y);
    expect(moustacheClosed.mouthCutout).toBeUndefined();
    expect(beardClosed.mouthCutout).toBeUndefined();
    expect(moustacheOpen.mouthCutout).toBe(open.mouthOpening);
    expect(beardOpen.mouthCutout).toBe(open.mouthOpening);
    expect(open.mouthOpening).toContainEqual(open.upperLip);
    expect(open.mouthOpening).toContainEqual(open.lowerLip);
  });

  it('keeps the open beard attached at the ears while its centre follows the jaw', () => {
    const closed = deriveFacePose(FRONT, 640, 480)!;
    const halfOpen = {
      ...closed,
      lowerLip: { ...closed.lowerLip, y: closed.upperLip.y + closed.faceWidth * 0.12 },
      lowerLipEdge: { ...closed.lowerLipEdge, y: closed.lowerLipEdge.y + 15 },
    };
    const wideOpen = {
      ...halfOpen,
      lowerLip: { ...halfOpen.lowerLip, y: closed.upperLip.y + closed.faceWidth * 0.25 },
      lowerLipEdge: { ...closed.lowerLipEdge, y: closed.lowerLipEdge.y + 32 },
      chin: { ...closed.chin, y: closed.chin.y + 36 },
    };
    const closedBeard = placeAccessory(closed, BEARD, 320, 250);
    const halfMesh = placeAccessory(halfOpen, BEARD, 320, 250).mesh!;
    const wideMesh = placeAccessory(wideOpen, BEARD, 320, 250).mesh!;
    const upperEdge = (mesh: typeof wideMesh) => mesh.vertices
      .filter(({ source }) => source.y > 0 && source.y < 50)
      .map(({ destination }) => destination);
    const rim = upperEdge(wideMesh);
    const leftEar = rim[1];
    const centre = rim[6];
    const rightEar = rim[11];
    expect(closedBeard.mesh?.vertices).toHaveLength(15);
    expect(upperEdge(halfMesh)[1].y).toBeLessThan(closedBeard.mesh!.vertices[3].destination.y);
    expect(leftEar.y).toBeLessThan(upperEdge(halfMesh)[1].y);
    expect(leftEar.y).toBeCloseTo(wideOpen.leftEarBase.y);
    expect(rightEar.y).toBeCloseTo(wideOpen.rightEarBase.y);
    expect(rim[3].y).toBeLessThan(rim[5].y);
    expect(rim[9].y).toBeLessThan(rim[7].y);
    expect(rim[5].y).toBeCloseTo(centre.y);
    expect(rim[7].y).toBeCloseTo(centre.y);
    expect(centre.y).toBeGreaterThan(wideOpen.lowerLipEdge.y);
    expect(wideMesh.vertices.at(-3)?.destination.y).toBeGreaterThan(wideOpen.chin.y);
    expect(placeAccessory(closed, BEARD, 320, 250)).toEqual(closedBeard);
  });

  it('compresses only the far beard edge when the head turns', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const front = placeAccessory(pose, BEARD, 320, 250);
    const turned = placeAccessory({ ...pose, yaw: 0.7 }, BEARD, 320, 250);
    const frontCentre = front.mesh!.vertices[4].destination;
    const frontRight = front.mesh!.vertices[5].destination;
    const turnedCentre = turned.mesh!.vertices[4].destination;
    const turnedRight = turned.mesh!.vertices[5].destination;
    const frontSpan = Math.hypot(
      frontRight.x - frontCentre.x,
      frontRight.y - frontCentre.y,
    );
    const turnedSpan = Math.hypot(
      turnedRight.x - turnedCentre.x,
      turnedRight.y - turnedCentre.y,
    );
    expect(turnedSpan).toBeLessThan(frontSpan * 0.8);
  });
});

describe('view transforms', () => {
  it('builds a square cover transform', () => {
    expect(buildCoverTransform(640, 480, 720, 720)).toEqual({
      scale: 1.5,
      offsetX: -120,
      offsetY: 0,
    });
  });

  it('builds a face-centred crop with headroom, clamped to the source', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const result = buildCropTransform(640, 480, 1080, pose);
    expect(result.crop.x).toBeCloseTo(80, 4);
    expect(result.crop.y).toBeCloseTo(0, 4);
    expect(result.crop.size).toBeCloseTo(480, 4);
    expect(result.scale).toBeCloseTo(1080 / 480, 4);
    expect(result.offsetX).toBeCloseTo(-180, 4);
  });
});
