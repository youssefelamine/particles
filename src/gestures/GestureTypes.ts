import type { Vector2 } from '../vector-field/DirectionalField';

export type PinchGestureState =
  'open' | 'pinch-pending' | 'pinch-active' | 'release-pending' | 'tracking-lost';

export type PinchGestureEventType = 'pinch-start' | 'pinch-move' | 'pinch-end' | 'pinch-cancel';

export interface PinchGestureEvent {
  readonly type: PinchGestureEventType;
  readonly timestampMilliseconds: number;
  readonly point: Vector2 | null;
}

export interface PinchGestureObservation {
  readonly timestampMilliseconds: number;
  readonly state: PinchGestureState;
  readonly normalizedDistance: number | null;
  readonly palmScale: number | null;
  readonly confidence: number;
  readonly point: Vector2 | null;
  readonly event: PinchGestureEvent | null;
}

export interface PinchGestureConfiguration {
  readonly minimumLandmarkConfidence: number;
  readonly activationRatio: number;
  readonly releaseRatio: number;
  readonly activationDurationMilliseconds: number;
  readonly releaseDurationMilliseconds: number;
  readonly trackingLossTimeoutMilliseconds: number;
}

export interface PinchCalibration {
  readonly activationRatio: number;
  readonly releaseRatio: number;
  readonly activationDurationMilliseconds: number;
  readonly releaseDurationMilliseconds: number;
}
