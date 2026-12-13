import { AfterViewInit, Component, ElementRef, OnDestroy, viewChild } from '@angular/core';

interface Flake {
  x: number;
  y: number;
  radius: number;
  speed: number;
  sway: number;
  phase: number;
  alpha: number;
}

const FLAKE_COUNT = 36;
const MAX_EDGE = 2048;
const MAX_PIXELS = 2_000_000;

/**
 * Lightweight canvas snow. One small canvas, one cached sprite, no WebGL and
 * no work at all while the tab is hidden or reduced motion is requested.
 */
@Component({
  selector: 'app-snow-overlay',
  template: `<canvas #canvas class="snow-overlay" aria-hidden="true"></canvas>`,
})
export class SnowOverlay implements AfterViewInit, OnDestroy {
  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  private ctx: CanvasRenderingContext2D | null = null;
  private sprite: HTMLCanvasElement | null = null;
  private flakes: Flake[] = [];
  private width = 0;
  private height = 0;
  private raf = 0;
  private resizeFrame = 0;
  private last = 0;
  private elapsed = 0;
  private readonly reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  ngAfterViewInit(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || typeof CanvasRenderingContext2D === 'undefined') return;
    this.ctx = canvas.getContext('2d', { alpha: true });
    if (!this.ctx) return;
    document.addEventListener('visibilitychange', this.syncMotion);
    this.reduced?.addEventListener('change', this.syncMotion);
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);
    this.syncMotion();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.syncMotion);
    this.reduced?.removeEventListener('change', this.syncMotion);
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.resizeFrame);
    window.removeEventListener('resize', this.onResize);
    window.visualViewport?.removeEventListener('resize', this.onResize);
  }

  private readonly onResize = (): void => {
    if (this.resizeFrame || document.hidden || this.reduced?.matches) return;
    this.resizeFrame = requestAnimationFrame(() => {
      this.resizeFrame = 0;
      this.resize();
    });
  };

  private makeSprite(): HTMLCanvasElement {
    const sprite = document.createElement('canvas');
    sprite.width = 48;
    sprite.height = 48;
    const ctx = sprite.getContext('2d')!;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const angle = (i * Math.PI) / 3;
      const dx = Math.cos(angle) * 18;
      const dy = Math.sin(angle) * 18;
      ctx.beginPath();
      ctx.moveTo(24 - dx, 24 - dy);
      ctx.lineTo(24 + dx, 24 + dy);
      ctx.stroke();
    }
    return sprite;
  }

  private resize(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas) return;
    // Full-page capture tools can emulate a viewport as tall as the document.
    // Never size from the bitmap, scrollHeight or a content-sized parent.
    const viewport = window.visualViewport;
    const width = Math.max(1, Math.min(innerWidth, viewport?.width || innerWidth, MAX_EDGE));
    const height = Math.max(1, Math.min(innerHeight, viewport?.height || innerHeight, MAX_EDGE));
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5,
      MAX_EDGE / Math.max(width, height), Math.sqrt(MAX_PIXELS / (width * height)));
    const pixelsX = Math.max(1, Math.floor(width * ratio));
    const pixelsY = Math.max(1, Math.floor(height * ratio));
    if (width === this.width && height === this.height &&
        pixelsX === canvas.width && pixelsY === canvas.height) return;
    this.width = width;
    this.height = height;
    canvas.width = pixelsX;
    canvas.height = pixelsY;
    this.ctx?.setTransform(pixelsX / width, 0, 0, pixelsY / height, 0, 0);

    this.flakes = Array.from({ length: FLAKE_COUNT }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      radius: 4 + Math.random() * 9,
      speed: 14 + Math.random() * 26,
      sway: 5 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.42,
    }));
  }

  private readonly frame = (now: number): void => {
    const delta = Math.min((now - (this.last || now)) / 1000, 0.05);
    this.last = now;
    this.elapsed += delta;
    for (const flake of this.flakes) {
      flake.y += flake.speed * delta;
      if (flake.y - flake.radius > this.height) {
        flake.y = -flake.radius;
        flake.x = Math.random() * this.width;
      }
    }
    this.draw();
    this.raf = requestAnimationFrame(this.frame);
  };

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    ctx.clearRect(0, 0, this.width, this.height);
    if (!this.sprite) return;
    for (const flake of this.flakes) {
      const sway = Math.sin(this.elapsed * 0.7 + flake.phase) * flake.sway;
      ctx.globalAlpha = flake.alpha;
      ctx.drawImage(
        this.sprite,
        flake.x + sway - flake.radius,
        flake.y - flake.radius,
        flake.radius * 2,
        flake.radius * 2,
      );
    }
    ctx.globalAlpha = 1;
  }

  private readonly syncMotion = (): void => {
    if (document.hidden || this.reduced?.matches) {
      cancelAnimationFrame(this.raf);
      cancelAnimationFrame(this.resizeFrame);
      this.resizeFrame = 0;
      this.raf = 0;
      if (this.reduced?.matches && this.ctx) {
        this.ctx.canvas.width = this.ctx.canvas.height = 1;
        this.width = this.height = 0;
      }
    } else if (!this.raf) {
      this.sprite ??= this.makeSprite();
      this.resize();
      this.last = 0;
      this.raf = requestAnimationFrame(this.frame);
    }
  };
}
