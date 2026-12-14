import type { PinchCalibration } from '../gestures/GestureTypes';
import { PinchGestureRecognizer } from '../gestures/PinchGestureRecognizer';
import { VectorInteractionController } from './VectorInteractionController';

export interface InteractionCalibration extends PinchCalibration {
  readonly creationHoldDurationMilliseconds: number;
}

export interface CalibrationResult {
  readonly applied: boolean;
  readonly message: string;
}

/** Applies calibration atomically and only while both state machines are idle. */
export class InteractionCalibrationController {
  public constructor(
    private readonly recognizer: PinchGestureRecognizer,
    private readonly interaction: VectorInteractionController,
  ) {}

  public get values(): InteractionCalibration {
    return {
      ...this.recognizer.calibration,
      creationHoldDurationMilliseconds: this.interaction.creationHoldDurationMilliseconds,
    };
  }

  public get canCalibrate(): boolean {
    return this.recognizer.canCalibrate && this.interaction.canCalibrate;
  }

  public apply(values: InteractionCalibration): CalibrationResult {
    try {
      validate(values);
    } catch (error: unknown) {
      return {
        applied: false,
        message: error instanceof Error ? error.message : 'Calibration values are invalid.',
      };
    }

    if (!this.canCalibrate) {
      return { applied: false, message: 'Finish the active gesture before changing calibration.' };
    }

    this.recognizer.updateCalibration(values);
    this.interaction.updateCreationHoldDuration(values.creationHoldDurationMilliseconds);
    return { applied: true, message: 'Calibration applied for this session.' };
  }
}

function validate(values: InteractionCalibration): void {
  if (
    !Number.isFinite(values.activationRatio) ||
    !Number.isFinite(values.releaseRatio) ||
    values.activationRatio <= 0 ||
    values.releaseRatio <= values.activationRatio
  ) {
    throw new RangeError('Release threshold must be greater than activation threshold.');
  }
  for (const duration of [
    values.activationDurationMilliseconds,
    values.releaseDurationMilliseconds,
    values.creationHoldDurationMilliseconds,
  ]) {
    if (!Number.isFinite(duration) || duration < 0 || duration > 2_000) {
      throw new RangeError('Hold durations must be between 0 and 2000 ms.');
    }
  }
}
