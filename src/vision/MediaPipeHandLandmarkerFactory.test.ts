import { describe, expect, it } from 'vitest';

import {
  MediaPipeHandLandmarkerFactory,
  type HandLandmarkerConfiguration,
  type HandLandmarkerFactoryRuntime,
  type HandLandmarkerRunner,
} from './MediaPipeHandLandmarkerFactory';

const CONFIG: HandLandmarkerConfiguration = {
  wasmRootPath: '/wasm',
  modelAssetPath: '/model.task',
  maximumHands: 1,
  minimumDetectionConfidence: 0.55,
  minimumPresenceConfidence: 0.55,
  minimumTrackingConfidence: 0.55,
  delegate: 'GPU',
  allowCpuFallback: true,
};

describe('MediaPipeHandLandmarkerFactory', () => {
  it('attempts GPU once and falls back to CPU only during initialization', async () => {
    const delegates: string[] = [];
    const runner = createRunner();
    const runtime: HandLandmarkerFactoryRuntime = {
      resolveFileset: async () => ({}) as never,
      createLandmarker: async (_fileset, options) => {
        const delegate = options.baseOptions?.delegate ?? 'CPU';
        delegates.push(delegate);
        if (delegate === 'GPU') {
          throw new Error('GPU unavailable');
        }
        return runner;
      },
    };

    await expect(new MediaPipeHandLandmarkerFactory(runtime).create(CONFIG)).resolves.toBe(runner);
    expect(delegates).toEqual(['GPU', 'CPU']);
  });

  it('does not retry when CPU fallback is disabled', async () => {
    let attempts = 0;
    const runtime: HandLandmarkerFactoryRuntime = {
      resolveFileset: async () => ({}) as never,
      createLandmarker: async () => {
        attempts += 1;
        throw new Error('initialization failed');
      },
    };

    await expect(
      new MediaPipeHandLandmarkerFactory(runtime).create({ ...CONFIG, allowCpuFallback: false }),
    ).rejects.toThrow('initialization failed');
    expect(attempts).toBe(1);
  });
});

function createRunner(): HandLandmarkerRunner {
  return {
    detectForVideo: () => ({ landmarks: [], worldLandmarks: [], handedness: [], handednesses: [] }),
    close: () => undefined,
  };
}
