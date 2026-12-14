import type { Size } from '../rendering/displayMetrics';

export const HAND_LANDMARK_COUNT = 21;

export const HAND_LANDMARK_INDEX = {
  wrist: 0,
  thumbTip: 4,
  indexMcp: 5,
  indexTip: 8,
  middleTip: 12,
} as const;

export interface TrackingLandmark {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly visibility: number;
  readonly presence?: number;
}

export interface Handedness {
  readonly label: string;
  readonly score: number;
}

export interface TrackedLandmarkPair {
  readonly raw: TrackingLandmark;
  readonly smoothed: TrackingLandmark;
}

export interface TrackedHand {
  readonly rawLandmarks: readonly TrackingLandmark[];
  readonly smoothedLandmarks: readonly TrackingLandmark[];
  readonly worldLandmarks: readonly TrackingLandmark[];
  readonly handedness: Handedness | null;
  readonly keyPoints: {
    readonly wrist: TrackedLandmarkPair;
    readonly thumbTip: TrackedLandmarkPair;
    readonly indexMcp: TrackedLandmarkPair;
    readonly indexTip: TrackedLandmarkPair;
    readonly middleTip: TrackedLandmarkPair;
  };
}

export type HandTrackingStatus =
  | 'unavailable'
  | 'initializing'
  | 'ready'
  | 'searching'
  | 'detected'
  | 'temporarily-missing'
  | 'initialization-failed'
  | 'inference-failed'
  | 'stopped';

export interface HandTrackingMetrics {
  readonly updatesPerSecond: number;
  readonly averageInferenceMilliseconds: number;
  readonly inferenceCount: number;
}

export interface HandTrackingSnapshot {
  readonly timestampMilliseconds: number;
  readonly status: HandTrackingStatus;
  readonly hands: readonly TrackedHand[];
  readonly videoSize: Size | null;
  readonly metrics: HandTrackingMetrics;
  readonly debugVisible: boolean;
  readonly message: string;
}

export interface HandTrackingViewState {
  readonly status: HandTrackingStatus;
  readonly message: string;
  readonly debugVisible: boolean;
  readonly updatesPerSecond: number;
  readonly averageInferenceMilliseconds: number;
}
