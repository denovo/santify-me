import { describe, expect, it, vi } from 'vitest';
import {
  anchorPoint,
  avatarFraming,
  buildCoverTransform,
  buildCropTransform,
  deriveBodyPose,
  deriveFacePose,
  headOrientationFromMatrix,
  placeAccessory,
  rotateOffset,
} from './accessory-geometry';
import { ACCESSORIES, activeAccessories, DEFAULT_TOGGLES } from './accessory-catalog';
import { AppState } from './app-state.service';
import { FaceTracker } from './face-tracker.service';
import { smoothGroupPoses } from './smoothing';
import type { AccessorySpec, FacePose, Landmark } from './tracking.types';

function landmarks(overrides: Record<number, { x: number; y: number }>): Landmark[] {
  const points: Landmark[] = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
  for (const [index, point] of Object.entries(overrides)) points[Number(index)] = point;
  return points;
}

const FRONT = landmarks({
  234: { x: 0.4, y: 0.5 },
  454: { x: 0.6, y: 0.5 },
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
const ELF_EARS = ACCESSORIES.find((spec) => spec.id === 'elf-ears') as AccessorySpec;

function beardPoint(placed: ReturnType<typeof placeAccessory>, x: number, y: number) {
  return placed.mesh!.vertices.find(({ source }) => source.x === x && source.y === y)!.destination;
}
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

  it('keeps group edit keys when capture returns faces in a different order', () => {
    const left = { ...deriveFacePose(FRONT, 640, 480)!, trackId: 4 };
    const right = {
      ...deriveFacePose(FRONT.map(({ x, y }) => ({ x: x + 0.22, y })), 640, 480)!,
      trackId: 9,
    };
    const targetRight = deriveFacePose(FRONT.map(({ x, y }) => ({ x: x + 0.24, y })), 640, 480)!;
    const targetLeft = deriveFacePose(FRONT, 640, 480)!;
    expect(smoothGroupPoses([left, right], [targetRight, targetLeft])).toEqual([
      { ...targetRight, trackId: 9 },
      { ...targetLeft, trackId: 4 },
    ]);
  });

  it('keeps an edit attached through slow inference but lets a missing face age out', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const tracker = new FaceTracker(new AppState());
    const infer = vi.spyOn(tracker as unknown as { inferVideo(): FacePose[] | null }, 'inferVideo');
    const video = document.createElement('video');
    infer.mockReturnValue([pose]);
    const [first] = tracker.detectGroup(video, 1);
    expect(tracker.detectGroup(video, 2_001)[0].trackId).toBe(first.trackId);

    infer.mockReturnValue(null);
    expect(tracker.detectGroup(video, 4_001)[0].trackId).toBe(first.trackId);
    infer.mockReturnValue([]);
    for (let frame = 0; frame < 6; frame++) {
      expect(tracker.detectGroup(video, 5_001 + frame * 50)).toEqual([]);
    }
    infer.mockReturnValue([pose]);
    expect(tracker.detectGroup(video, 6_001)[0].trackId).not.toBe(first.trackId);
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

  it('places the elf ear roots just above both cheek landmarks on a tilted face', () => {
    const landmarks = [...FRONT];
    landmarks[234] = { x: 0.4, y: 0.45 };
    landmarks[454] = { x: 0.6, y: 0.55 };
    const pose = deriveFacePose(landmarks, 640, 480)!;
    const ears = placeAccessory({ ...pose, faceWidth: pose.faceWidth * 1.1 }, ELF_EARS, 360, 150);
    const scaledRoot = 100 * ears.width / 360;
    const centreX = ears.x + ears.pivotX;
    const centreY = ears.y + ears.pivotY;
    const lift = rotateOffset({ x: 0, y: -pose.faceWidth * 0.055 }, ears.rotation);
    expect(ears.pivotY / ears.height).toBeCloseTo(65 / 150);
    for (const [side, cheek] of [[-1, pose.leftCheek], [1, pose.rightCheek]] as const) {
      expect(centreX + side * scaledRoot * Math.cos(ears.rotation)).toBeCloseTo(cheek.x + lift.x);
      expect(centreY + side * scaledRoot * Math.sin(ears.rotation)).toBeCloseTo(cheek.y + lift.y);
    }
  });

  it('sways the original hats and antlers in both directions while keeping their bases fixed', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    for (const id of ['santa', 'subtle', 'rudolph', 'elf'] as const) {
      for (const realistic of [false, true]) {
        const spec = activeAccessories(id, { ...DEFAULT_TOGGLES, realistic })
          .find((layer) => layer.fit === 'headwear')!;
        const start = 5600 - spec.animation!.sway!.offsetMs;
        const vertices = (time: number) =>
          placeAccessory(pose, spec, 360, 300, 1, null, time).mesh!.vertices;
        const still = vertices(0);
        const right = vertices(start + 1850 * 0.25);
        const left = vertices(start + 1850 * 0.75);
        expect(right[1].destination.x).toBeGreaterThan(still[1].destination.x);
        expect(left[1].destination.x).toBeLessThan(still[1].destination.x);
        expect(right.slice(3)).toEqual(still.slice(3));
        expect(left.slice(3)).toEqual(still.slice(3));
        expect(vertices(start + 1850)).toEqual(still);
      }
    }
  });

  it('warps the beard around the jaw and extends it below the chin', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const placed = placeAccessory(pose, BEARD, 320, 250);
    const topLeft = beardPoint(placed, 15, 14);
    const topRight = beardPoint(placed, 305, 14);
    const leftMid = beardPoint(placed, 0, 120);
    const rightMid = beardPoint(placed, 320, 120);
    const lowerLeft = beardPoint(placed, 0, 190);
    const lowerRight = beardPoint(placed, 320, 190);
    const bottomLeft = beardPoint(placed, 0, 250);
    const bottomCentre = beardPoint(placed, 160, 250);
    const bottomRight = beardPoint(placed, 320, 250);
    const topWidth = topRight.x - topLeft.x;
    expect(placed.y + placed.pivotY).toBeCloseTo(
      pose.lowerLipEdge.y + BEARD.offset.y * pose.faceWidth,
      3,
    );
    expect(topLeft.x).toBeLessThan(pose.leftCheek.x);
    expect(topRight.x).toBeGreaterThan(pose.rightCheek.x);
    const topCentre = beardPoint(placed, 160, 44);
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

  it('keeps both beard tips at mid-ear height as the mouth opens and closes', () => {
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
    for (const pose of [closed, halfOpen, wideOpen]) {
      const beard = placeAccessory(pose, BEARD, 320, 250);
      const centre = beardPoint(beard, 160, 44);
      expect(beardPoint(beard, 15, 14).y).toBeCloseTo(pose.leftCheek.y);
      expect(beardPoint(beard, 305, 14).y).toBeCloseTo(pose.rightCheek.y);
      expect(beardPoint(beard, 70, 38).y).toBeLessThan(centre.y);
      expect(beardPoint(beard, 250, 38).y).toBeLessThan(centre.y);
      for (const [near, far] of [[138, 114], [182, 206]]) {
        const nearLip = beardPoint(beard, near, 44);
        const fartherFromLip = beardPoint(beard, far, 42);
        expect(nearLip.y).toBeLessThan(centre.y);
        expect(nearLip.y).toBeGreaterThan(centre.y - pose.faceWidth * 0.04);
        expect(fartherFromLip.y).toBeLessThan(nearLip.y);
      }
      expect(centre.y).toBeCloseTo(pose.lowerLipEdge.y + BEARD.offset.y * pose.faceWidth);
      expect(beardPoint(beard, 160, 250).y).toBeGreaterThan(pose.chin.y);
    }
  });

  it('compresses only the far beard edge when the head turns', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    const front = placeAccessory(pose, BEARD, 320, 250);
    const turned = placeAccessory({ ...pose, yaw: 0.7 }, BEARD, 320, 250);
    const frontSpan = beardPoint(front, 305, 14).x - beardPoint(front, 160, 44).x;
    const turnedSpan = beardPoint(turned, 305, 14).x - beardPoint(turned, 160, 44).x;
    expect(turnedSpan).toBeLessThan(frontSpan * 0.8);
  });
});

describe('view transforms', () => {
  it('estimates the crown and the hanging points of both earrings in face-local coordinates', () => {
    const front = deriveFacePose(FRONT, 640, 480)!;
    const pose = { ...front, roll: Math.PI / 6 };
    const crown = anchorPoint(pose, 'crown');
    const crownOffset = rotateOffset({ x: 0, y: -pose.faceHeight * 0.08 }, pose.roll);
    expect(crown.x - pose.topOfHead.x).toBeCloseTo(crownOffset.x);
    expect(crown.y - pose.topOfHead.y).toBeCloseTo(crownOffset.y);
    for (const [anchor, cheek, side] of [['leftEar', pose.leftCheek, -1], ['rightEar', pose.rightCheek, 1]] as const) {
      const ear = anchorPoint(pose, anchor);
      const offset = rotateOffset({ x: side * pose.faceWidth * 0.07, y: 0 }, pose.roll);
      expect(ear.x - cheek.x).toBeCloseTo(offset.x);
      expect(ear.y - cheek.y).toBeCloseTo(offset.y);
    }
  });

  it('scales the opening for tall and wide faces, with an upright, circular globe', () => {
    const pose = deriveFacePose(FRONT, 640, 480)!;
    for (const face of [
      { ...pose, faceWidth: 220, faceHeight: 180, roll: -0.4 },
      { ...pose, faceWidth: 125, faceHeight: 300, roll: 0.4 },
    ]) {
      for (const id of ['tree', 'wreath', 'globe', 'pudding'] as const) {
        const spec = activeAccessories(id, DEFAULT_TOGGLES).find((layer) => layer.id === id)!;
        const frame = placeAccessory(face, spec, 360, 360);
        expect(frame.width * spec.opening!.width).toBeGreaterThan(face.faceWidth);
        expect(frame.height * spec.opening!.height).toBeGreaterThan(face.faceHeight);
        expect(frame.rotation).toBe(id === 'globe' ? 0 : face.roll);
        expect(frame.x + frame.pivotX).toBeCloseTo(face.centre.x);
        expect(frame.y + frame.pivotY).toBeCloseTo(face.centre.y);
        if (id === 'globe') expect(frame.width).toBe(frame.height);
      }
    }
  });

  it('keeps painted artwork inside the avatar circle even when a face is near the source edge', () => {
    const face = deriveFacePose(FRONT.map(({ x, y }) => ({ x: x - 0.28, y: y - 0.12 })), 640, 480)!;
    const pose = { ...face, roll: 0.35 };
    for (const id of ['tree', 'wreath', 'globe', 'pudding'] as const) {
      const layers = activeAccessories(id, { ...DEFAULT_TOGGLES, tinsel: true })
        .map((spec) => placeAccessory(pose, spec, 360, spec.id === 'tree-star' ? 288 : 360));
      const crop = avatarFraming(layers, 1080)!;
      for (const layer of layers.filter(({ avatarBounds }) => avatarBounds)) {
        const [left, top, right, bottom] = layer.avatarBounds!;
        for (const [x, y] of [[left, top], [right, top], [left, bottom], [right, bottom]]) {
          const corner = rotateOffset({
            x: x * layer.width - layer.pivotX,
            y: y * layer.height - layer.pivotY,
          }, layer.rotation);
          const dx = (layer.x + layer.pivotX + corner.x) * crop.scale + crop.offsetX - 540;
          const dy = (layer.y + layer.pivotY + corner.y) * crop.scale + crop.offsetY - 540;
          expect(Math.hypot(dx, dy)).toBeLessThan(540);
        }
      }
    }
  });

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
