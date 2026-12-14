import { describe, expect, it } from 'vitest';

import type {
  HandTrackingSnapshot,
  TrackedHand,
  TrackingLandmark,
} from '../vision/HandTrackingTypes';
import { PinchGestureRecognizer } from './PinchGestureRecognizer';

const CONFIG = {
  minimumLandmarkConfidence: 0.5,
  activationRatio: 0.28,
  releaseRatio: 0.42,
  activationDurationMilliseconds: 70,
  releaseDurationMilliseconds: 60,
  trackingLossTimeoutMilliseconds: 200,
} as const;

describe('PinchGestureRecognizer', () => {
  it('uses palm-normalized distance, timed activation, and hysteretic release', () => {
    const recognizer = new PinchGestureRecognizer(CONFIG);

    expect(recognizer.update(snapshot(0, 0.2)).state).toBe('pinch-pending');
    expect(recognizer.update(snapshot(50, 0.2)).event).toBeNull();
    expect(recognizer.update(snapshot(75, 0.2)).event?.type).toBe('pinch-start');
    expect(recognizer.update(snapshot(90, 0.35)).event?.type).toBe('pinch-move');
    expect(recognizer.update(snapshot(100, 0.45)).state).toBe('release-pending');
    expect(recognizer.update(snapshot(130, 0.35)).state).toBe('pinch-active');
    expect(recognizer.update(snapshot(140, 0.46)).state).toBe('release-pending');
    expect(recognizer.update(snapshot(205, 0.46)).event?.type).toBe('pinch-end');
  });

  it('does not repeatedly activate while a pinch remains held', () => {
    const recognizer = new PinchGestureRecognizer({ ...CONFIG, activationDurationMilliseconds: 0 });
    expect(recognizer.update(snapshot(0, 0.2)).event?.type).toBe('pinch-start');
    expect(recognizer.update(snapshot(20, 0.2)).event?.type).toBe('pinch-move');
    expect(recognizer.update(snapshot(40, 0.2)).event?.type).toBe('pinch-move');
  });

  it('is invariant to hand scale', () => {
    const small = new PinchGestureRecognizer({ ...CONFIG, activationDurationMilliseconds: 0 });
    const large = new PinchGestureRecognizer({ ...CONFIG, activationDurationMilliseconds: 0 });
    expect(small.update(snapshot(0, 0.25, 0.2)).normalizedDistance).toBeCloseTo(0.25);
    expect(large.update(snapshot(0, 0.25, 0.5)).normalizedDistance).toBeCloseTo(0.25);
    expect(small.update(snapshot(0, 0.25, 0.2)).state).toBe(
      large.update(snapshot(0, 0.25, 0.5)).state,
    );
  });

  it('suspends through brief loss and cancels one active pinch after extended loss', () => {
    const recognizer = new PinchGestureRecognizer(CONFIG);
    recognizer.update(snapshot(0, 0.2));
    expect(recognizer.update(snapshot(75, 0.2)).event?.type).toBe('pinch-start');
    expect(recognizer.update(missingSnapshot(100)).state).toBe('tracking-lost');
    expect(recognizer.update(snapshot(180, 0.2)).event?.type).toBe('pinch-move');
    recognizer.update(missingSnapshot(200));
    expect(recognizer.update(missingSnapshot(401)).event?.type).toBe('pinch-cancel');
    expect(recognizer.update(missingSnapshot(450)).event).toBeNull();
    expect(recognizer.update(snapshot(500, 0.2)).state).toBe('pinch-pending');
  });

  it('rejects low-confidence and degenerate measurements safely', () => {
    const recognizer = new PinchGestureRecognizer(CONFIG);
    expect(recognizer.update(snapshot(0, 0.2, 0.4, 0.2)).state).toBe('tracking-lost');
    expect(recognizer.update(snapshot(20, 0.2, 0)).normalizedDistance).toBeNull();
  });

  it('requires a continuous activation hold', () => {
    const recognizer = new PinchGestureRecognizer(CONFIG);
    recognizer.update(snapshot(0, 0.2));
    expect(recognizer.update(snapshot(50, 0.35)).state).toBe('open');
    expect(recognizer.update(snapshot(80, 0.2)).state).toBe('pinch-pending');
    expect(recognizer.update(snapshot(120, 0.2)).event).toBeNull();
  });

  it('updates calibration while open and locks it during recognition', () => {
    const recognizer = new PinchGestureRecognizer(CONFIG);
    expect(
      recognizer.updateCalibration({
        activationRatio: 0.15,
        releaseRatio: 0.35,
        activationDurationMilliseconds: 80,
        releaseDurationMilliseconds: 90,
      }),
    ).toBe(true);
    expect(recognizer.update(snapshot(0, 0.2)).state).toBe('open');
    expect(recognizer.update(snapshot(10, 0.1)).state).toBe('pinch-pending');
    expect(recognizer.updateCalibration(recognizer.calibration)).toBe(false);
  });
});

function snapshot(
  timestampMilliseconds: number,
  pinchRatio: number,
  palmScale = 0.4,
  confidence = 1,
): HandTrackingSnapshot {
  const landmarks = Array.from({ length: 21 }, () => landmark(0.5, 0.5, confidence));
  landmarks[0] = landmark(0.5, 0.5, confidence);
  landmarks[9] = landmark(0.5, 0.5 + palmScale, confidence);
  landmarks[5] = landmark(0.5 - palmScale / 2, 0.65, confidence);
  landmarks[17] = landmark(0.5 + palmScale / 2, 0.65, confidence);
  landmarks[8] = landmark(0.5, 0.3, confidence);
  landmarks[4] = landmark(0.5 + pinchRatio * palmScale, 0.3, confidence);
  const hand: TrackedHand = {
    rawLandmarks: landmarks,
    smoothedLandmarks: landmarks.map((value) => ({ ...value })),
    worldLandmarks: landmarks,
    handedness: { label: 'Right', score: 0.99 },
    keyPoints: {
      wrist: pair(landmarks[0]!),
      thumbTip: pair(landmarks[4]!),
      indexMcp: pair(landmarks[5]!),
      indexTip: pair(landmarks[8]!),
      middleTip: pair(landmarks[12]!),
    },
  };
  return baseSnapshot(timestampMilliseconds, 'detected', [hand]);
}

function missingSnapshot(timestampMilliseconds: number): HandTrackingSnapshot {
  return baseSnapshot(timestampMilliseconds, 'temporarily-missing', []);
}

function baseSnapshot(
  timestampMilliseconds: number,
  status: HandTrackingSnapshot['status'],
  hands: readonly TrackedHand[],
): HandTrackingSnapshot {
  return {
    timestampMilliseconds,
    status,
    hands,
    videoSize: { width: 640, height: 480 },
    metrics: { updatesPerSecond: 24, averageInferenceMilliseconds: 8, inferenceCount: 1 },
    debugVisible: false,
    message: '',
  };
}

function landmark(x: number, y: number, confidence: number): TrackingLandmark {
  return { x, y, z: 0, visibility: confidence, presence: confidence };
}

function pair(value: TrackingLandmark) {
  return { raw: value, smoothed: value };
}
