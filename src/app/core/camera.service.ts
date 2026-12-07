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

@Injectable()
export class CameraService {
  private stream: MediaStream | null = null;

  private request = 0;

  get active(): boolean {
    return this.stream?.getVideoTracks().some((track) => track.readyState === 'live') ?? false;
  }

  async start(facingMode: 'user' | 'environment'): Promise<MediaStream> {
    this.stop();
    return this.open({ facingMode: { ideal: facingMode } }, this.request);
  }

  /** Switch camera, with a deviceId fallback for browsers that ignore facingMode. */
  async switch(desired: 'user' | 'environment'): Promise<{ stream: MediaStream; facingMode: 'user' | 'environment' }> {
    const current = this.stream?.getVideoTracks()[0]?.getSettings().deviceId;
    this.stop();
    const request = this.request;
    let stream: MediaStream;
    try {
      stream = await this.open({ facingMode: { ideal: desired } }, request);
    } catch (error) {
      if (request !== this.request || classifyCameraError(error) === 'denied') throw error;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const cameras = devices.filter((device) => device.kind === 'videoinput');
      const alternative = cameras.find((device) => device.deviceId && device.deviceId !== current);
      if (!alternative) throw error;
      stream = await this.open({ deviceId: { exact: alternative.deviceId } }, request);
    }
    const actual = stream.getVideoTracks()[0]?.getSettings().facingMode;
    return { stream, facingMode: actual === 'user' || actual === 'environment' ? actual : desired };
  }

  private async open(video: MediaTrackConstraints, request: number): Promise<MediaStream> {
    if (request !== this.request) throw new DOMException('Camera request cancelled', 'AbortError');
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new DOMException('Camera unavailable', 'NotSupportedError');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { ...video, width: { ideal: 1280 }, height: { ideal: 1280 } },
    });
    if (request !== this.request) {
      stream.getTracks().forEach((track) => track.stop());
      throw new DOMException('Camera request cancelled', 'AbortError');
    }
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
    this.request++;
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
  }
}
