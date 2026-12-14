import { describe, expect, it, vi } from 'vitest';
import worker from '../../../worker';

describe('usage counts', () => {
  const origin = 'https://santify.me';
  const writeDataPoint = vi.fn();
  function send(event: string, headers: Record<string, string> = {}, body?: string) {
    return worker.fetch(new Request(`${origin}/events`, {
      method: 'POST', headers: { Origin: origin, 'X-Santify-Event': event, ...headers }, body,
    }), { COUNTS: { writeDataPoint } });
  }

  it('writes only allowlisted names and honours privacy signals', () => {
    send('look_elf', { Cookie: 'unused=1', 'User-Agent': 'unused' });
    send('download', { Origin: 'null', 'Sec-Fetch-Site': 'same-origin' });
    send('page_view', { 'X-Santify-Page': 'team' });
    send('generated', { 'X-Santify-Page': 'unrecognised' });
    send('photo.jpg');
    send('generated', {}, 'unexpected');
    send('no_face', { Origin: 'https://example.org' });
    send('selfie_start', { DNT: '1' });
    send('group_start', { 'Sec-GPC': '1' });
    expect(writeDataPoint.mock.calls).toEqual([
      [{ blobs: ['look_elf'] }], [{ blobs: ['download'] }],
      [{ blobs: ['page_view', 'team'] }], [{ blobs: ['generated'] }],
    ]);
  });
});
