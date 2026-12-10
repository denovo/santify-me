import { rotateOffset } from './accessory-geometry';
import type { DecorationEdit, Point } from './tracking.types';

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Convert a displayed drag to an offset that follows the face's size and roll. */
export function adjustDecoration(
  edit: DecorationEdit | undefined,
  delta: Point,
  sizeRatio: number,
  faceRoll: number,
  mirrored: boolean,
): DecorationEdit {
  const shift = rotateOffset({ x: mirrored ? -delta.x : delta.x, y: delta.y }, -faceRoll);
  return {
    offset: {
      x: clamp((edit?.offset.x ?? 0) + shift.x, -3, 3),
      y: clamp((edit?.offset.y ?? 0) + shift.y, -3, 3),
    },
    scale: clamp((edit?.scale ?? 1) * sizeRatio, 0.4, 2.5),
  };
}

/** Map CSS pointer coordinates through the canvas's centred object-fit: contain. */
export function canvasPoint(canvas: HTMLCanvasElement, client: Point) {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const displayScale = Math.min(width / canvas.width, height / canvas.height);
  return {
    point: {
      x: (client.x - left - (width - canvas.width * displayScale) / 2) / displayScale,
      y: (client.y - top - (height - canvas.height * displayScale) / 2) / displayScale,
    },
    displayScale,
  };
}

export class DecorationGesture {
  private readonly contacts = new Map<number, Point>();

  constructor(
    readonly key: string,
    private readonly screenPixelsPerFace: number,
    private readonly faceRoll: number,
    private readonly mirrored: boolean,
  ) {}

  add(pointerId: number, point: Point): boolean {
    if (this.contacts.size >= 2) return false;
    this.contacts.set(pointerId, point);
    return true;
  }

  move(pointerId: number, point: Point, edit?: DecorationEdit): DecorationEdit | undefined {
    const previous = this.contacts.get(pointerId);
    if (!previous || (previous.x === point.x && previous.y === point.y)) return undefined;
    this.contacts.set(pointerId, point);
    const other = [...this.contacts].find(([id]) => id !== pointerId)?.[1];
    const oldDistance = other ? Math.hypot(previous.x - other.x, previous.y - other.y) : 0;
    const distance = other ? Math.hypot(point.x - other.x, point.y - other.y) : 0;
    const divisor = this.screenPixelsPerFace * this.contacts.size;
    return adjustDecoration(
      edit,
      { x: (point.x - previous.x) / divisor, y: (point.y - previous.y) / divisor },
      oldDistance > 4 ? distance / oldDistance : 1,
      this.faceRoll,
      this.mirrored,
    );
  }

  remove(pointerId: number): boolean {
    this.contacts.delete(pointerId);
    return this.contacts.size === 0;
  }
}
