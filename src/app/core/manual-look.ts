import type { FacePose, Point } from './tracking.types';

export interface ManualLook extends Point {
  width: number;
  trackId: number;
}

// Neutral anchors let hand-placed artwork use the same fitting, editing and
// export path as detected faces. Negative IDs never collide with detections.
export function manualPose({ x, y, width, trackId }: ManualLook): FacePose {
  const point = (dx: number, dy: number) => ({ x: x + dx * width, y: y + dy * width });
  return {
    trackId, centre: point(0, 0), earCentre: point(0, 0),
    leftCheek: point(-.5, 0), rightCheek: point(.5, 0),
    foreheadLeft: point(-.36, -.45), foreheadRight: point(.36, -.45),
    topOfHead: point(0, -.65), chin: point(0, .65),
    leftJaw: point(-.41, .34), rightJaw: point(.41, .34),
    lowerJawLeft: point(-.25, .55), lowerJawRight: point(.25, .55),
    noseTip: point(0, .08), noseBase: point(0, .16), betweenEyes: point(0, -.17),
    leftMouth: point(-.19, .32), rightMouth: point(.19, .32),
    upperLip: point(0, .3), lowerLip: point(0, .34), lowerLipEdge: point(0, .39),
    mouthOpening: [], mouthCentre: point(0, .32),
    faceWidth: width, faceHeight: width * 1.3, foreheadWidth: width * .72,
    jawWidth: width * .82, mouthWidth: width * .38, mouthToChin: width * .31,
    roll: 0, yaw: 0, pitch: 0,
  };
}
