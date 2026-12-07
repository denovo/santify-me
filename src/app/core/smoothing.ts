import type { BodyPose, FacePose } from './tracking.types';

export const TWO_PI = Math.PI * 2;

/** Shortest signed distance between two angles, handling the ±180° seam. */
export function shortestAngleDelta(from: number, to: number): number {
  let delta = (to - from) % TWO_PI;
  if (delta > Math.PI) delta -= TWO_PI;
  if (delta < -Math.PI) delta += TWO_PI;
  return delta;
}

/** Adaptive exponential smoothing: fast movement follows, slow drift settles. */
export function smoothValue(
  previous: number,
  target: number,
  deltaMs: number,
  tauMs: number,
): number {
  if (!Number.isFinite(previous) || !Number.isFinite(target)) return target;
  const dt = Math.max(0, Math.min(deltaMs, 100));
  const alpha = 1 - Math.exp(-dt / Math.max(1, tauMs));
  return previous + (target - previous) * alpha;
}

export interface SmoothingConfig {
  centreTau: number;
  widthTau: number;
  heightTau: number;
  rollTau: number;
}

export const DEFAULT_SMOOTHING: SmoothingConfig = {
  centreTau: 55,
  widthTau: 90,
  heightTau: 90,
  rollTau: 70,
};

/** Smooth a complete pose. All inputs are source-space pixels / radians. */
export function smoothPose(
  previous: FacePose,
  target: FacePose,
  deltaMs: number,
  config: SmoothingConfig = DEFAULT_SMOOTHING,
): FacePose {
  const smoothPoint = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    tau: number,
  ) => ({
    x: smoothValue(a.x, b.x, deltaMs, tau),
    y: smoothValue(a.y, b.y, deltaMs, tau),
  });
  const smoothAngle = (from: number, to: number, tau: number): number =>
    from +
    shortestAngleDelta(from, to) *
      (1 - Math.exp(-Math.max(0, Math.min(deltaMs, 100)) / tau));
  const lipTau = Math.min(config.centreTau, 24);

  return {
    centre: smoothPoint(previous.centre, target.centre, config.centreTau),
    leftCheek: smoothPoint(previous.leftCheek, target.leftCheek, config.centreTau),
    rightCheek: smoothPoint(previous.rightCheek, target.rightCheek, config.centreTau),
    leftEarBase: smoothPoint(previous.leftEarBase, target.leftEarBase, config.centreTau),
    rightEarBase: smoothPoint(previous.rightEarBase, target.rightEarBase, config.centreTau),
    foreheadLeft: smoothPoint(previous.foreheadLeft, target.foreheadLeft, config.centreTau),
    foreheadRight: smoothPoint(previous.foreheadRight, target.foreheadRight, config.centreTau),
    topOfHead: smoothPoint(previous.topOfHead, target.topOfHead, config.centreTau),
    chin: smoothPoint(previous.chin, target.chin, config.centreTau),
    leftJaw: smoothPoint(previous.leftJaw, target.leftJaw, config.centreTau),
    rightJaw: smoothPoint(previous.rightJaw, target.rightJaw, config.centreTau),
    lowerJawLeft: smoothPoint(previous.lowerJawLeft, target.lowerJawLeft, config.centreTau),
    lowerJawRight: smoothPoint(previous.lowerJawRight, target.lowerJawRight, config.centreTau),
    noseTip: smoothPoint(previous.noseTip, target.noseTip, config.centreTau),
    noseBase: smoothPoint(previous.noseBase, target.noseBase, config.centreTau),
    betweenEyes: smoothPoint(previous.betweenEyes, target.betweenEyes, config.centreTau),
    leftMouth: smoothPoint(previous.leftMouth, target.leftMouth, config.centreTau),
    rightMouth: smoothPoint(previous.rightMouth, target.rightMouth, config.centreTau),
    upperLip: smoothPoint(previous.upperLip, target.upperLip, lipTau),
    lowerLip: smoothPoint(previous.lowerLip, target.lowerLip, lipTau),
    lowerLipEdge: smoothPoint(previous.lowerLipEdge, target.lowerLipEdge, lipTau),
    mouthOpening: target.mouthOpening,
    mouthCentre: smoothPoint(previous.mouthCentre, target.mouthCentre, config.centreTau),
    earCentre: smoothPoint(previous.earCentre, target.earCentre, config.centreTau),
    faceWidth: smoothValue(previous.faceWidth, target.faceWidth, deltaMs, config.widthTau),
    faceHeight: smoothValue(previous.faceHeight, target.faceHeight, deltaMs, config.heightTau),
    foreheadWidth: smoothValue(
      previous.foreheadWidth,
      target.foreheadWidth,
      deltaMs,
      config.widthTau,
    ),
    jawWidth: smoothValue(previous.jawWidth, target.jawWidth, deltaMs, config.widthTau),
    mouthWidth: smoothValue(previous.mouthWidth, target.mouthWidth, deltaMs, config.widthTau),
    mouthToChin: smoothValue(
      previous.mouthToChin,
      target.mouthToChin,
      deltaMs,
      config.heightTau,
    ),
    roll: smoothAngle(previous.roll, target.roll, config.rollTau),
    yaw: smoothAngle(previous.yaw, target.yaw, config.rollTau),
    pitch: smoothAngle(previous.pitch, target.pitch, config.rollTau),
  };
}

/** Match nearby faces by position and size, never by MediaPipe's result order. */
export function smoothGroupPoses(
  previous: readonly FacePose[],
  targets: readonly FacePose[],
  deltaMs: number,
): FacePose[] {
  const candidates: { from: number; to: number; cost: number }[] = [];
  previous.forEach((pose, from) => {
    targets.forEach((target, to) => {
      const scaleChange = Math.abs(Math.log(target.faceWidth / pose.faceWidth));
      const distance = Math.hypot(target.centre.x - pose.centre.x, target.centre.y - pose.centre.y);
      const meanWidth = (target.faceWidth + pose.faceWidth) / 2;
      const cost = distance / meanWidth + scaleChange;
      if (cost < 0.85) candidates.push({ from, to, cost });
    });
  });
  candidates.sort((a, b) => a.cost - b.cost);
  const matched = [...targets];
  const usedSources = new Set<number>();
  const usedTargets = new Set<number>();
  for (const { from, to } of candidates) {
    if (usedSources.has(from) || usedTargets.has(to)) continue;
    matched[to] = smoothPose(previous[from], targets[to], deltaMs);
    usedSources.add(from);
    usedTargets.add(to);
  }
  return matched;
}

/** Smooth upper-body landmarks independently from the faster face tracker. */
export function smoothBodyPose(previous: BodyPose, target: BodyPose, deltaMs: number): BodyPose {
  const point = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: smoothValue(a.x, b.x, deltaMs, 95),
    y: smoothValue(a.y, b.y, deltaMs, 95),
  });
  return {
    leftShoulder: point(previous.leftShoulder, target.leftShoulder),
    rightShoulder: point(previous.rightShoulder, target.rightShoulder),
    shoulderCentre: point(previous.shoulderCentre, target.shoulderCentre),
    leftHip: point(previous.leftHip, target.leftHip),
    rightHip: point(previous.rightHip, target.rightHip),
    hipCentre: point(previous.hipCentre, target.hipCentre),
    shoulderWidth: smoothValue(previous.shoulderWidth, target.shoulderWidth, deltaMs, 120),
    torsoHeight: smoothValue(previous.torsoHeight, target.torsoHeight, deltaMs, 120),
    roll:
      previous.roll +
      shortestAngleDelta(previous.roll, target.roll) *
        (1 - Math.exp(-Math.max(0, Math.min(deltaMs, 100)) / 100)),
  };
}
