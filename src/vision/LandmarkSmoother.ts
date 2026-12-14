import { HAND_LANDMARK_INDEX, type TrackingLandmark } from './HandTrackingTypes';

export interface LandmarkSmoothingConfig {
  readonly timeConstantMilliseconds: number;
  readonly trackingLossResetMilliseconds: number;
}

interface SmoothedState {
  x: number;
  y: number;
  z: number;
  timestampMilliseconds: number;
}

const SMOOTHED_INDICES = new Set<number>([
  HAND_LANDMARK_INDEX.wrist,
  HAND_LANDMARK_INDEX.thumbTip,
  HAND_LANDMARK_INDEX.indexTip,
]);

export class LandmarkSmoother {
  private readonly states = new Map<number, SmoothedState>();
  private missingSinceMilliseconds: number | null = null;

  public constructor(private readonly config: LandmarkSmoothingConfig) {}

  public smooth(
    landmarks: readonly TrackingLandmark[],
    timestampMilliseconds: number,
  ): readonly TrackingLandmark[] {
    if (!Number.isFinite(timestampMilliseconds)) {
      return landmarks.map((landmark) => cloneLandmark(landmark));
    }

    if (
      this.missingSinceMilliseconds !== null &&
      timestampMilliseconds - this.missingSinceMilliseconds >=
        this.config.trackingLossResetMilliseconds
    ) {
      this.states.clear();
    }
    this.missingSinceMilliseconds = null;

    return landmarks.map((landmark, index) => {
      if (!SMOOTHED_INDICES.has(index) || !isFiniteLandmark(landmark)) {
        return cloneLandmark(landmark);
      }

      const previous = this.states.get(index);
      if (previous === undefined) {
        this.states.set(index, {
          x: landmark.x,
          y: landmark.y,
          z: landmark.z,
          timestampMilliseconds,
        });
        return cloneLandmark(landmark);
      }

      const elapsed = Math.max(0, timestampMilliseconds - previous.timestampMilliseconds);
      const alpha =
        this.config.timeConstantMilliseconds <= 0
          ? 1
          : 1 - Math.exp(-elapsed / this.config.timeConstantMilliseconds);
      previous.x += (landmark.x - previous.x) * alpha;
      previous.y += (landmark.y - previous.y) * alpha;
      previous.z += (landmark.z - previous.z) * alpha;
      previous.timestampMilliseconds = Math.max(
        previous.timestampMilliseconds,
        timestampMilliseconds,
      );

      return cloneLandmark(landmark, previous);
    });
  }

  public markMissing(timestampMilliseconds: number): void {
    if (this.missingSinceMilliseconds === null && Number.isFinite(timestampMilliseconds)) {
      this.missingSinceMilliseconds = timestampMilliseconds;
    }
  }

  public reset(): void {
    this.states.clear();
    this.missingSinceMilliseconds = null;
  }
}

function cloneLandmark(
  landmark: TrackingLandmark,
  coordinates: Readonly<{ x: number; y: number; z: number }> = landmark,
): TrackingLandmark {
  const clone: {
    x: number;
    y: number;
    z: number;
    visibility: number;
    presence?: number;
  } = {
    x: coordinates.x,
    y: coordinates.y,
    z: coordinates.z,
    visibility: landmark.visibility,
  };
  if (landmark.presence !== undefined) {
    clone.presence = landmark.presence;
  }
  return clone;
}

function isFiniteLandmark(landmark: TrackingLandmark): boolean {
  return Number.isFinite(landmark.x) && Number.isFinite(landmark.y) && Number.isFinite(landmark.z);
}
