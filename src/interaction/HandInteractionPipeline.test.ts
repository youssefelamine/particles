import { describe, expect, it } from 'vitest';

import { PinchGestureRecognizer } from '../gestures/PinchGestureRecognizer';
import type {
  HandTrackingSnapshot,
  TrackedHand,
  TrackingLandmark,
} from '../vision/HandTrackingTypes';
import { VectorFieldEngine } from '../vector-field/DirectionalField';
import { HandInteractionAdapter } from './HandInteractionAdapter';
import { VectorInteractionController } from './VectorInteractionController';
import { VectorScene } from './VectorScene';

describe('synthetic hand interaction pipeline', () => {
  it('creates exactly one vector from a complete pinch despite repeated active observations', () => {
    const pipeline = createPipeline();
    pipeline.adapter.process(trackingSnapshot(0, 0.2, 0.7));
    pipeline.adapter.process(trackingSnapshot(83, 0.2, 0.7));
    pipeline.adapter.process(trackingSnapshot(125, 0.2, 0.65));
    pipeline.adapter.process(trackingSnapshot(208, 0.2, 0.55));
    pipeline.adapter.process(trackingSnapshot(220, 0.2, 0.55));
    pipeline.adapter.process(trackingSnapshot(250, 0.6, 0.55));
    pipeline.adapter.process(trackingSnapshot(333, 0.6, 0.55));
    pipeline.adapter.process(trackingSnapshot(333, 0.6, 0.55));
    pipeline.adapter.process(trackingSnapshot(375, 0.6, 0.55));

    expect(pipeline.scene.objects).toHaveLength(1);
    expect(pipeline.engine.fields).toHaveLength(1);
  });

  it.each(['vortex', 'attractor', 'repulsor'] as const)(
    'creates exactly one %s through the synthetic pinch pipeline',
    (tool) => {
      const pipeline = createPipeline();
      pipeline.interaction.setActiveTool(tool);
      pipeline.adapter.process(trackingSnapshot(0, 0.2, 0.7));
      pipeline.adapter.process(trackingSnapshot(83, 0.2, 0.7));
      pipeline.adapter.process(trackingSnapshot(208, 0.2, 0.55));
      pipeline.adapter.process(trackingSnapshot(250, 0.6, 0.55));
      pipeline.adapter.process(trackingSnapshot(333, 0.6, 0.55));

      expect(pipeline.scene.objects).toHaveLength(1);
      expect(pipeline.scene.objects[0]?.type).toBe(tool);
      expect(pipeline.engine.fields).toHaveLength(1);
    },
  );

  it('cancels a completed pinch whose vector is shorter than the minimum', () => {
    const pipeline = createPipeline();
    pipeline.adapter.process(trackingSnapshot(0, 0.2, 0.7));
    pipeline.adapter.process(trackingSnapshot(83, 0.2, 0.7));
    pipeline.adapter.process(trackingSnapshot(208, 0.2, 0.69));
    pipeline.adapter.process(trackingSnapshot(250, 0.6, 0.69));
    pipeline.adapter.process(trackingSnapshot(333, 0.6, 0.69));

    expect(pipeline.scene.vectors).toHaveLength(0);
  });

  it('cancels unfinished creation after extended tracking loss', () => {
    const pipeline = createPipeline();
    pipeline.adapter.process(trackingSnapshot(0, 0.2, 0.7));
    pipeline.adapter.process(trackingSnapshot(83, 0.2, 0.7));
    pipeline.adapter.process(trackingSnapshot(208, 0.2, 0.55));
    pipeline.adapter.process(missingSnapshot(250));
    pipeline.adapter.process(missingSnapshot(471));

    expect(pipeline.scene.vectors).toHaveLength(0);
    expect(pipeline.scene.preview).toBeNull();
    expect(pipeline.interaction.viewState.state).toBe('IDLE');
  });

  it('suspends a drag across brief loss without jumping on reacquisition', () => {
    const pipeline = createPipeline();
    const vector = pipeline.scene.create({ x: 300, y: 300 }, { x: 450, y: 300 });
    if (vector === null) {
      throw new Error('Expected test vector to be created.');
    }

    pipeline.adapter.process(trackingSnapshot(0, 0.2, 0.625));
    pipeline.adapter.process(trackingSnapshot(83, 0.2, 0.625));
    pipeline.adapter.process(trackingSnapshot(125, 0.2, 0.6));
    const originBeforeLoss = { ...vector.origin };
    pipeline.adapter.process(missingSnapshot(150));
    pipeline.adapter.process(trackingSnapshot(250, 0.2, 0.6));

    expect(vector.origin.x).toBeCloseTo(originBeforeLoss.x);
    expect(vector.origin.y).toBeCloseTo(originBeforeLoss.y);
    expect(pipeline.scene.vectors).toHaveLength(1);
  });

  it('preserves a committed radial field when extended loss ends radius editing', () => {
    const pipeline = createPipeline();
    const object = pipeline.scene.createObject('attractor', { x: 300, y: 300 }, { x: 450, y: 300 });
    if (object === null || object.type === 'directional') {
      throw new Error('Expected radial test field to be created.');
    }
    pipeline.adapter.process(trackingSnapshot(0, 0.2, 0.55));
    pipeline.adapter.process(trackingSnapshot(83, 0.2, 0.55));
    pipeline.adapter.process(trackingSnapshot(125, 0.2, 0.5));
    const handleBeforeLoss = { ...object.radiusHandle };
    pipeline.adapter.process(missingSnapshot(150));
    pipeline.adapter.process(missingSnapshot(371));

    expect(pipeline.scene.objects).toHaveLength(1);
    expect(object.radiusHandle).toEqual(handleBeforeLoss);
    expect(pipeline.interaction.viewState.state).toBe('IDLE');
  });
});

function createPipeline() {
  const engine = new VectorFieldEngine([]);
  const scene = new VectorScene(engine, {
    minimumVectorLength: 28,
    maximumVectorLength: 260,
    strengthPerPixel: 1,
    maximumFieldStrength: 260,
    influenceRadius: 300,
    maximumVectorCount: 12,
  });
  const interaction = new VectorInteractionController(scene, {
    creationHoldDurationMilliseconds: 110,
    endpointRadius: 16,
    originRadius: 14,
    shaftTolerance: 11,
    handDragSmoothing: 1,
  });
  const recognizer = new PinchGestureRecognizer({
    minimumLandmarkConfidence: 0.5,
    activationRatio: 0.28,
    releaseRatio: 0.42,
    activationDurationMilliseconds: 70,
    releaseDurationMilliseconds: 70,
    trackingLossTimeoutMilliseconds: 220,
  });
  const adapter = new HandInteractionAdapter(recognizer, interaction, {
    getSize: () => ({ width: 1_000, height: 1_000 }),
  });
  return { adapter, interaction, scene, engine };
}

function trackingSnapshot(
  timestampMilliseconds: number,
  pinchRatio: number,
  centerX: number,
): HandTrackingSnapshot {
  const palmScale = 0.2;
  const landmarks = Array.from({ length: 21 }, () => landmark(centerX, 0.3));
  landmarks[0] = landmark(centerX, 0.5);
  landmarks[9] = landmark(centerX, 0.7);
  landmarks[5] = landmark(centerX - 0.1, 0.55);
  landmarks[17] = landmark(centerX + 0.1, 0.55);
  landmarks[8] = landmark(centerX - (pinchRatio * palmScale) / 2, 0.3);
  landmarks[4] = landmark(centerX + (pinchRatio * palmScale) / 2, 0.3);
  const hand: TrackedHand = {
    rawLandmarks: landmarks,
    smoothedLandmarks: landmarks.map((value) => ({ ...value })),
    worldLandmarks: landmarks,
    handedness: { label: 'Right', score: 1 },
    keyPoints: {
      wrist: pair(requiredLandmark(landmarks, 0)),
      thumbTip: pair(requiredLandmark(landmarks, 4)),
      indexMcp: pair(requiredLandmark(landmarks, 5)),
      indexTip: pair(requiredLandmark(landmarks, 8)),
      middleTip: pair(requiredLandmark(landmarks, 12)),
    },
  };
  return snapshot(timestampMilliseconds, 'detected', [hand]);
}

function missingSnapshot(timestampMilliseconds: number): HandTrackingSnapshot {
  return snapshot(timestampMilliseconds, 'temporarily-missing', []);
}

function snapshot(
  timestampMilliseconds: number,
  status: HandTrackingSnapshot['status'],
  hands: readonly TrackedHand[],
): HandTrackingSnapshot {
  return {
    timestampMilliseconds,
    status,
    hands,
    videoSize: { width: 1_000, height: 1_000 },
    metrics: { updatesPerSecond: 24, averageInferenceMilliseconds: 8, inferenceCount: 1 },
    debugVisible: false,
    message: '',
  };
}

function landmark(x: number, y: number): TrackingLandmark {
  return { x, y, z: 0, visibility: 1, presence: 1 };
}

function pair(value: TrackingLandmark) {
  return { raw: value, smoothed: value };
}

function requiredLandmark(landmarks: readonly TrackingLandmark[], index: number): TrackingLandmark {
  const value = landmarks[index];
  if (value === undefined) {
    throw new Error(`Missing synthetic landmark ${index}.`);
  }
  return value;
}
