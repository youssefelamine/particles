import type { HandTrackingSnapshot, TrackingLandmark } from '../vision/HandTrackingTypes';
import type {
  PinchGestureConfiguration,
  PinchGestureEvent,
  PinchGestureObservation,
  PinchGestureState,
  PinchCalibration,
} from './GestureTypes';

const WRIST = 0;
const THUMB_TIP = 4;
const INDEX_MCP = 5;
const INDEX_TIP = 8;
const MIDDLE_MCP = 9;
const PINKY_MCP = 17;
const MINIMUM_PALM_SCALE = 1e-6;

interface PinchMeasurement {
  readonly distance: number;
  readonly palmScale: number;
  readonly confidence: number;
  readonly point: { readonly x: number; readonly y: number };
}

/**
 * Converts tracking snapshots into a hysteretic pinch signal. It depends only
 * on normalized landmark geometry and never performs display or scene mapping.
 */
export class PinchGestureRecognizer {
  private state: PinchGestureState = 'open';
  private stateBeforeLoss: Exclude<PinchGestureState, 'tracking-lost'> = 'open';
  private transitionStartedAt = 0;
  private lossStartedAt: number | null = null;
  private cancellationEmitted = false;
  private lastTimestamp = -Infinity;

  public constructor(private config: PinchGestureConfiguration) {
    validateCalibration(config);
  }

  public get calibration(): PinchCalibration {
    return {
      activationRatio: this.config.activationRatio,
      releaseRatio: this.config.releaseRatio,
      activationDurationMilliseconds: this.config.activationDurationMilliseconds,
      releaseDurationMilliseconds: this.config.releaseDurationMilliseconds,
    };
  }

  public get canCalibrate(): boolean {
    return this.state === 'open';
  }

  public updateCalibration(calibration: PinchCalibration): boolean {
    if (!this.canCalibrate) {
      return false;
    }
    validateCalibration(calibration);
    this.config = { ...this.config, ...calibration };
    return true;
  }

  public update(snapshot: HandTrackingSnapshot): PinchGestureObservation {
    const timestamp = Math.max(this.lastTimestamp, snapshot.timestampMilliseconds);
    this.lastTimestamp = timestamp;
    const measurement = measurePinch(snapshot, this.config.minimumLandmarkConfidence);

    if (measurement === null) {
      return this.handleTrackingLoss(timestamp);
    }

    this.restoreAfterTrackingLoss(timestamp);
    const ratio = measurement.distance / measurement.palmScale;
    const event = this.advanceState(timestamp, ratio, measurement.point);

    return {
      timestampMilliseconds: timestamp,
      state: this.state,
      normalizedDistance: ratio,
      palmScale: measurement.palmScale,
      confidence: measurement.confidence,
      point: measurement.point,
      event,
    };
  }

  public reset(): void {
    this.state = 'open';
    this.stateBeforeLoss = 'open';
    this.transitionStartedAt = 0;
    this.lossStartedAt = null;
    this.cancellationEmitted = false;
    this.lastTimestamp = -Infinity;
  }

  private advanceState(
    timestamp: number,
    ratio: number,
    point: { readonly x: number; readonly y: number },
  ): PinchGestureEvent | null {
    switch (this.state) {
      case 'open':
        if (ratio <= this.config.activationRatio) {
          this.state = 'pinch-pending';
          this.transitionStartedAt = timestamp;
          if (this.config.activationDurationMilliseconds === 0) {
            this.state = 'pinch-active';
            return event('pinch-start', timestamp, point);
          }
        }
        return null;

      case 'pinch-pending':
        if (ratio > this.config.activationRatio) {
          this.state = 'open';
          return null;
        }
        if (
          ratio <= this.config.activationRatio &&
          timestamp - this.transitionStartedAt >= this.config.activationDurationMilliseconds
        ) {
          this.state = 'pinch-active';
          return event('pinch-start', timestamp, point);
        }
        return null;

      case 'pinch-active':
        if (ratio >= this.config.releaseRatio) {
          this.state = 'release-pending';
          this.transitionStartedAt = timestamp;
          if (this.config.releaseDurationMilliseconds === 0) {
            this.state = 'open';
            return event('pinch-end', timestamp, point);
          }
          return null;
        }
        return event('pinch-move', timestamp, point);

      case 'release-pending':
        if (ratio < this.config.releaseRatio) {
          this.state = 'pinch-active';
          return event('pinch-move', timestamp, point);
        }
        if (timestamp - this.transitionStartedAt >= this.config.releaseDurationMilliseconds) {
          this.state = 'open';
          return event('pinch-end', timestamp, point);
        }
        return null;

      case 'tracking-lost':
        return null;
    }
  }

  private handleTrackingLoss(timestamp: number): PinchGestureObservation {
    if (this.state !== 'tracking-lost') {
      this.stateBeforeLoss = this.state;
      this.state = 'tracking-lost';
      this.lossStartedAt = timestamp;
      this.cancellationEmitted = false;
    }

    let cancellation: PinchGestureEvent | null = null;
    const lossDuration = timestamp - (this.lossStartedAt ?? timestamp);
    if (
      !this.cancellationEmitted &&
      lossDuration >= this.config.trackingLossTimeoutMilliseconds &&
      (this.stateBeforeLoss === 'pinch-active' ||
        this.stateBeforeLoss === 'release-pending' ||
        this.stateBeforeLoss === 'pinch-pending')
    ) {
      cancellation = event('pinch-cancel', timestamp, null);
      this.cancellationEmitted = true;
      this.stateBeforeLoss = 'open';
    }

    return {
      timestampMilliseconds: timestamp,
      state: 'tracking-lost',
      normalizedDistance: null,
      palmScale: null,
      confidence: 0,
      point: null,
      event: cancellation,
    };
  }

  private restoreAfterTrackingLoss(timestamp: number): void {
    if (this.state !== 'tracking-lost') {
      return;
    }

    const withinGracePeriod =
      !this.cancellationEmitted &&
      timestamp - (this.lossStartedAt ?? timestamp) < this.config.trackingLossTimeoutMilliseconds;
    this.state = withinGracePeriod ? this.stateBeforeLoss : 'open';
    if (this.state === 'pinch-pending' || this.state === 'release-pending') {
      this.transitionStartedAt = timestamp;
    }
    this.lossStartedAt = null;
    this.cancellationEmitted = false;
  }
}

function validateCalibration(calibration: PinchCalibration): void {
  if (
    !Number.isFinite(calibration.activationRatio) ||
    !Number.isFinite(calibration.releaseRatio) ||
    calibration.activationRatio <= 0 ||
    calibration.releaseRatio <= calibration.activationRatio
  ) {
    throw new RangeError('Pinch release ratio must be greater than the positive activation ratio.');
  }
  if (
    !Number.isFinite(calibration.activationDurationMilliseconds) ||
    !Number.isFinite(calibration.releaseDurationMilliseconds) ||
    calibration.activationDurationMilliseconds < 0 ||
    calibration.releaseDurationMilliseconds < 0
  ) {
    throw new RangeError('Pinch hold durations must be finite and non-negative.');
  }
}

function measurePinch(
  snapshot: HandTrackingSnapshot,
  minimumConfidence: number,
): PinchMeasurement | null {
  if (snapshot.status !== 'detected') {
    return null;
  }

  const hand = snapshot.hands[0];
  if (hand === undefined || hand.rawLandmarks.length < 21 || hand.smoothedLandmarks.length < 21) {
    return null;
  }

  const wrist = hand.rawLandmarks[WRIST];
  const thumb = hand.rawLandmarks[THUMB_TIP];
  const indexMcp = hand.rawLandmarks[INDEX_MCP];
  const index = hand.rawLandmarks[INDEX_TIP];
  const middleMcp = hand.rawLandmarks[MIDDLE_MCP];
  const pinkyMcp = hand.rawLandmarks[PINKY_MCP];
  const smoothThumb = hand.smoothedLandmarks[THUMB_TIP];
  const smoothIndex = hand.smoothedLandmarks[INDEX_TIP];
  if (
    wrist === undefined ||
    thumb === undefined ||
    indexMcp === undefined ||
    index === undefined ||
    middleMcp === undefined ||
    pinkyMcp === undefined ||
    smoothThumb === undefined ||
    smoothIndex === undefined
  ) {
    return null;
  }

  const confidence = Math.min(
    landmarkConfidence(wrist),
    landmarkConfidence(thumb),
    landmarkConfidence(indexMcp),
    landmarkConfidence(index),
    landmarkConfidence(middleMcp),
    landmarkConfidence(pinkyMcp),
  );
  if (
    !isFiniteLandmark(wrist) ||
    !isFiniteLandmark(thumb) ||
    !isFiniteLandmark(indexMcp) ||
    !isFiniteLandmark(index) ||
    !isFiniteLandmark(middleMcp) ||
    !isFiniteLandmark(pinkyMcp) ||
    !isFiniteLandmark(smoothThumb) ||
    !isFiniteLandmark(smoothIndex)
  ) {
    return null;
  }
  const palmScale = (distance(wrist, middleMcp) + distance(indexMcp, pinkyMcp)) / 2;
  if (
    !Number.isFinite(confidence) ||
    confidence < minimumConfidence ||
    !Number.isFinite(palmScale) ||
    palmScale <= MINIMUM_PALM_SCALE
  ) {
    return null;
  }

  return {
    distance: distance(thumb, index),
    palmScale,
    confidence,
    point: {
      x: (smoothThumb.x + smoothIndex.x) / 2,
      y: (smoothThumb.y + smoothIndex.y) / 2,
    },
  };
}

function landmarkConfidence(landmark: TrackingLandmark): number {
  const visibility =
    Number.isFinite(landmark.visibility) && landmark.visibility > 0 ? landmark.visibility : 1;
  const presence = Number.isFinite(landmark.presence) ? (landmark.presence ?? 1) : 1;
  return Math.min(visibility, presence);
}

function isFiniteLandmark(landmark: TrackingLandmark): boolean {
  return Number.isFinite(landmark.x) && Number.isFinite(landmark.y);
}

function distance(a: TrackingLandmark, b: TrackingLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function event(
  type: PinchGestureEvent['type'],
  timestampMilliseconds: number,
  point: PinchGestureEvent['point'],
): PinchGestureEvent {
  return { type, timestampMilliseconds, point };
}
