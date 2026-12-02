import { Injectable } from '@angular/core';

export type CameraErrorKind = 'denied' | 'not-found' | 'busy' | 'insecure' | 'unsupported' | 'unknown';

export function classifyCameraError(error: unknown): CameraErrorKind {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'not-found';
  if (name === 'NotReadableError' || name === 'AbortError') return 'busy';
  if (!globalThis.isSecureContext) return 'insecure';
  if (!navigator.mediaDevices?.getUserMedia) return 'unsupported';
  return 'unknown';
}

@Injectable({ providedIn: 'root' })
export class CameraService {
  private stream: MediaStream | null = null;

  get active(): boolean {
    return this.stream !== null;
  }

  async start(facingMode: 'user' | 'environment'): Promise<MediaStream> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException('MediaDevices unavailable', 'NotFoundError');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        facingMode: { ideal: facingMode },
        width: { ideal: 1280 },
        height: { ideal: 1280 },
      },
    });
    this.stream = stream;
    return stream;
  }

  /** Switch camera, with a deviceId fallback for browsers that ignore facingMode. */
  async switch(desired: 'user' | 'environment'): Promise<{ stream: MediaStream; facingMode: 'user' | 'environment' }> {
    try {
      const stream = await this.start(desired);
      return { stream, facingMode: desired };
    } catch {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((device) => device.kind === 'videoinput');
      const current = this.stream?.getVideoTracks()[0]?.getSettings().deviceId;
      const alternative = cameras.find((device) => device.deviceId && device.deviceId !== current);
      if (!alternative) throw new DOMException('No alternative camera', 'NotFoundError');
      const stream = await this.startWithDevice(alternative.deviceId);
      return { stream, facingMode: desired };
    }
  }

  private async startWithDevice(deviceId: string): Promise<MediaStream> {
    this.stop();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 1280 } },
    });
    this.stream = stream;
    return stream;
  }

  async attach(video: HTMLVideoElement): Promise<void> {
    if (!this.stream) return;
    video.srcObject = this.stream;
    video.muted = true;
    video.playsInline = true;
    await video.play();
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }
}
