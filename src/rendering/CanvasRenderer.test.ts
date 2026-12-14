import { describe, expect, it } from 'vitest';

import {
  CanvasRenderer,
  type CanvasSurface,
  type RenderHost,
  type RenderSimulation,
} from './CanvasRenderer';
import type { HandTrackingSnapshot } from '../vision/HandTrackingTypes';
import { VectorScene } from '../interaction/VectorScene';
import { VectorFieldEngine } from '../vector-field/DirectionalField';
import { FieldVisualization } from './FieldVisualization';

function createFieldVisualization(engine: VectorFieldEngine): FieldVisualization {
  return new FieldVisualization(engine, {
    initialGridSpacing: 90,
    minimumGridSpacing: 60,
    maximumGridSpacing: 140,
    gridSpacingStep: 10,
    initialMagnitudeScale: 0.12,
    minimumMagnitudeScale: 0.05,
    maximumMagnitudeScale: 0.3,
    magnitudeScaleStep: 0.025,
    maximumArrowLength: 24,
    minimumVisibleMagnitude: 1.5,
    color: '#72b5ab',
  });
}

class FakeRenderHost implements RenderHost {
  public readonly width = 800;
  public readonly height = 600;
  public readonly devicePixelRatio = 2;
  public resizeListener: (() => void) | null = null;
  public requestedFrames = 0;
  public cancelledFrameIds: number[] = [];
  public callback: FrameRequestCallback | null = null;

  public addResizeListener(listener: () => void): void {
    this.resizeListener = listener;
  }

  public removeResizeListener(listener: () => void): void {
    if (this.resizeListener === listener) {
      this.resizeListener = null;
    }
  }

  public requestFrame(callback: FrameRequestCallback): number {
    this.requestedFrames += 1;
    this.callback = callback;
    return 41;
  }

  public cancelFrame(id: number): void {
    this.cancelledFrameIds.push(id);
  }

  public runFrame(timestamp: number): void {
    const callback = this.callback;
    if (callback === null) {
      throw new Error('No render frame is scheduled.');
    }
    this.callback = null;
    callback(timestamp);
  }
}

function createSurface(): CanvasSurface {
  return {
    width: 0,
    height: 0,
    style: { width: '', height: '' },
    getContext: () => null,
  };
}

function createSimulation(): RenderSimulation & { viewport: [number, number] | null } {
  return {
    particleSystem: { particles: [] },
    shouldRenderVector: true,
    shouldRenderFps: false,
    viewport: null,
    setViewport(width, height) {
      this.viewport = [width, height];
    },
    advanceFrame: () => 0,
  };
}

function createTracking(): { readonly snapshot: HandTrackingSnapshot } {
  return {
    snapshot: {
      timestampMilliseconds: 0,
      status: 'unavailable',
      hands: [],
      videoSize: null,
      metrics: {
        updatesPerSecond: 0,
        averageInferenceMilliseconds: 0,
        inferenceCount: 0,
      },
      debugVisible: false,
      message: 'Unavailable.',
    },
  };
}

describe('CanvasRenderer lifecycle', () => {
  it('sizes in CSS pixels, schedules one frame, and cancels it on stop', () => {
    const surface = createSurface();
    const simulation = createSimulation();
    const host = new FakeRenderHost();
    const engine = new VectorFieldEngine([]);
    const vectorScene = new VectorScene(engine, {
      minimumVectorLength: 10,
      maximumVectorLength: 200,
      strengthPerPixel: 1,
      maximumFieldStrength: 200,
      influenceRadius: 100,
      maximumVectorCount: 4,
    });
    const renderer = new CanvasRenderer(
      surface,
      simulation,
      vectorScene,
      createTracking(),
      createFieldVisualization(engine),
      {
        maximumDevicePixelRatio: 2,
        particles: { diameter: 1.5, trailWidth: 0.75 },
        vector: { arrowLength: 100, arrowheadLength: 10, color: '#72b5ab' },
        tracking: {
          color: '#72b5ab',
          indexMarkerRadius: 4,
          thumbMarkerRadius: 2,
          debugLandmarkRadius: 1.5,
        },
      },
      host,
    );

    renderer.start();
    renderer.start();

    expect(surface.width).toBe(1_600);
    expect(surface.height).toBe(1_200);
    expect(surface.style.width).toBe('800px');
    expect(surface.style.height).toBe('600px');
    expect(simulation.viewport).toEqual([800, 600]);
    expect(host.requestedFrames).toBe(1);
    expect(host.resizeListener).not.toBeNull();

    renderer.stop();

    expect(host.cancelledFrameIds).toEqual([41]);
    expect(host.resizeListener).toBeNull();
  });

  it('publishes bounded-frequency render FPS diagnostics and resets them on stop', () => {
    const host = new FakeRenderHost();
    const engine = new VectorFieldEngine([]);
    const vectorScene = new VectorScene(engine, {
      minimumVectorLength: 10,
      maximumVectorLength: 200,
      strengthPerPixel: 1,
      maximumFieldStrength: 200,
      influenceRadius: 100,
      maximumVectorCount: 4,
    });
    const renderer = new CanvasRenderer(
      createSurface(),
      createSimulation(),
      vectorScene,
      createTracking(),
      createFieldVisualization(engine),
      {
        maximumDevicePixelRatio: 2,
        particles: { diameter: 1.5, trailWidth: 0.75 },
        vector: { arrowLength: 100, arrowheadLength: 10, color: '#72b5ab' },
        tracking: {
          color: '#72b5ab',
          indexMarkerRadius: 4,
          thumbMarkerRadius: 2,
          debugLandmarkRadius: 1.5,
        },
      },
      host,
    );
    const samples: number[] = [];
    renderer.subscribeMetrics((value) => samples.push(value));
    renderer.start();
    host.runFrame(0);
    host.runFrame(16);
    host.runFrame(260);
    renderer.stop();

    expect(samples.some((value) => value > 0)).toBe(true);
    expect(samples.at(-1)).toBe(0);
  });
});
