import { shortestAngleDelta } from './smoothing';
import type {
  AccessoryMesh,
  AccessorySpec,
  AnchorId,
  BodyPose,
  CropTransform,
  FacePose,
  FaceTransformMatrix,
  Landmark,
  PlacedAccessory,
  Point,
  SceneTransform,
} from './tracking.types';

const MIN_LANDMARKS = 468;
const INNER_LIP = [78, 80, 82, 13, 312, 310, 308, 318, 317, 14, 87, 88];
// Points on the painted upper edge of accessory-beard.svg (320 × 250).
// Sample the rim itself so the warp curves the outline rather than the image bounds.
const BEARD_RIM = [
  [0, 14], [15, 14], [34, 30], [70, 38], [114, 42], [138, 44], [160, 44],
  [182, 44], [206, 42], [250, 38], [286, 30], [305, 14], [320, 14],
].map(([x, y]) => ({ x: x / 320, y: y / 250 }));
const BEARD_COLUMNS = BEARD_RIM.map(({ x }) => x);
const BEARD_RIM_ROW = BEARD_RIM.map(({ y }) => y);

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function add(a: Point, b: Point): Point {
  return { x: a.x + b.x, y: a.y + b.y };
}

function subtract(a: Point, b: Point): Point {
  return { x: a.x - b.x, y: a.y - b.y };
}

function multiply(point: Point, value: number): Point {
  return { x: point.x * value, y: point.y * value };
}

function dot(a: Point, b: Point): number {
  return a.x * b.x + a.y * b.y;
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function interpolatePoint(a: Point, b: Point, t: number): Point {
  return add(a, multiply(subtract(b, a), t));
}

function unit(from: Point, to: Point, fallbackAngle = 0): Point {
  const delta = subtract(to, from);
  const length = Math.hypot(delta.x, delta.y);
  return length > 0.001
    ? { x: delta.x / length, y: delta.y / length }
    : { x: Math.cos(fallbackAngle), y: Math.sin(fallbackAngle) };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface HeadOrientation {
  yaw: number;
  pitch: number;
  roll: number;
}

/**
 * Extract head orientation from MediaPipe's canonical-face transform.
 * Matrix layouts have differed between bindings, so both layouts are considered
 * and the candidate whose Z rotation agrees with the observed eye line wins.
 */
export function headOrientationFromMatrix(
  matrix: FaceTransformMatrix | null | undefined,
  eyeRoll: number,
  landmarkYaw = 0,
): HeadOrientation | null {
  if (!matrix || matrix.rows !== 4 || matrix.columns !== 4 || matrix.data.length < 16) {
    return null;
  }
  const candidates: HeadOrientation[] = [];
  for (const columnMajor of [true, false]) {
    const at = (row: number, column: number): number =>
      matrix.data[columnMajor ? column * 4 + row : row * 4 + column] ?? 0;
    const columnLength = (column: number): number =>
      Math.hypot(at(0, column), at(1, column), at(2, column)) || 1;
    const r = (row: number, column: number): number => at(row, column) / columnLength(column);
    const yaw = Math.asin(clamp(-r(2, 0), -1, 1));
    const pitch = Math.atan2(r(2, 1), r(2, 2));
    const roll = Math.atan2(r(1, 0), r(0, 0));
    if ([yaw, pitch, roll].every(Number.isFinite)) candidates.push({ yaw, pitch, roll });
  }
  if (!candidates.length) return null;
  const best = candidates.reduce((current, candidate) =>
    Math.abs(shortestAngleDelta(eyeRoll, candidate.roll)) <
    Math.abs(shortestAngleDelta(eyeRoll, current.roll))
      ? candidate
      : current,
  );
  let yaw = best.yaw;
  if (Math.abs(landmarkYaw) > 0.08 && Math.sign(yaw) !== Math.sign(landmarkYaw)) yaw *= -1;
  return {
    yaw: clamp(yaw, -1.15, 1.15),
    pitch: clamp(best.pitch, -0.9, 0.9),
    roll:
      Math.abs(shortestAngleDelta(eyeRoll, best.roll)) < 0.35
        ? eyeRoll + shortestAngleDelta(eyeRoll, best.roll) * 0.2
        : eyeRoll,
  };
}

/**
 * Convert normalised MediaPipe landmarks into facial geometry in source pixels.
 * Returns null for incomplete or implausible detections. No identity is retained.
 */
export function deriveFacePose(
  landmarks: readonly Landmark[],
  sourceWidth: number,
  sourceHeight: number,
  transformMatrix?: FaceTransformMatrix | null,
): FacePose | null {
  if (landmarks.length < MIN_LANDMARKS) return null;
  const p = (index: number): Point => ({
    x: landmarks[index].x * sourceWidth,
    y: landmarks[index].y * sourceHeight,
  });

  const leftCheek = p(234);
  const rightCheek = p(454);
  const foreheadLeft = p(103);
  const foreheadRight = p(332);
  const topOfHead = p(10);
  const chin = p(152);
  const leftJaw = p(172);
  const rightJaw = p(397);
  const lowerJawLeft = p(149);
  const lowerJawRight = p(378);
  const noseTip = p(1);
  const noseBase = p(2);
  const betweenEyes = p(168);
  const upperLip = p(13);
  const lowerLip = p(14);
  const leftMouth = p(61);
  const rightMouth = p(291);
  const mouthCentre = {
    x: (upperLip.x + lowerLip.x) / 2,
    y: (upperLip.y + lowerLip.y) / 2,
  };
  const earCentre = {
    x: (leftCheek.x + rightCheek.x) / 2,
    y: (leftCheek.y + rightCheek.y) / 2,
  };
  const leftEye = {
    x: (p(33).x + p(133).x) / 2,
    y: (p(33).y + p(133).y) / 2,
  };
  const rightEye = {
    x: (p(362).x + p(263).x) / 2,
    y: (p(362).y + p(263).y) / 2,
  };

  const faceWidth = distance(leftCheek, rightCheek);
  const faceHeight = distance(topOfHead, chin);
  const foreheadWidth = distance(foreheadLeft, foreheadRight);
  const jawWidth = distance(leftJaw, rightJaw);
  const mouthWidth = distance(leftMouth, rightMouth);
  const mouthToChin = distance(lowerLip, chin);
  if (
    !Number.isFinite(faceWidth) ||
    !Number.isFinite(faceHeight) ||
    faceWidth < sourceWidth * 0.06 ||
    faceWidth > sourceWidth * 0.95 ||
    faceHeight < sourceHeight * 0.06 ||
    faceHeight > sourceHeight * 1.2
  ) {
    return null;
  }
  const eyeRoll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x);
  const horizontal = unit(leftCheek, rightCheek, eyeRoll);
  const landmarkYaw = clamp(
    dot(subtract(noseTip, midpoint(leftCheek, rightCheek)), horizontal) / (faceWidth * 0.28),
    -1,
    1,
  ) * 0.85;
  const orientation = headOrientationFromMatrix(transformMatrix, eyeRoll, landmarkYaw);

  return {
    centre: { x: (leftCheek.x + rightCheek.x) / 2, y: (topOfHead.y + chin.y) / 2 },
    leftCheek,
    rightCheek,
    foreheadLeft,
    foreheadRight,
    topOfHead,
    chin,
    leftJaw,
    rightJaw,
    lowerJawLeft,
    lowerJawRight,
    noseTip,
    noseBase,
    betweenEyes,
    leftMouth,
    rightMouth,
    upperLip,
    lowerLip,
    lowerLipEdge: p(17),
    mouthOpening: INNER_LIP.map(p),
    mouthCentre,
    earCentre,
    faceWidth,
    faceHeight,
    foreheadWidth: foreheadWidth > faceWidth * 0.2 ? foreheadWidth : faceWidth * 0.72,
    jawWidth: jawWidth > faceWidth * 0.2 ? jawWidth : faceWidth * 0.86,
    mouthWidth,
    mouthToChin,
    roll: orientation?.roll ?? eyeRoll,
    yaw: orientation?.yaw ?? landmarkYaw,
    pitch: orientation?.pitch ?? 0,
  };
}

/** Convert MediaPipe Pose landmarks into upper-body geometry in source pixels. */
export function deriveBodyPose(
  landmarks: readonly Landmark[],
  sourceWidth: number,
  sourceHeight: number,
): BodyPose | null {
  if (landmarks.length < 25) return null;
  const p = (index: number): Point => ({
    x: landmarks[index].x * sourceWidth,
    y: landmarks[index].y * sourceHeight,
  });
  const visible = (index: number): boolean => (landmarks[index].visibility ?? 1) >= 0.35;
  if (![11, 12, 23, 24].every(visible)) return null;

  const leftShoulder = p(11);
  const rightShoulder = p(12);
  const leftHip = p(23);
  const rightHip = p(24);
  const shoulderCentre = {
    x: (leftShoulder.x + rightShoulder.x) / 2,
    y: (leftShoulder.y + rightShoulder.y) / 2,
  };
  const hipCentre = {
    x: (leftHip.x + rightHip.x) / 2,
    y: (leftHip.y + rightHip.y) / 2,
  };
  const shoulderWidth = distance(leftShoulder, rightShoulder);
  const torsoHeight = distance(shoulderCentre, hipCentre);
  if (
    !Number.isFinite(shoulderWidth) ||
    !Number.isFinite(torsoHeight) ||
    shoulderWidth < sourceWidth * 0.08 ||
    shoulderWidth > sourceWidth * 1.1
  ) {
    return null;
  }
  return {
    leftShoulder,
    rightShoulder,
    shoulderCentre,
    leftHip,
    rightHip,
    hipCentre,
    shoulderWidth,
    torsoHeight,
    roll: Math.atan2(rightShoulder.y - leftShoulder.y, rightShoulder.x - leftShoulder.x),
  };
}

/** A proportional fallback for portraits where the shoulders are outside the pose model's view. */
export function bodyPoseFromFace(pose: FacePose): BodyPose {
  const shoulderWidth = pose.faceWidth * 2.05;
  const shoulderCentre = {
    x: pose.centre.x,
    y: pose.chin.y + pose.faceHeight * 0.48,
  };
  const half = shoulderWidth / 2;
  const torsoHeight = pose.faceHeight * 1.45;
  return {
    leftShoulder: { x: shoulderCentre.x - half, y: shoulderCentre.y },
    rightShoulder: { x: shoulderCentre.x + half, y: shoulderCentre.y },
    shoulderCentre,
    leftHip: { x: shoulderCentre.x - half * 0.72, y: shoulderCentre.y + torsoHeight },
    rightHip: { x: shoulderCentre.x + half * 0.72, y: shoulderCentre.y + torsoHeight },
    hipCentre: { x: shoulderCentre.x, y: shoulderCentre.y + torsoHeight },
    shoulderWidth,
    torsoHeight,
    roll: pose.roll * 0.35,
  };
}

export function anchorPoint(pose: FacePose, anchor: AnchorId, bodyPose?: BodyPose | null): Point {
  if (anchor === 'shoulderCentre') {
    return (bodyPose ?? bodyPoseFromFace(pose)).shoulderCentre;
  }
  if (anchor === 'crown') {
    return add(pose.topOfHead, rotateOffset({ x: 0, y: -pose.faceHeight * 0.08 }, pose.roll));
  }
  if (anchor === 'leftEar' || anchor === 'rightEar') {
    const outward = anchor === 'leftEar' ? -1 : 1;
    const cheek = anchor === 'leftEar' ? pose.leftCheek : pose.rightCheek;
    return add(cheek, rotateOffset({ x: outward * pose.faceWidth * 0.07, y: 0 }, pose.roll));
  }
  return pose[anchor];
}

/** Rotate an face-local offset into source space. +y points down the face. */
export function rotateOffset(offset: Point, roll: number): Point {
  const cos = Math.cos(roll);
  const sin = Math.sin(roll);
  return { x: offset.x * cos - offset.y * sin, y: offset.x * sin + offset.y * cos };
}

function rotationFor(spec: AccessorySpec, pose: FacePose, bodyPose?: BodyPose | null): number {
  if (spec.rotation === 'face') return pose.roll;
  if (spec.rotation === 'cheeks') {
    const line = subtract(pose.rightCheek, pose.leftCheek);
    return Math.atan2(line.y, line.x);
  }
  if (spec.rotation === 'body') return (bodyPose ?? bodyPoseFromFace(pose)).roll;
  if (spec.rotation === 'none') return 0;
  return spec.rotation;
}

function meshBounds(mesh: AccessoryMesh): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const xs = mesh.vertices.map((vertex) => vertex.destination.x);
  const ys = mesh.vertices.map((vertex) => vertex.destination.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return {
    x,
    y,
    width: Math.max(...xs) - x,
    height: Math.max(...ys) - y,
  };
}

function gridMesh(
  imageWidth: number,
  imageHeight: number,
  sourceRows: readonly (number | readonly number[])[],
  destinationRows: readonly (readonly Point[])[],
  sourceColumns = [0, 0.5, 1],
): AccessoryMesh {
  const vertices = sourceRows.flatMap((sourceY, row) =>
    sourceColumns.map((sourceX, column) => ({
      source: {
        x: sourceX * imageWidth,
        y: (typeof sourceY === 'number' ? sourceY : sourceY[column]) * imageHeight,
      },
      destination: destinationRows[row][column],
    })),
  );
  const triangles: [number, number, number][] = [];
  const stride = sourceColumns.length;
  for (let row = 0; row < sourceRows.length - 1; row++) {
    for (let column = 0; column < stride - 1; column++) {
      const topLeft = row * stride + column;
      const bottomLeft = (row + 1) * stride + column;
      triangles.push(
        [topLeft, bottomLeft, topLeft + 1],
        [topLeft + 1, bottomLeft, bottomLeft + 1],
      );
    }
  }
  return { vertices, triangles };
}

function meshPlacement(
  spec: AccessorySpec,
  mesh: AccessoryMesh,
  anchor: Point,
  opacity: number,
): PlacedAccessory {
  const scale = spec.adjustment?.scale ?? 1;
  const angle = spec.adjustment?.angle ?? 0;
  if (scale !== 1 || angle !== 0) {
    const cos = Math.cos(angle) * scale;
    const sin = Math.sin(angle) * scale;
    mesh = {
      ...mesh,
      vertices: mesh.vertices.map(({ source, destination }) => {
        const { x, y } = subtract(destination, anchor);
        return {
          source,
          destination: { x: anchor.x + x * cos - y * sin, y: anchor.y + x * sin + y * cos },
        };
      }),
    };
  }
  const bounds = meshBounds(mesh);
  return {
    id: spec.id,
    asset: spec.asset,
    ...bounds,
    pivotX: anchor.x - bounds.x,
    pivotY: anchor.y - bounds.y,
    rotation: 0,
    opacity,
    mesh,
    sheen: spec.fit === 'headwear',
  };
}

function placeHeadwear(
  pose: FacePose,
  spec: AccessorySpec,
  imageWidth: number,
  imageHeight: number,
  opacity: number,
  animationTimeMs: number,
): PlacedAccessory {
  const horizontal = unit(pose.foreheadLeft, pose.foreheadRight, pose.roll);
  const vertical = { x: -horizontal.y, y: horizontal.x };
  const offset = rotateOffset(
    { x: spec.offset.x * pose.faceWidth, y: spec.offset.y * pose.faceWidth },
    pose.roll,
  );
  const anchor = add(pose.topOfHead, offset);
  const width = Math.max(
    spec.scale * pose.faceWidth,
    pose.foreheadWidth * spec.scale * 1.24,
  );
  const height =
    width *
    (imageHeight / Math.max(1, imageWidth)) *
    clamp(1 - Math.sin(pose.pitch) * 0.1, 0.9, 1.1);
  const perspective = clamp(Math.sin(pose.yaw) * 0.16, -0.16, 0.16);
  const leftSpan = width * 0.5 * (1 + perspective);
  const rightSpan = width * 0.5 * (1 - perspective);
  const leftDrop = clamp(
    dot(subtract(pose.foreheadLeft, pose.topOfHead), vertical) * 0.3,
    -pose.faceHeight * 0.02,
    pose.faceHeight * 0.075,
  );
  const rightDrop = clamp(
    dot(subtract(pose.foreheadRight, pose.topOfHead), vertical) * 0.3,
    -pose.faceHeight * 0.02,
    pose.faceHeight * 0.075,
  );
  const brim: [Point, Point, Point] = [
    add(add(anchor, multiply(horizontal, -leftSpan)), multiply(vertical, leftDrop)),
    anchor,
    add(add(anchor, multiply(horizontal, rightSpan)), multiply(vertical, rightDrop)),
  ];
  const sway = spec.animation?.sway;
  const progress = sway ? ((animationTimeMs + sway.offsetMs) % 5600) / 1850 : 0;
  const crownShift = sway && progress < 1
    ? width * sway.distance * Math.sin(2 * Math.PI * progress) * Math.sin(Math.PI * progress)
    : 0;
  const destinationRow = (sourceY: number): [Point, Point, Point] => {
    const localY = (sourceY - spec.anchorRatio.y) * height;
    // Taper the movement to zero at the brim so the headwear never slips.
    const animatedShift = crownShift * Math.max(0, 1 - sourceY / spec.anchorRatio.y);
    const shear = Math.sin(pose.yaw) * localY * 0.12 + animatedShift;
    return brim.map((point) =>
      add(add(point, multiply(vertical, localY)), multiply(horizontal, shear)),
    ) as [Point, Point, Point];
  };
  const sourceRows = [0, spec.anchorRatio.y, 1];
  const mesh = gridMesh(
    imageWidth,
    imageHeight,
    sourceRows,
    sourceRows.map(destinationRow),
  );
  return meshPlacement(spec, mesh, anchor, opacity);
}

function placeBeard(
  pose: FacePose,
  spec: AccessorySpec,
  imageWidth: number,
  imageHeight: number,
  opacity: number,
): PlacedAccessory {
  const horizontal = unit(pose.leftJaw, pose.rightJaw, pose.roll);
  const vertical = { x: -horizontal.y, y: horizontal.x };
  const offset = rotateOffset(
    { x: spec.offset.x * pose.faceWidth, y: spec.offset.y * pose.faceWidth },
    pose.roll,
  );
  const anchor = add(anchorPoint(pose, spec.anchor), offset);
  const width = spec.scale * Math.max(pose.faceWidth, pose.jawWidth * 1.04);
  const turn = Math.sin(pose.yaw);
  const farSideCompression = clamp(Math.abs(turn) * 0.62, 0, 0.5);
  const leftFactor = turn < 0 ? 1 - farSideCompression : 1;
  const rightFactor = turn > 0 ? 1 - farSideCompression : 1;
  const leftSpan = width * 0.5 * leftFactor;
  const rightSpan = width * 0.5 * rightFactor;
  const centreShift = multiply(horizontal, Math.sin(pose.yaw) * width * 0.05);
  const contourPoint = (
    point: Point,
    side: -1 | 1,
    outward: number,
    down: number,
    minimumRatio: number,
  ): Point => {
    const maximum = side < 0 ? leftSpan : rightSpan;
    const measured = Math.abs(dot(subtract(point, anchor), horizontal)) + outward;
    const horizontalDistance = clamp(measured, width * minimumRatio, maximum);
    const verticalDistance = Math.max(
      dot(subtract(point, anchor), vertical) + down,
      -pose.faceHeight * 0.06,
    );
    return add(
      add(anchor, multiply(horizontal, side * horizontalDistance)),
      multiply(vertical, verticalDistance),
    );
  };
  const midCentre = add(
    add(
      midpoint(anchor, pose.chin),
      multiply(vertical, pose.faceHeight * 0.075),
    ),
    multiply(centreShift, 0.55),
  );
  const mid: [Point, Point, Point] = [
    contourPoint(
      pose.leftJaw,
      -1,
      pose.faceWidth * 0.075,
      pose.faceHeight * 0.075,
      0.43,
    ),
    midCentre,
    contourPoint(
      pose.rightJaw,
      1,
      pose.faceWidth * 0.075,
      pose.faceHeight * 0.075,
      0.43,
    ),
  ];
  const lowerCentre = add(
    add(pose.chin, multiply(vertical, pose.faceHeight * 0.17)),
    multiply(centreShift, 1.15),
  );
  const lowerSideLift = multiply(vertical, -pose.faceHeight * 0.055);
  const lower: [Point, Point, Point] = [
    add(
      add(lowerCentre, multiply(horizontal, -width * 0.42 * leftFactor)),
      lowerSideLift,
    ),
    lowerCentre,
    add(
      add(lowerCentre, multiply(horizontal, width * 0.42 * rightFactor)),
      lowerSideLift,
    ),
  ];
  const bottomCentre = add(
    add(pose.chin, multiply(vertical, pose.faceHeight * 0.34)),
    multiply(horizontal, Math.sin(pose.yaw) * width * 0.075),
  );
  const bottomSideLift = multiply(vertical, -pose.faceHeight * 0.075);
  const bottom: [Point, Point, Point] = [
    add(
      add(bottomCentre, multiply(horizontal, -width * 0.4 * leftFactor)),
      bottomSideLift,
    ),
    bottomCentre,
    add(
      add(bottomCentre, multiply(horizontal, width * 0.4 * rightFactor)),
      bottomSideLift,
    ),
  ];
  const topPadding = pose.faceHeight * 0.025;
  const rimSide = (
    cheek: Point,
    mouthCorner: Point,
    side: -1 | 1,
    span: number,
    factor: number,
  ) => {
    const fromLip = subtract(cheek, anchor);
    const cornerFromLip = subtract(mouthCorner, pose.lowerLipEdge);
    const edge = clamp(
      side * dot(fromLip, horizontal) + pose.faceWidth * 0.075 * factor,
      span * 0.7,
      span,
    );
    return {
      edge,
      rise: Math.min(-pose.faceHeight * 0.08, dot(fromLip, vertical)),
      lipSpan: clamp(Math.abs(dot(cornerFromLip, horizontal)) * 0.85, edge * 0.15, edge * 0.65),
      lipRise: clamp(-dot(cornerFromLip, vertical) * 0.3, 0, pose.faceWidth * 0.04),
    };
  };
  // The outer cheek landmarks sit alongside the middle of the ears.
  const left = rimSide(pose.leftCheek, pose.leftMouth, -1, leftSpan, leftFactor);
  const right = rimSide(pose.rightCheek, pose.rightMouth, 1, rightSpan, rightFactor);
  const rim = BEARD_COLUMNS.map((x) => {
    const side = x < 0.5 ? left : right;
    const along = ((x - 0.5) / (145 / 320)) * side.edge;
    const lip = clamp(Math.abs(along) / side.lipSpan, 0, 1);
    const cheek = clamp((Math.abs(along) - side.lipSpan) / (side.edge - side.lipSpan), 0, 1);
    // Ease the shallow curve under the lip into the steeper rise to the ears.
    const lipLift = side.lipRise * lip * lip * (3 - 2 * lip);
    const cheekLift = (side.rise + side.lipRise) * cheek * cheek * (3 - 2 * cheek);
    const rise = cheekLift - lipLift;
    return add(add(anchor, multiply(horizontal, along)), multiply(vertical, rise));
  });
  const padding = multiply(vertical, -topPadding);
  const sampleRow = ([left, centre, right]: readonly Point[]): Point[] =>
    BEARD_COLUMNS.map((x) =>
      x < 0.5 ? interpolatePoint(left, centre, x * 2) : interpolatePoint(centre, right, (x - 0.5) * 2),
    );
  const mesh = gridMesh(
    imageWidth,
    imageHeight,
    [0, BEARD_RIM_ROW, 0.48, 0.76, 1],
    [rim.map((point) => add(point, padding)), rim, ...[mid, lower, bottom].map(sampleRow)],
    BEARD_COLUMNS,
  );
  return {
    ...meshPlacement(spec, mesh, anchor, opacity),
    mouthCutout: mouthCutout(pose),
  };
}

function mouthGap(pose: FacePose, down: Point): number {
  return Math.max(0, dot(subtract(pose.lowerLip, pose.upperLip), down));
}

function mouthCutout(pose: FacePose): readonly Point[] | undefined {
  const down = rotateOffset({ x: 0, y: 1 }, pose.roll);
  return mouthGap(pose, down) > pose.faceWidth * 0.025 ? pose.mouthOpening : undefined;
}

/** Place one accessory in source-image pixel space. */
export function placeAccessory(
  pose: FacePose,
  spec: AccessorySpec,
  imageWidth: number,
  imageHeight: number,
  opacity = 1,
  bodyPose?: BodyPose | null,
  animationTimeMs = 0,
): PlacedAccessory {
  if (spec.fit === 'headwear') {
    return placeHeadwear(pose, spec, imageWidth, imageHeight, opacity, animationTimeMs);
  }
  if (spec.fit === 'beard') {
    return placeBeard(pose, spec, imageWidth, imageHeight, opacity);
  }
  const body = bodyPose ?? (spec.anchor === 'shoulderCentre' ? bodyPoseFromFace(pose) : null);
  const anchor = anchorPoint(pose, spec.anchor, body);
  const rotation = rotationFor(spec, pose, body);
  const faceWidth = spec.rotation === 'cheeks'
    ? distance(pose.leftCheek, pose.rightCheek)
    : pose.faceWidth;
  const roll = spec.rotation === 'cheeks'
    ? rotation
    : spec.rotation === 'body' ? (body?.roll ?? 0) : pose.roll;
  const offsetBasis = spec.scaleBasis === 'shoulderWidth'
    ? (body?.shoulderWidth ?? pose.faceWidth * 2.05)
    : faceWidth;
  const offset = rotateOffset(
    { x: spec.offset.x * offsetBasis, y: spec.offset.y * offsetBasis },
    roll,
  );
  const basis =
    spec.scaleBasis === 'mouthWidth'
      ? pose.mouthWidth
      : spec.scaleBasis === 'shoulderWidth'
        ? (body?.shoulderWidth ?? pose.faceWidth * 2.05)
        : faceWidth;
  let width = spec.scale * basis;
  let height = imageWidth > 0 ? (width * imageHeight) / imageWidth : width;
  if (spec.opening) {
    // Keep the foliage and icing beyond the forehead and chin on long or wide faces.
    width = pose.faceWidth * spec.scale / spec.opening.width;
    height = pose.faceHeight * spec.scale / spec.opening.height;
    if (spec.opening.square) width = height = Math.max(width, height);
  }
  let centre = add(anchor, offset);
  let cutout: readonly Point[] | undefined;
  if (spec.fit === 'moustache') {
    const down = rotateOffset({ x: 0, y: 1 }, pose.roll);
    // The nose holds the top in place. The opening adds a small lift, and we
    // compress vertically if the upper lip leaves too little room for the curls.
    const lift = Math.min(mouthGap(pose, down) * 0.2, pose.faceWidth * 0.027);
    centre = add(centre, multiply(down, -lift));
    const lipClearance = dot(subtract(pose.upperLip, centre), down);
    height = Math.min(height, Math.max(pose.faceWidth * 0.08, lipClearance / 0.45));
    cutout = mouthCutout(pose);
  }
  const scale = spec.adjustment?.scale ?? 1;
  width *= scale;
  height *= scale;
  return {
    id: spec.id,
    asset: spec.asset,
    x: centre.x - width * spec.anchorRatio.x,
    y: centre.y - height * spec.anchorRatio.y,
    width,
    height,
    pivotX: width * spec.anchorRatio.x,
    pivotY: height * spec.anchorRatio.y,
    rotation: rotation + (spec.adjustment?.angle ?? 0),
    opacity,
    mouthCutout: cutout,
    avatarBounds: spec.avatarBounds,
    animation: spec.animation,
  };
}

/** Fit painted artwork inside the avatar circle, allowing cream matte outside the source. */
export function avatarFraming(
  placed: readonly PlacedAccessory[],
  destSize: number,
): CropTransform | null {
  const points = placed.flatMap((item) => {
    if (!item.avatarBounds) return [];
    const [left, top, right, bottom] = item.avatarBounds;
    return [[left, top], [right, top], [left, bottom], [right, bottom]].map(([x, y]) =>
      add(
        { x: item.x + item.pivotX, y: item.y + item.pivotY },
        rotateOffset({ x: x * item.width - item.pivotX, y: y * item.height - item.pivotY }, item.rotation),
      ),
    );
  });
  if (!points.length) return null;
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
  const radius = Math.max(...points.map((point) => distance(point, centre)));
  // A little breathing room and stability even when the image is tightly cropped.
  const size = Math.max(1, radius * 2.18);
  const scale = destSize / size;
  const x = centre.x - size / 2;
  const y = centre.y - size / 2;
  return { scale, offsetX: -x * scale, offsetY: -y * scale, crop: { x, y, size } };
}

/** Square "object-fit: cover" mapping from the source frame to the preview canvas. */
export function buildCoverTransform(
  sourceWidth: number,
  sourceHeight: number,
  destWidth: number,
  destHeight: number,
): SceneTransform {
  const scale = Math.max(destWidth / sourceWidth, destHeight / sourceHeight);
  return {
    scale,
    offsetX: (destWidth - sourceWidth * scale) / 2,
    offsetY: (destHeight - sourceHeight * scale) / 2,
  };
}

/** Face-centred square crop with extra headroom for hats and antlers. */
export function buildCropTransform(
  sourceWidth: number,
  sourceHeight: number,
  destSize: number,
  pose: FacePose,
  bodyPose?: BodyPose | null,
): CropTransform {
  const maxSize = Math.min(sourceWidth, sourceHeight);
  const bodySize = bodyPose
    ? Math.max(bodyPose.shoulderWidth * 1.55, bodyPose.torsoHeight * 1.15)
    : 0;
  const size = clamp(
    Math.max(pose.faceHeight * (bodyPose ? 2.75 : 2.45), pose.faceWidth * 2.2, bodySize),
    Math.min(maxSize, 80),
    maxSize,
  );
  const half = size / 2;
  const cx = clamp(pose.centre.x, half, sourceWidth - half);
  const cy = clamp(
    pose.centre.y + pose.faceHeight * (bodyPose ? 0.2 : -0.08),
    half,
    sourceHeight - half,
  );
  const scale = destSize / size;
  return {
    scale,
    offsetX: -(cx - half) * scale,
    offsetY: -(cy - half) * scale,
    crop: { x: cx - half, y: cy - half, size },
  };
}

/** Smoothly interpolate towards a target angle across the ±180° seam. */
export function interpolateAngle(current: number, target: number, alpha: number): number {
  return current + shortestAngleDelta(current, target) * clamp(alpha, 0, 1);
}
