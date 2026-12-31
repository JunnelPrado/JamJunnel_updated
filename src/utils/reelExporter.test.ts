import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeReelFrameTransform, pickSupportedReelMimeType } from './reelExporter.ts';

describe('reelExporter pure helpers', () => {
  it('computes smooth bounded transforms for every motion preset', () => {
    const presets = ['zoom-in', 'pan-right', 'pull-back', 'drift'] as const;
    for (const preset of presets) {
      const start = computeReelFrameTransform(-0.5, preset);
      const mid = computeReelFrameTransform(0.5, preset);
      const end = computeReelFrameTransform(1.5, preset);

      assert.ok(start.scale >= 1 && start.scale <= 1.2);
      assert.ok(mid.scale >= 1 && mid.scale <= 1.2);
      assert.ok(end.scale >= 1 && end.scale <= 1.2);
      assert.notDeepEqual(start, end, `Expected motion change for ${preset}`);
    }
  });

  it('zoom-in increases scale monotonically and pull-back decreases scale', () => {
    const z0 = computeReelFrameTransform(0, 'zoom-in');
    const z1 = computeReelFrameTransform(1, 'zoom-in');
    assert.ok(z1.scale > z0.scale);

    const p0 = computeReelFrameTransform(0, 'pull-back');
    const p1 = computeReelFrameTransform(1, 'pull-back');
    assert.ok(p1.scale < p0.scale);
  });

  it('falls back safely to video/webm when MediaRecorder is unavailable', () => {
    const picked = pickSupportedReelMimeType();
    assert.equal(picked.mimeType, 'video/webm');
    assert.equal(picked.extension, 'webm');
  });
});
