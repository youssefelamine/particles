import {
  FilesetResolver,
  HandLandmarker,
  type HandLandmarkerResult,
} from '@mediapipe/tasks-vision';

export interface HandLandmarkerConfiguration {
  readonly wasmRootPath: string;
  readonly modelAssetPath: string;
  readonly maximumHands: number;
  readonly minimumDetectionConfidence: number;
  readonly minimumPresenceConfidence: number;
  readonly minimumTrackingConfidence: number;
  readonly delegate: 'CPU' | 'GPU';
  readonly allowCpuFallback: boolean;
}

export interface HandLandmarkerRunner {
  detectForVideo(video: HTMLVideoElement, timestampMilliseconds: number): HandLandmarkerResult;
  close(): void;
}

export interface HandLandmarkerFactory {
  create(config: HandLandmarkerConfiguration): Promise<HandLandmarkerRunner>;
}

type VisionFileset = Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>;
type HandLandmarkerOptions = Parameters<typeof HandLandmarker.createFromOptions>[1];

export interface HandLandmarkerFactoryRuntime {
  resolveFileset(path: string): Promise<VisionFileset>;
  createLandmarker(
    fileset: VisionFileset,
    options: HandLandmarkerOptions,
  ): Promise<HandLandmarkerRunner>;
}

const mediaPipeRuntime: HandLandmarkerFactoryRuntime = {
  resolveFileset: (path) => FilesetResolver.forVisionTasks(path),
  createLandmarker: (fileset, options) => HandLandmarker.createFromOptions(fileset, options),
};

export class MediaPipeHandLandmarkerFactory implements HandLandmarkerFactory {
  public constructor(private readonly runtime: HandLandmarkerFactoryRuntime = mediaPipeRuntime) {}

  public async create(config: HandLandmarkerConfiguration): Promise<HandLandmarkerRunner> {
    const fileset = await this.runtime.resolveFileset(config.wasmRootPath);
    try {
      return await this.createLandmarker(fileset, config, config.delegate);
    } catch (error: unknown) {
      if (config.delegate !== 'GPU' || !config.allowCpuFallback) {
        throw error;
      }
      return this.createLandmarker(fileset, config, 'CPU');
    }
  }

  private createLandmarker(
    fileset: VisionFileset,
    config: HandLandmarkerConfiguration,
    delegate: 'CPU' | 'GPU',
  ): Promise<HandLandmarkerRunner> {
    return this.runtime.createLandmarker(fileset, {
      baseOptions: {
        modelAssetPath: config.modelAssetPath,
        delegate,
      },
      runningMode: 'VIDEO',
      numHands: config.maximumHands,
      minHandDetectionConfidence: config.minimumDetectionConfidence,
      minHandPresenceConfidence: config.minimumPresenceConfidence,
      minTrackingConfidence: config.minimumTrackingConfidence,
    });
  }
}
