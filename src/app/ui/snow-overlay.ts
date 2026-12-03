import { Component, ElementRef, OnDestroy, viewChild } from '@angular/core';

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

/**
 * Lightweight canvas snow. One small canvas, one cached sprite, no WebGL and
 * no work at all while the tab is hidden or reduced motion is requested.
 */
@Component({
  selector: 'app-snow-overlay',
  template: `<canvas #canvas class="snow-overlay" aria-hidden="true"></canvas>`,
})
export class SnowOverlay implements OnDestroy {
  readonly canvasRef = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  private ctx: CanvasRenderingContext2D | null = null;
  private sprite: HTMLCanvasElement | null = null;
  private flakes: Flake[] = [];
  private width = 0;
  private height = 0;
  private ratio = 1;
  private raf = 0;
  private last = 0;
  private elapsed = 0;
  private readonly reduced =
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly onVisibility = (): void => this.handleVisibility();

  constructor() {
    document.addEventListener('visibilitychange', this.onVisibility);
    queueMicrotask(() => this.setup());
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
  }

  private readonly onResize = (): void => this.resize();

  private setup(): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || typeof CanvasRenderingContext2D === 'undefined') return;
    this.ctx = canvas.getContext('2d', { alpha: true });
    if (!this.ctx) return;
    this.sprite = this.makeSprite();
    this.resize();
    window.addEventListener('resize', this.onResize);
    if (this.reduced) this.draw();
    else this.raf = requestAnimationFrame(this.frame);
  }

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
    // Capping DPR keeps fill rate low on high-density phone screens.
    this.ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    canvas.width = Math.round(this.width * this.ratio);
    canvas.height = Math.round(this.height * this.ratio);
    this.ctx?.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);

    this.flakes = Array.from({ length: FLAKE_COUNT }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      radius: 4 + Math.random() * 9,
      speed: 14 + Math.random() * 26,
      sway: 5 + Math.random() * 12,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.42,
    }));
    if (this.reduced) this.draw();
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

  private handleVisibility(): void {
    if (this.reduced) return;
    if (document.hidden) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else if (!this.raf) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.frame);
    }
  }
}
