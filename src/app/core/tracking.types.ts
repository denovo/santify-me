export interface Point {
  x: number;
  y: number;
}

export interface Landmark extends Point {
  z?: number;
  visibility?: number;
}

export interface FaceTransformMatrix {
  rows: number;
  columns: number;
  data: readonly number[];
}

/** Facial geometry in SOURCE IMAGE PIXELS. Never identity data. */
export interface FacePose {
  /** Local scene key, assigned by the tracker for multi-face sources. */
  trackId?: number;
  centre: Point;
  leftCheek: Point;
  rightCheek: Point;
  foreheadLeft: Point;
  foreheadRight: Point;
  topOfHead: Point;
  chin: Point;
  leftJaw: Point;
  rightJaw: Point;
  lowerJawLeft: Point;
  lowerJawRight: Point;
  noseTip: Point;
  noseBase: Point;
  betweenEyes: Point;
  leftMouth: Point;
  rightMouth: Point;
  upperLip: Point;
  lowerLip: Point;
  lowerLipEdge: Point;
  /** Inner lip contour, ordered around the opening. */
  mouthOpening: readonly Point[];
  mouthCentre: Point;
  earCentre: Point;
  faceWidth: number;
  faceHeight: number;
  foreheadWidth: number;
  jawWidth: number;
  mouthWidth: number;
  mouthToChin: number;
  /** Head tilt in radians, measured along the eye line. */
  roll: number;
  /** Horizontal head turn in radians. Positive values turn toward image-right. */
  yaw: number;
  /** Vertical head turn in radians. */
  pitch: number;
}

/** Upper-body geometry in SOURCE IMAGE PIXELS. */
export interface BodyPose {
  leftShoulder: Point;
  rightShoulder: Point;
  shoulderCentre: Point;
  leftHip: Point;
  rightHip: Point;
  hipCentre: Point;
  shoulderWidth: number;
  torsoHeight: number;
  /** Torso tilt in radians, measured along the shoulder line. */
  roll: number;
}

export type AnchorId =
  | 'centre'
  | 'leftCheek'
  | 'rightCheek'
  | 'topOfHead'
  | 'chin'
  | 'noseTip'
  | 'noseBase'
  | 'betweenEyes'
  | 'mouthCentre'
  | 'lowerLipEdge'
  | 'earCentre'
  | 'leftEar'
  | 'rightEar'
  | 'crown'
  | 'shoulderCentre';

export type RotationMode = 'face' | 'cheeks' | 'body' | 'none' | number;

export interface AccessoryAnimation {
  snow?: boolean;
  glow?: 'fairy-lights' | 'nose';
  hollyAsset?: string;
  /** Sideways movement at the crown, as a fraction of the headwear width. */
  sway?: { distance: number; offsetMs: number };
  /** Position and radius as fractions of the artwork; offset staggers the pulse. */
  glint?: Point & { radius: number; offsetMs: number };
}

export interface AccessorySpec {
  id: string;
  asset: string;
  anchor: AnchorId;
  /** Point inside the SVG (as a fraction of its box) that sits on the anchor. */
  anchorRatio: Point;
  /** Size relative to face width. */
  scale: number;
  /** Optional feature-specific width used for sizing. */
  scaleBasis?: 'faceWidth' | 'mouthWidth' | 'shoulderWidth';
  /** Offset in face-local units multiplied by face width; +y is down the face. */
  offset: Point;
  rotation: RotationMode;
  /** Whether the camera editor can tilt this hat around its fitted anchor. */
  adjustableAngle?: boolean;
  /** Editor adjustments applied after fitting, with angle in radians. */
  adjustment?: { scale: number; angle: number };
  order: number;
  characters: readonly string[];
  toggle?: string;
  /** Only render when this toggle is enabled. */
  requiresToggle?: string;
  /** Hide when this toggle is enabled, allowing an asset variant to replace it. */
  excludesToggle?: string;
  /** Feature-specific non-rigid fitting for artwork that must follow the face contour. */
  fit?: 'headwear' | 'beard' | 'moustache';
  /** Transparent opening as fractions of the artwork's width and height. */
  opening?: { width: number; height: number; square?: boolean };
  /** Painted bounds [left, top, right, bottom], in fractions of the artwork. */
  avatarBounds?: readonly [number, number, number, number];
  animation?: AccessoryAnimation;
}

export interface AccessoryMeshVertex {
  /** Pixel coordinate inside the source accessory image. */
  source: Point;
  /** Pixel coordinate in the source photograph. */
  destination: Point;
}

export interface AccessoryMesh {
  vertices: readonly AccessoryMeshVertex[];
  triangles: readonly (readonly [number, number, number])[];
}

export interface PlacedAccessory {
  id: string;
  asset: string;
  /** Source-space box; the scene transform maps this to the destination canvas. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Rotation pivot inside the placed box, in source-space pixels. */
  pivotX: number;
  pivotY: number;
  rotation: number;
  opacity: number;
  /** Optional piecewise-affine warp. When present it replaces rigid box drawing. */
  mesh?: AccessoryMesh;
  /** Headwear receives a subtle orientation-driven sheen. */
  sheen?: boolean;
  /** Source-space region where the original open mouth should show through. */
  mouthCutout?: readonly Point[];
  avatarBounds?: AccessorySpec['avatarBounds'];
  animation?: AccessoryAnimation;
}

export interface DecorationEdit {
  /** Face-local offset in units of face width. */
  offset: Point;
  scale: number;
}

export type DecorationEdits = ReadonlyMap<string, DecorationEdit>;

export interface SceneTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

export interface CropRect {
  x: number;
  y: number;
  size: number;
}

export interface CropTransform extends SceneTransform {
  crop: CropRect;
}

export interface Viewport {
  width: number;
  height: number;
  mirror: boolean;
  matte?: boolean;
}
