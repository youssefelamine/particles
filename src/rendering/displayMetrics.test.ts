import { describe, expect, it } from 'vitest';

import {
  calculateCanvasDimensions,
  calculateCoverTransform,
  cameraPointToDisplay,
  normalizedCameraPointToVideo,
  videoPointToDisplay,
} from './displayMetrics';

describe('calculateCanvasDimensions', () => {
  it('scales the backing store for the device pixel ratio', () => {
    expect(calculateCanvasDimensions(1920, 1080, 2, 2)).toEqual({
      cssWidth: 1920,
      cssHeight: 1080,
      pixelWidth: 3840,
      pixelHeight: 2160,
      devicePixelRatio: 2,
    });
  });

  it('caps excessive ratios and protects against invalid dimensions', () => {
    expect(calculateCanvasDimensions(0, -10, Number.NaN, 2)).toEqual({
      cssWidth: 1,
      cssHeight: 1,
      pixelWidth: 1,
      pixelHeight: 1,
      devicePixelRatio: 1,
    });

    expect(calculateCanvasDimensions(100, 50, 3, 2).devicePixelRatio).toBe(2);
  });
});

describe('calculateCoverTransform', () => {
  it('centers and crops a source that does not match the display aspect ratio', () => {
    expect(
      calculateCoverTransform({ width: 640, height: 480 }, { width: 1920, height: 1080 }),
    ).toEqual({
      scale: 3,
      offsetX: 0,
      offsetY: -180,
    });
  });

  it('rejects unavailable source dimensions', () => {
    expect(() =>
      calculateCoverTransform({ width: 0, height: 0 }, { width: 1920, height: 1080 }),
    ).toThrow(RangeError);
  });
});

describe('cameraPointToDisplay', () => {
  it('mirrors camera x and matches the cover-cropped video space', () => {
    const sourceSize = { width: 640, height: 480 };
    const displaySize = { width: 1920, height: 1080 };

    expect(cameraPointToDisplay({ x: 0.25, y: 0.5 }, sourceSize, displaySize)).toEqual({
      x: 1440,
      y: 540,
    });

    expect(cameraPointToDisplay({ x: 0, y: 0 }, sourceSize, displaySize)).toEqual({
      x: 1920,
      y: -180,
    });
  });

  it('maps normalized coordinates into original video pixels before display mapping', () => {
    expect(
      normalizedCameraPointToVideo({ x: 0.25, y: 0.75 }, { width: 1280, height: 720 }),
    ).toEqual({ x: 320, y: 540 });
  });

  it('can map video pixels with or without horizontal mirroring', () => {
    const video = { width: 640, height: 480 };
    const display = { width: 1920, height: 1080 };

    expect(videoPointToDisplay({ x: 160, y: 240 }, video, display, false)).toEqual({
      x: 480,
      y: 540,
    });
    expect(videoPointToDisplay({ x: 160, y: 240 }, video, display, true)).toEqual({
      x: 1440,
      y: 540,
    });
  });

  it('accounts for horizontal cover cropping in a portrait viewport', () => {
    const mapped = cameraPointToDisplay(
      { x: 0.5, y: 0.25 },
      { width: 1920, height: 1080 },
      { width: 1080, height: 1920 },
    );

    expect(mapped.x).toBeCloseTo(540, 10);
    expect(mapped.y).toBeCloseTo(480, 10);
  });

  it('recomputes CSS coordinates proportionally after viewport resize', () => {
    const point = { x: 0.25, y: 0.5 };
    const video = { width: 1280, height: 720 };
    const large = cameraPointToDisplay(point, video, { width: 1920, height: 1080 });
    const small = cameraPointToDisplay(point, video, { width: 960, height: 540 });

    expect(small.x).toBeCloseTo(large.x / 2, 12);
    expect(small.y).toBeCloseTo(large.y / 2, 12);
  });
});
