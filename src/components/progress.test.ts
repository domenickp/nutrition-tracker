import { describe, expect, it } from 'vitest';
import { progressState } from './progress';

describe('progressState', () => {
  it('computes remaining and fraction', () => {
    expect(progressState(500, 2000)).toEqual({ remaining: 1500, over: false, met: false, fraction: 0.25 });
  });
  it('flags over target and clamps fill', () => {
    expect(progressState(2300, 2000)).toEqual({ remaining: -300, over: true, met: false, fraction: 1 });
  });
  it('handles zero target', () => {
    expect(progressState(0, 0).fraction).toBe(0);
  });

  describe('floor targets', () => {
    it('is neither met nor over below the target', () => {
      expect(progressState(90, 150, 'floor')).toEqual({ remaining: 60, over: false, met: false, fraction: 0.6 });
    });
    it('is met exactly at the target', () => {
      expect(progressState(150, 150, 'floor')).toMatchObject({ remaining: 0, over: false, met: true, fraction: 1 });
    });
    it('is met, never over, past the target', () => {
      expect(progressState(180, 150, 'floor')).toEqual({ remaining: -30, over: false, met: true, fraction: 1 });
    });
    it('is not met when the target is zero', () => {
      expect(progressState(0, 0, 'floor').met).toBe(false);
    });
  });
});
