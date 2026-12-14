import { describe, expect, it } from 'vitest';

import { PinchGestureRecognizer } from '../gestures/PinchGestureRecognizer';
import { VectorFieldEngine } from '../vector-field/DirectionalField';
import { InteractionCalibrationController } from './InteractionCalibration';
import { VectorInteractionController } from './VectorInteractionController';
import { VectorScene } from './VectorScene';

describe('InteractionCalibrationController', () => {
  it('applies valid values atomically while both state machines are idle', () => {
    const { calibration, recognizer, interaction } = createCalibration();
    const result = calibration.apply({
      activationRatio: 0.3,
      releaseRatio: 0.48,
      activationDurationMilliseconds: 90,
      releaseDurationMilliseconds: 80,
      creationHoldDurationMilliseconds: 140,
    });

    expect(result.applied).toBe(true);
    expect(recognizer.calibration.activationRatio).toBe(0.3);
    expect(interaction.creationHoldDurationMilliseconds).toBe(140);
    interaction.begin('hand', { x: 0, y: 0 }, 0);
    interaction.move('hand', { x: 100, y: 0 }, 120);
    expect(interaction.viewState.state).toBe('CREATE_PENDING');
    interaction.move('hand', { x: 100, y: 0 }, 140);
    expect(interaction.viewState.state).toBe('CREATING_VECTOR');
  });

  it('rejects invalid hysteresis without partially applying values', () => {
    const { calibration } = createCalibration();
    const before = calibration.values;
    const result = calibration.apply({
      ...before,
      activationRatio: 0.5,
      releaseRatio: 0.4,
    });

    expect(result.applied).toBe(false);
    expect(calibration.values).toEqual(before);
  });

  it('locks calibration during an active interaction', () => {
    const { calibration, interaction } = createCalibration();
    interaction.begin('pointer', { x: 10, y: 10 }, 0);
    const result = calibration.apply({
      ...calibration.values,
      creationHoldDurationMilliseconds: 200,
    });

    expect(result.applied).toBe(false);
    expect(interaction.creationHoldDurationMilliseconds).toBe(110);
  });
});

function createCalibration() {
  const recognizer = new PinchGestureRecognizer({
    minimumLandmarkConfidence: 0.5,
    activationRatio: 0.28,
    releaseRatio: 0.42,
    activationDurationMilliseconds: 70,
    releaseDurationMilliseconds: 70,
    trackingLossTimeoutMilliseconds: 220,
  });
  const scene = new VectorScene(new VectorFieldEngine([]), {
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
  return {
    recognizer,
    interaction,
    calibration: new InteractionCalibrationController(recognizer, interaction),
  };
}
