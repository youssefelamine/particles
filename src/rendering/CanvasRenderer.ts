import type { Particle } from '../particles/ParticleSystem';
import type { InteractiveFieldObject, VectorPreview } from '../interaction/VectorScene';
import { calculateCanvasDimensions } from './displayMetrics';
import { renderParticles, type ParticleRenderStyle } from './ParticleRenderer';
import {
  renderFieldObject,
  renderVectorPreview,
  type VectorFieldRenderStyle,
} from './VectorFieldRenderer';
import { renderHandTracking, type HandTrackingRenderStyle } from './HandTrackingRenderer';
import type { HandTrackingSnapshot } from '../vision/HandTrackingTypes';
import { renderFieldVisualization, type FieldVisualization } from './FieldVisualization';

export interface RenderHost {
  readonly width: number;
  readonly height: number;
  readonly devicePixelRatio: number;
  addResizeListener(listener: () => void): void;
  removeResizeListener(listener: () => void): void;
  requestFrame(callback: FrameRequestCallback): number;
  cancelFrame(id: number): void;
}

export interface CanvasRenderConfiguration {
  readonly maximumDevicePixelRatio: number;
  readonly particles: ParticleRenderStyle;
  readonly vector: VectorFieldRenderStyle;
  readonly tracking: HandTrackingRenderStyle;
}

export interface CanvasSurface {
  width: number;
  height: number;
  readonly style: Pick<CSSStyleDeclaration, 'width' | 'height'>;
  getContext(contextId: '2d'): CanvasRenderingContext2D | null;
}

export interface RenderSimulation {
  readonly particleSystem: { readonly particles: readonly Particle[] };
  readonly shouldRenderVector: boolean;
  readonly shouldRenderFps: boolean;
  setViewport(width: number, height: number): void;
  advanceFrame(timestampMilliseconds: number): number;
}

export interface RenderTracking {
  readonly snapshot: HandTrackingSnapshot;
}

export interface RenderVectorScene {
  readonly objects: readonly InteractiveFieldObject[];
  readonly preview: VectorPreview | null;
  readonly selectedVectorId: string | null;
  readonly revision: number;
  setViewport(width: number, height: number): void;
}

const browserRenderHost: RenderHost = {
  get width() {
    return window.innerWidth;
  },
  get height() {
    return window.innerHeight;
  },
  get devicePixelRatio() {
    return window.devicePixelRatio;
  },
  addResizeListener(listener) {
    window.addEventListener('resize', listener);
  },
  removeResizeListener(listener) {
    window.removeEventListener('resize', listener);
  },
  requestFrame(callback) {
    return window.requestAnimationFrame(callback);
  },
  cancelFrame(id) {
    window.cancelAnimationFrame(id);
  },
};

export class CanvasRenderer {
  private animationFrameId: number | null = null;
  private running = false;
  private previousRenderTimestamp: number | null = null;
  private smoothedFramesPerSecond = 0;
  private lastMetricsPublicationTimestamp = Number.NEGATIVE_INFINITY;
  private readonly metricsListeners = new Set<(framesPerSecond: number) => void>();

  public constructor(
    private readonly canvas: CanvasSurface,
    private readonly simulation: RenderSimulation,
    private readonly vectorScene: RenderVectorScene,
    private readonly tracking: RenderTracking,
    private readonly fieldVisualization: FieldVisualization,
    private readonly config: CanvasRenderConfiguration,
    private readonly host: RenderHost = browserRenderHost,
  ) {}

  public start(): void {
    if (this.running) {
      return;
    }

    this.running = true;
    this.resize();
    this.host.addResizeListener(this.resize);
    this.animationFrameId = this.host.requestFrame(this.renderFrame);
  }

  public subscribeMetrics(listener: (framesPerSecond: number) => void): () => void {
    this.metricsListeners.add(listener);
    listener(this.smoothedFramesPerSecond);
    return () => this.metricsListeners.delete(listener);
  }

  public stop(): void {
    this.running = false;
    this.host.removeResizeListener(this.resize);

    if (this.animationFrameId !== null) {
      this.host.cancelFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    this.previousRenderTimestamp = null;
    this.smoothedFramesPerSecond = 0;
    this.publishMetrics();
  }

  private readonly resize = (): void => {
    const dimensions = calculateCanvasDimensions(
      this.host.width,
      this.host.height,
      this.host.devicePixelRatio,
      this.config.maximumDevicePixelRatio,
    );

    this.canvas.style.width = `${dimensions.cssWidth}px`;
    this.canvas.style.height = `${dimensions.cssHeight}px`;

    if (
      this.canvas.width !== dimensions.pixelWidth ||
      this.canvas.height !== dimensions.pixelHeight
    ) {
      this.canvas.width = dimensions.pixelWidth;
      this.canvas.height = dimensions.pixelHeight;
    }

    const context = this.canvas.getContext('2d');
    context?.setTransform(dimensions.devicePixelRatio, 0, 0, dimensions.devicePixelRatio, 0, 0);
    this.simulation.setViewport(dimensions.cssWidth, dimensions.cssHeight);
    this.vectorScene.setViewport(dimensions.cssWidth, dimensions.cssHeight);
  };

  private readonly renderFrame = (timestamp: number): void => {
    if (!this.running) {
      return;
    }

    this.simulation.advanceFrame(timestamp);
    this.updateFramesPerSecond(timestamp);
    if (timestamp - this.lastMetricsPublicationTimestamp >= 250) {
      this.lastMetricsPublicationTimestamp = timestamp;
      this.publishMetrics();
    }

    const context = this.canvas.getContext('2d');
    if (context !== null) {
      context.clearRect(0, 0, this.host.width, this.host.height);
      if (this.fieldVisualization.viewState.enabled) {
        renderFieldVisualization(
          context,
          this.fieldVisualization.getSamples(
            this.host.width,
            this.host.height,
            this.vectorScene.revision,
          ),
          this.fieldVisualization.viewState,
          this.fieldVisualization.config,
        );
      }

      renderParticles(context, this.simulation.particleSystem.particles, this.config.particles);

      if (this.simulation.shouldRenderVector) {
        for (const object of this.vectorScene.objects) {
          renderFieldObject(context, object, this.config.vector, {
            selected: object.id === this.vectorScene.selectedVectorId,
          });
        }
        if (this.vectorScene.preview !== null) {
          renderVectorPreview(context, this.vectorScene.preview, this.config.vector);
        }
      }

      if (this.simulation.shouldRenderFps) {
        renderFramesPerSecond(context, this.smoothedFramesPerSecond, this.host.width);
      }

      renderHandTracking(
        context,
        this.tracking.snapshot,
        { width: this.host.width, height: this.host.height },
        this.config.tracking,
      );
    }

    this.animationFrameId = this.host.requestFrame(this.renderFrame);
  };

  private updateFramesPerSecond(timestamp: number): void {
    if (this.previousRenderTimestamp !== null) {
      const elapsed = timestamp - this.previousRenderTimestamp;
      if (elapsed > 0 && elapsed < 1_000) {
        const instantaneous = 1_000 / elapsed;
        this.smoothedFramesPerSecond =
          this.smoothedFramesPerSecond === 0
            ? instantaneous
            : this.smoothedFramesPerSecond * 0.9 + instantaneous * 0.1;
      }
    }
    this.previousRenderTimestamp = timestamp;
  }

  private publishMetrics(): void {
    for (const listener of this.metricsListeners) {
      listener(this.smoothedFramesPerSecond);
    }
  }
}

function renderFramesPerSecond(
  context: CanvasRenderingContext2D,
  framesPerSecond: number,
  viewportWidth: number,
): void {
  const label = `${Math.round(framesPerSecond)} FPS`;
  context.save();
  context.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.textAlign = 'right';
  context.textBaseline = 'top';
  context.lineWidth = 3;
  context.strokeStyle = 'rgb(20 24 22 / 72%)';
  context.fillStyle = '#ffffff';
  context.strokeText(label, viewportWidth - 16, 16);
  context.fillText(label, viewportWidth - 16, 16);
  context.restore();
}
