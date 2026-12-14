import type {
  Category,
  HandLandmarkerResult,
  Landmark,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';

import { LandmarkSmoother, type LandmarkSmoothingConfig } from './LandmarkSmoother';
import {
  HAND_LANDMARK_COUNT,
  HAND_LANDMARK_INDEX,
  type HandTrackingMetrics,
  type HandTrackingSnapshot,
  type HandTrackingStatus,
  type HandTrackingViewState,
  type TrackedHand,
  type TrackingLandmark,
} from './HandTrackingTypes';
import type {
  HandLandmarkerConfiguration,
  HandLandmarkerFactory,
  HandLandmarkerRunner,
} from './MediaPipeHandLandmarkerFactory';

export interface HandTrackerConfiguration
  extends HandLandmarkerConfiguration, LandmarkSmoothingConfig {
  readonly targetUpdatesPerSecond: number;
  readonly debugVisualization: boolean;
}

export interface TrackingVideoSource {
  readonly mediaElement: HTMLVideoElement;
  readonly readyState: number;
  readonly currentTime: number;
  readonly width: number;
  readonly height: number;
  readonly isActive: boolean;
}

export interface TrackingScheduler {
  now(): number;
  requestFrame(callback: FrameRequestCallback): number;
  cancelFrame(id: number): void;
}

type TrackingListener = (snapshot: HandTrackingSnapshot) => void;

const EMPTY_METRICS: HandTrackingMetrics = {
  updatesPerSecond: 0,
  averageInferenceMilliseconds: 0,
  inferenceCount: 0,
};

const browserTrackingScheduler: TrackingScheduler = {
  now: () => performance.now(),
  requestFrame: (callback) => window.requestAnimationFrame(callback),
  cancelFrame: (id) => window.cancelAnimationFrame(id),
};

export class BrowserTrackingVideoSource implements TrackingVideoSource {
  public constructor(public readonly mediaElement: HTMLVideoElement) {}

  public get readyState(): number {
    return this.mediaElement.readyState;
  }

  public get currentTime(): number {
    return this.mediaElement.currentTime;
  }

  public get width(): number {
    return this.mediaElement.videoWidth;
  }

  public get height(): number {
    return this.mediaElement.videoHeight;
  }

  public get isActive(): boolean {
    const stream = this.mediaElement.srcObject;
    return (
      stream instanceof MediaStream &&
      stream.getVideoTracks().some((track) => track.readyState === 'live')
    );
  }
}

export class HandTracker {
  private readonly listeners = new Set<TrackingListener>();
  private readonly smoother: LandmarkSmoother;
  private runner: HandLandmarkerRunner | null = null;
  private initializationPromise: Promise<void> | null = null;
  private frameRequestId: number | null = null;
  private running = false;
  private inferenceInProgress = false;
  private destroyed = false;
  private lastVideoTime = -1;
  private lastInferenceWallTime = Number.NEGATIVE_INFINITY;
  private lastInferenceTimestamp = Number.NEGATIVE_INFINITY;
  private lastMetricTimestamp: number | null = null;
  private snapshotValue: HandTrackingSnapshot;

  public constructor(
    private readonly video: TrackingVideoSource,
    private readonly factory: HandLandmarkerFactory,
    private readonly config: HandTrackerConfiguration,
    private readonly scheduler: TrackingScheduler = browserTrackingScheduler,
  ) {
    this.smoother = new LandmarkSmoother(config);
    this.snapshotValue = createSnapshot(
      'unavailable',
      'Hand tracking is not initialized.',
      config.debugVisualization,
    );
  }

  public get snapshot(): HandTrackingSnapshot {
    return this.snapshotValue;
  }

  public get viewState(): HandTrackingViewState {
    return {
      status: this.snapshotValue.status,
      message: this.snapshotValue.message,
      debugVisible: this.snapshotValue.debugVisible,
      updatesPerSecond: this.snapshotValue.metrics.updatesPerSecond,
      averageInferenceMilliseconds: this.snapshotValue.metrics.averageInferenceMilliseconds,
    };
  }

  public subscribe(listener: TrackingListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshotValue);
    return () => this.listeners.delete(listener);
  }

  public initialize(): Promise<void> {
    if (this.destroyed) {
      return Promise.reject(new Error('Hand tracker has been destroyed.'));
    }
    if (this.runner !== null) {
      return Promise.resolve();
    }
    if (this.initializationPromise !== null) {
      return this.initializationPromise;
    }

    this.updateStatus('initializing', 'Loading hand-tracking model…');
    this.initializationPromise = this.factory
      .create(this.config)
      .then((runner) => {
        if (this.destroyed) {
          runner.close();
          return;
        }
        this.runner = runner;
        this.updateStatus('ready', 'Hand tracking ready. Start the camera to begin.');
      })
      .catch((error: unknown) => {
        if (!this.destroyed) {
          this.updateStatus(
            'initialization-failed',
            'Hand-tracking model could not be initialized.',
          );
        }
        throw error;
      });
    return this.initializationPromise;
  }

  public async start(): Promise<void> {
    if (this.running || this.destroyed) {
      return;
    }

    await this.initialize();
    if (this.runner === null || this.destroyed || this.running) {
      return;
    }

    this.running = true;
    this.lastVideoTime = -1;
    this.lastInferenceWallTime = Number.NEGATIVE_INFINITY;
    this.lastInferenceTimestamp = Number.NEGATIVE_INFINITY;
    this.lastMetricTimestamp = null;
    this.smoother.reset();
    this.updateStatus('searching', 'Looking for one hand…');
    this.frameRequestId = this.scheduler.requestFrame(this.processFrame);
  }

  public stop(): void {
    this.running = false;
    this.inferenceInProgress = false;
    if (this.frameRequestId !== null) {
      this.scheduler.cancelFrame(this.frameRequestId);
      this.frameRequestId = null;
    }
    this.smoother.reset();
    this.updateSnapshot({
      ...this.snapshotValue,
      status: 'stopped',
      hands: [],
      message: 'Hand tracking stopped.',
    });
  }

  public toggleDebugVisualization(): void {
    this.updateSnapshot({
      ...this.snapshotValue,
      debugVisible: !this.snapshotValue.debugVisible,
    });
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.stop();
    this.runner?.close();
    this.runner = null;
    this.listeners.clear();
  }

  private readonly processFrame = (frameTimestamp: number): void => {
    this.frameRequestId = null;
    if (!this.running || this.destroyed) {
      return;
    }

    if (!this.video.isActive) {
      this.stop();
      return;
    }

    const minimumInterval = 1_000 / this.config.targetUpdatesPerSecond;
    const isDecodedFrameAvailable =
      this.video.readyState >= 2 && this.video.width > 0 && this.video.height > 0;
    const isNewVideoFrame = this.video.currentTime !== this.lastVideoTime;
    const frequencyAllowsUpdate = frameTimestamp - this.lastInferenceWallTime >= minimumInterval;

    if (
      this.runner !== null &&
      isDecodedFrameAvailable &&
      isNewVideoFrame &&
      frequencyAllowsUpdate &&
      !this.inferenceInProgress
    ) {
      this.runInference(frameTimestamp);
    }

    if (this.running) {
      this.frameRequestId = this.scheduler.requestFrame(this.processFrame);
    }
  };

  private runInference(frameTimestamp: number): void {
    const runner = this.runner;
    if (runner === null) {
      return;
    }

    this.inferenceInProgress = true;
    this.lastVideoTime = this.video.currentTime;
    this.lastInferenceWallTime = frameTimestamp;
    const detectionTimestamp = Math.max(frameTimestamp, this.lastInferenceTimestamp + 0.001);
    this.lastInferenceTimestamp = detectionTimestamp;
    const inferenceStarted = this.scheduler.now();

    try {
      const result = runner.detectForVideo(this.video.mediaElement, detectionTimestamp);
      const inferenceDuration = Math.max(0, this.scheduler.now() - inferenceStarted);
      this.handleResult(result, detectionTimestamp, inferenceDuration);
    } catch {
      this.running = false;
      this.updateStatus('inference-failed', 'Hand tracking stopped after an inference error.');
    } finally {
      this.inferenceInProgress = false;
    }
  }

  private handleResult(
    result: HandLandmarkerResult,
    timestampMilliseconds: number,
    inferenceDurationMilliseconds: number,
  ): void {
    const metrics = updateMetrics(
      this.snapshotValue.metrics,
      this.lastMetricTimestamp,
      timestampMilliseconds,
      inferenceDurationMilliseconds,
    );
    this.lastMetricTimestamp = timestampMilliseconds;

    const firstLandmarks = result.landmarks[0];
    if (firstLandmarks === undefined || firstLandmarks.length !== HAND_LANDMARK_COUNT) {
      this.smoother.markMissing(timestampMilliseconds);
      this.updateSnapshot({
        ...this.snapshotValue,
        timestampMilliseconds,
        status: 'temporarily-missing',
        hands: [],
        videoSize: { width: this.video.width, height: this.video.height },
        metrics,
        message: 'Hand temporarily not detected.',
      });
      return;
    }

    const rawLandmarks = firstLandmarks.map(copyNormalizedLandmark);
    const smoothedLandmarks = this.smoother.smooth(rawLandmarks, timestampMilliseconds);
    const worldLandmarks = (result.worldLandmarks[0] ?? []).map(copyWorldLandmark);
    const handedness = copyHandedness(result.handedness[0]?.[0]);
    const hand = createTrackedHand(rawLandmarks, smoothedLandmarks, worldLandmarks, handedness);

    this.updateSnapshot({
      ...this.snapshotValue,
      timestampMilliseconds,
      status: 'detected',
      hands: [hand],
      videoSize: { width: this.video.width, height: this.video.height },
      metrics,
      message: handedness === null ? 'Hand detected.' : `${handedness.label} hand detected.`,
    });
  }

  private updateStatus(status: HandTrackingStatus, message: string): void {
    this.updateSnapshot({
      ...this.snapshotValue,
      status,
      hands: status === 'detected' ? this.snapshotValue.hands : [],
      message,
    });
  }

  private updateSnapshot(snapshot: HandTrackingSnapshot): void {
    this.snapshotValue = snapshot;
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }
}

function createSnapshot(
  status: HandTrackingStatus,
  message: string,
  debugVisible: boolean,
): HandTrackingSnapshot {
  return {
    timestampMilliseconds: 0,
    status,
    hands: [],
    videoSize: null,
    metrics: EMPTY_METRICS,
    debugVisible,
    message,
  };
}

function createTrackedHand(
  rawLandmarks: readonly TrackingLandmark[],
  smoothedLandmarks: readonly TrackingLandmark[],
  worldLandmarks: readonly TrackingLandmark[],
  handedness: TrackedHand['handedness'],
): TrackedHand {
  return {
    rawLandmarks,
    smoothedLandmarks,
    worldLandmarks,
    handedness,
    keyPoints: {
      wrist: landmarkPair(rawLandmarks, smoothedLandmarks, HAND_LANDMARK_INDEX.wrist),
      thumbTip: landmarkPair(rawLandmarks, smoothedLandmarks, HAND_LANDMARK_INDEX.thumbTip),
      indexMcp: landmarkPair(rawLandmarks, smoothedLandmarks, HAND_LANDMARK_INDEX.indexMcp),
      indexTip: landmarkPair(rawLandmarks, smoothedLandmarks, HAND_LANDMARK_INDEX.indexTip),
      middleTip: landmarkPair(rawLandmarks, smoothedLandmarks, HAND_LANDMARK_INDEX.middleTip),
    },
  };
}

function landmarkPair(
  raw: readonly TrackingLandmark[],
  smoothed: readonly TrackingLandmark[],
  index: number,
) {
  const rawLandmark = raw[index];
  const smoothedLandmark = smoothed[index];
  if (rawLandmark === undefined || smoothedLandmark === undefined) {
    throw new Error(`Missing required hand landmark ${index}.`);
  }
  return { raw: rawLandmark, smoothed: smoothedLandmark };
}

function copyNormalizedLandmark(landmark: NormalizedLandmark): TrackingLandmark {
  return copyLandmark(landmark);
}

function copyWorldLandmark(landmark: Landmark): TrackingLandmark {
  return copyLandmark(landmark);
}

function copyLandmark(landmark: NormalizedLandmark | Landmark): TrackingLandmark {
  const copy: {
    x: number;
    y: number;
    z: number;
    visibility: number;
    presence?: number;
  } = {
    x: landmark.x,
    y: landmark.y,
    z: landmark.z,
    visibility: landmark.visibility,
  };
  if (landmark.presence !== undefined) {
    copy.presence = landmark.presence;
  }
  return copy;
}

function copyHandedness(category: Category | undefined): TrackedHand['handedness'] {
  if (category === undefined) {
    return null;
  }
  return { label: category.categoryName, score: category.score };
}

function updateMetrics(
  previous: HandTrackingMetrics,
  previousTimestamp: number | null,
  timestamp: number,
  inferenceDuration: number,
): HandTrackingMetrics {
  const interval = previousTimestamp === null ? 0 : timestamp - previousTimestamp;
  const currentRate = interval > 0 ? 1_000 / interval : 0;
  return {
    updatesPerSecond:
      previous.updatesPerSecond === 0
        ? currentRate
        : previous.updatesPerSecond * 0.8 + currentRate * 0.2,
    averageInferenceMilliseconds:
      previous.inferenceCount === 0
        ? inferenceDuration
        : previous.averageInferenceMilliseconds * 0.8 + inferenceDuration * 0.2,
    inferenceCount: previous.inferenceCount + 1,
  };
}
