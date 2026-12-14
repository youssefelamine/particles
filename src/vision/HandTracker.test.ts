import type { HandLandmarkerResult, NormalizedLandmark } from '@mediapipe/tasks-vision';
import { describe, expect, it } from 'vitest';

import { HandTracker, type TrackingScheduler, type TrackingVideoSource } from './HandTracker';
import type {
  HandLandmarkerConfiguration,
  HandLandmarkerFactory,
  HandLandmarkerRunner,
} from './MediaPipeHandLandmarkerFactory';

class FakeScheduler implements TrackingScheduler {
  public currentTime = 0;
  public requestedFrames = 0;
  public cancelledIds: number[] = [];
  private nextId = 1;
  private readonly callbacks = new Map<number, FrameRequestCallback>();

  public now(): number {
    return this.currentTime;
  }

  public requestFrame(callback: FrameRequestCallback): number {
    const id = this.nextId;
    this.nextId += 1;
    this.requestedFrames += 1;
    this.callbacks.set(id, callback);
    return id;
  }

  public cancelFrame(id: number): void {
    this.cancelledIds.push(id);
    this.callbacks.delete(id);
  }

  public runNextFrame(timestamp: number): void {
    this.currentTime = timestamp;
    const entry = this.callbacks.entries().next().value as
      [number, FrameRequestCallback] | undefined;
    if (entry === undefined) {
      throw new Error('No tracking frame was scheduled.');
    }
    this.callbacks.delete(entry[0]);
    entry[1](timestamp);
  }

  public advance(milliseconds: number): void {
    this.currentTime += milliseconds;
  }
}

class FakeVideo implements TrackingVideoSource {
  public readonly mediaElement = {} as HTMLVideoElement;
  public readyState = 4;
  public currentTime = 0;
  public width = 1280;
  public height = 720;
  public isActive = true;
}

class FakeRunner implements HandLandmarkerRunner {
  public readonly timestamps: number[] = [];
  public closeCalls = 0;
  public result: HandLandmarkerResult = noHandResult();
  public onDetect: (() => void) | null = null;

  public detectForVideo(
    _video: HTMLVideoElement,
    timestampMilliseconds: number,
  ): HandLandmarkerResult {
    this.timestamps.push(timestampMilliseconds);
    this.onDetect?.();
    return this.result;
  }

  public close(): void {
    this.closeCalls += 1;
  }
}

class FakeFactory implements HandLandmarkerFactory {
  public createCalls = 0;

  public constructor(
    private readonly runner: HandLandmarkerRunner,
    private readonly failure: Error | null = null,
  ) {}

  public async create(_config: HandLandmarkerConfiguration): Promise<HandLandmarkerRunner> {
    this.createCalls += 1;
    if (this.failure !== null) {
      throw this.failure;
    }
    return this.runner;
  }
}

const CONFIG = {
  wasmRootPath: '/mediapipe/wasm',
  modelAssetPath: '/mediapipe/models/hand_landmarker.task',
  maximumHands: 1,
  minimumDetectionConfidence: 0.55,
  minimumPresenceConfidence: 0.55,
  minimumTrackingConfidence: 0.55,
  delegate: 'GPU',
  allowCpuFallback: true,
  targetUpdatesPerSecond: 20,
  timeConstantMilliseconds: 50,
  trackingLossResetMilliseconds: 150,
  debugVisualization: false,
} as const;

function createTracker(factoryFailure: Error | null = null) {
  const scheduler = new FakeScheduler();
  const video = new FakeVideo();
  const runner = new FakeRunner();
  const factory = new FakeFactory(runner, factoryFailure);
  const tracker = new HandTracker(video, factory, CONFIG, scheduler);
  return { tracker, scheduler, video, runner, factory };
}

describe('HandTracker lifecycle and state', () => {
  it('does not infer before initialization or camera start', async () => {
    const { tracker, runner, factory, scheduler } = createTracker();

    expect(runner.timestamps).toHaveLength(0);
    expect(scheduler.requestedFrames).toBe(0);
    await tracker.initialize();
    expect(factory.createCalls).toBe(1);
    expect(tracker.snapshot.status).toBe('ready');
    expect(runner.timestamps).toHaveLength(0);
  });

  it('reports initialization failure without repeatedly creating a model', async () => {
    const { tracker, factory } = createTracker(new Error('model load failed'));

    await expect(tracker.initialize()).rejects.toThrow('model load failed');
    await expect(tracker.initialize()).rejects.toThrow('model load failed');

    expect(factory.createCalls).toBe(1);
    expect(tracker.snapshot.status).toBe('initialization-failed');
    expect(tracker.snapshot.hands).toEqual([]);
  });

  it('distinguishes missing, detected, loss, and recovery states', async () => {
    const { tracker, scheduler, video, runner } = createTracker();
    await tracker.start();

    video.currentTime = 0.01;
    scheduler.runNextFrame(0);
    expect(tracker.snapshot.status).toBe('temporarily-missing');
    expect(tracker.snapshot.hands).toEqual([]);

    runner.result = detectedHandResult(0.25);
    video.currentTime = 0.02;
    scheduler.runNextFrame(50);
    expect(tracker.snapshot.status).toBe('detected');
    expect(tracker.snapshot.hands[0]?.rawLandmarks).toHaveLength(21);
    expect(tracker.snapshot.hands[0]?.keyPoints.indexTip.raw.x).toBe(0.25);

    runner.result = noHandResult();
    video.currentTime = 0.03;
    scheduler.runNextFrame(100);
    expect(tracker.snapshot.status).toBe('temporarily-missing');
    expect(tracker.snapshot.hands).toHaveLength(0);

    runner.result = detectedHandResult(0.75);
    video.currentTime = 0.04;
    scheduler.runNextFrame(300);
    expect(tracker.snapshot.status).toBe('detected');
    expect(tracker.snapshot.hands[0]?.keyPoints.indexTip.smoothed.x).toBe(0.75);
  });

  it('stops scheduling on camera loss and closes resources safely', async () => {
    const { tracker, scheduler, video, runner } = createTracker();
    await tracker.start();
    video.isActive = false;

    scheduler.runNextFrame(0);
    expect(tracker.snapshot.status).toBe('stopped');
    expect(tracker.snapshot.hands).toEqual([]);

    tracker.destroy();
    tracker.destroy();
    expect(runner.closeCalls).toBe(1);
  });

  it('cancels its pending tracking frame when explicitly stopped', async () => {
    const { tracker, scheduler } = createTracker();
    await tracker.start();

    tracker.stop();

    expect(scheduler.cancelledIds).toEqual([1]);
    expect(tracker.snapshot.status).toBe('stopped');
  });
});

describe('HandTracker inference scheduling', () => {
  it('caps update frequency and skips duplicate decoded video frames', async () => {
    const { tracker, scheduler, video, runner } = createTracker();
    await tracker.start();

    video.currentTime = 0.01;
    scheduler.runNextFrame(0);
    video.currentTime = 0.02;
    scheduler.runNextFrame(20);
    scheduler.runNextFrame(50);
    scheduler.runNextFrame(100);

    expect(runner.timestamps).toEqual([0, 50]);
  });

  it('uses strictly monotonic detection timestamps and one RAF chain', async () => {
    const { tracker, scheduler, video, runner, factory } = createTracker();
    await Promise.all([tracker.start(), tracker.start()]);

    video.currentTime = 0.01;
    scheduler.runNextFrame(100);
    video.currentTime = 0.02;
    scheduler.runNextFrame(150);

    expect(factory.createCalls).toBe(1);
    expect(scheduler.requestedFrames).toBe(3);
    expect(runner.timestamps[1]).toBeGreaterThan(runner.timestamps[0] ?? 0);
    expect(runner.timestamps).toEqual([100, 150]);
  });

  it('records measured inference duration and update frequency', async () => {
    const { tracker, scheduler, video, runner } = createTracker();
    runner.result = detectedHandResult(0.5);
    runner.onDetect = () => scheduler.advance(6);
    await tracker.start();

    video.currentTime = 0.01;
    scheduler.runNextFrame(0);
    video.currentTime = 0.02;
    scheduler.runNextFrame(50);

    expect(tracker.snapshot.metrics.inferenceCount).toBe(2);
    expect(tracker.snapshot.metrics.averageInferenceMilliseconds).toBeCloseTo(6, 12);
    expect(tracker.snapshot.metrics.updatesPerSecond).toBeCloseTo(20, 12);
  });
});

function noHandResult(): HandLandmarkerResult {
  return { landmarks: [], worldLandmarks: [], handedness: [], handednesses: [] };
}

function detectedHandResult(x: number): HandLandmarkerResult {
  const landmarks = Array.from({ length: 21 }, (_, index) => landmark(index === 8 ? x : 0.5, 0.5));
  return {
    landmarks: [landmarks],
    worldLandmarks: [landmarks],
    handedness: [[{ score: 0.95, index: 0, categoryName: 'Right', displayName: 'Right' }]],
    handednesses: [[{ score: 0.95, index: 0, categoryName: 'Right', displayName: 'Right' }]],
  };
}

function landmark(x: number, y: number): NormalizedLandmark {
  return { x, y, z: 0, visibility: 1 };
}
