import { describe, expect, it } from 'vitest';

import { LandmarkSmoother } from './LandmarkSmoother';
import type { TrackingLandmark } from './HandTrackingTypes';

function landmarks(x: number, y = 0.5): TrackingLandmark[] {
  return Array.from({ length: 21 }, () => ({ x, y, z: 0, visibility: 1 }));
}

describe('LandmarkSmoother', () => {
  it('leaves stationary important landmarks stable', () => {
    const smoother = new LandmarkSmoother({
      timeConstantMilliseconds: 100,
      trackingLossResetMilliseconds: 200,
    });

    smoother.smooth(landmarks(0.5), 0);
    const next = smoother.smooth(landmarks(0.5), 100);

    expect(next[8]?.x).toBe(0.5);
    expect(next[4]?.x).toBe(0.5);
    expect(next[0]?.x).toBe(0.5);
  });

  it('smooths gradual and sudden movement with time-aware exponential response', () => {
    const smoother = new LandmarkSmoother({
      timeConstantMilliseconds: 100,
      trackingLossResetMilliseconds: 200,
    });

    smoother.smooth(landmarks(0), 0);
    const gradual = smoother.smooth(landmarks(0.1), 100);
    const expectedGradual = 0.1 * (1 - Math.exp(-1));
    expect(gradual[8]?.x).toBeCloseTo(expectedGradual, 12);

    const sudden = smoother.smooth(landmarks(1), 110);
    expect(sudden[8]?.x).toBeGreaterThan(expectedGradual);
    expect(sudden[8]?.x).toBeLessThan(0.2);
  });

  it('uses actual irregular timestamp intervals', () => {
    const smoother = new LandmarkSmoother({
      timeConstantMilliseconds: 50,
      trackingLossResetMilliseconds: 200,
    });

    smoother.smooth(landmarks(0), 10);
    const shortInterval = smoother.smooth(landmarks(1), 20);
    const longInterval = smoother.smooth(landmarks(1), 220);

    expect(shortInterval[8]?.x).toBeCloseTo(1 - Math.exp(-10 / 50), 12);
    expect(longInterval[8]?.x).toBeGreaterThan(0.98);
  });

  it('retains smoothing for brief loss but resets after the configured timeout', () => {
    const smoother = new LandmarkSmoother({
      timeConstantMilliseconds: 100,
      trackingLossResetMilliseconds: 200,
    });
    smoother.smooth(landmarks(0), 0);

    smoother.markMissing(100);
    const briefRecovery = smoother.smooth(landmarks(1), 150);
    expect(briefRecovery[8]?.x).toBeLessThan(1);

    smoother.markMissing(200);
    const resetRecovery = smoother.smooth(landmarks(0.75), 450);
    expect(resetRecovery[8]?.x).toBe(0.75);
  });

  it('keeps raw input separate from smoothed output', () => {
    const smoother = new LandmarkSmoother({
      timeConstantMilliseconds: 100,
      trackingLossResetMilliseconds: 200,
    });
    const initial = landmarks(0);
    const moved = landmarks(1);
    smoother.smooth(initial, 0);

    const smoothed = smoother.smooth(moved, 10);

    expect(moved[8]?.x).toBe(1);
    expect(smoothed[8]?.x).toBeLessThan(1);
  });
});
