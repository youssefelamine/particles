import { normalizeCameraError } from './camera/CameraController';
import type { SimulationViewState } from './particles/SimulationController';
import type { AppState } from './state/AppStore';
import { AppStore } from './state/AppStore';
import type { DevelopmentControlAction } from './ui/SimulationControls';
import type { HandTrackingSnapshot, HandTrackingViewState } from './vision/HandTrackingTypes';
import type { VectorInteractionViewState } from './interaction/VectorInteractionController';
import type { FieldObjectType } from './interaction/VectorScene';
import type { FieldVisualizationViewState } from './rendering/FieldVisualization';

export interface CameraLifecycle {
  start(): Promise<void>;
  stop(): void;
  destroy(): void;
}

export interface RendererLifecycle {
  start(): void;
  stop(): void;
  subscribeMetrics?(listener: (framesPerSecond: number) => void): () => void;
}

export interface SimulationLifecycle {
  readonly viewState: SimulationViewState;
  togglePaused(): void;
  resetParticles(): void;
  rotatePrimaryFieldByControlStep(direction: -1 | 1): void;
  adjustPrimaryMagnitude(direction: -1 | 1): void;
  toggleVectorVisibility(): void;
  toggleFpsVisibility(): void;
  destroy(): void;
}

export interface TrackingLifecycle {
  readonly viewState: HandTrackingViewState;
  initialize(): Promise<void>;
  start(): Promise<void>;
  stop(): void;
  toggleDebugVisualization(): void;
  subscribe(listener: (snapshot: HandTrackingSnapshot) => void): () => void;
  destroy(): void;
}

export interface AppView {
  render(state: AppState): void;
  destroy(): void;
}

export interface InteractionLifecycle {
  readonly viewState: VectorInteractionViewState;
  subscribe(listener: (state: VectorInteractionViewState) => void): () => void;
  rotateSelected(deltaDegrees: number): void;
  adjustSelectedMagnitude(deltaStrength: number): void;
  loadDemo(originX: number, originY: number, angle: number, magnitude: number): void;
  clearVectors(): void;
  deleteSelected(): void;
  toggleSelectedVortexRotation(): void;
  setActiveTool(tool: FieldObjectType): boolean;
  cancel(): void;
}

export interface TrackingSnapshotConsumer {
  process(snapshot: HandTrackingSnapshot): void;
  reset(): void;
}

export interface FieldVisualizationLifecycle {
  readonly viewState: FieldVisualizationViewState;
  subscribe(listener: (state: FieldVisualizationViewState) => void): () => void;
  toggle(): void;
  adjustDensity(direction: -1 | 1): void;
  adjustMagnitudeScale(direction: -1 | 1): void;
}

export interface DisposableInteractionInput {
  destroy(): void;
}

export interface ApplicationInteractions {
  readonly controller: InteractionLifecycle;
  readonly trackingInput: TrackingSnapshotConsumer;
  readonly pointerInput: DisposableInteractionInput;
  readonly directionStepDegrees: number;
  readonly magnitudeStep: number;
  readonly demo: {
    readonly originXRatio: number;
    readonly originYRatio: number;
    readonly angleDegrees: number;
    readonly magnitude: number;
  };
}

export interface PageLifecycle {
  addPageHideListener(listener: () => void): void;
  removePageHideListener(listener: () => void): void;
}

const browserPageLifecycle: PageLifecycle = {
  addPageHideListener(listener) {
    window.addEventListener('pagehide', listener, { once: true });
  },
  removePageHideListener(listener) {
    window.removeEventListener('pagehide', listener);
  },
};

export class Application {
  private readonly unsubscribeFromStore: () => void;
  private readonly unsubscribeFromTracking: () => void;
  private readonly unsubscribeFromInteraction: () => void;
  private readonly unsubscribeFromRendererMetrics: () => void;
  private readonly unsubscribeFromFieldVisualization: () => void;
  private started = false;
  private destroyed = false;

  public constructor(
    private readonly camera: CameraLifecycle,
    private readonly renderer: RendererLifecycle,
    private readonly simulation: SimulationLifecycle,
    private readonly tracking: TrackingLifecycle,
    private readonly store: AppStore,
    private readonly views: readonly AppView[],
    private readonly pageLifecycle: PageLifecycle = browserPageLifecycle,
    private readonly interactions?: ApplicationInteractions,
    private readonly fieldVisualization?: FieldVisualizationLifecycle,
  ) {
    this.unsubscribeFromStore = this.store.subscribe((state) => {
      for (const view of this.views) {
        view.render(state);
      }
    });
    this.unsubscribeFromTracking = this.tracking.subscribe((snapshot) => {
      this.interactions?.trackingInput.process(snapshot);
      this.store.setTracking(this.tracking.viewState);
    });
    this.unsubscribeFromInteraction =
      this.interactions?.controller.subscribe((state) => this.store.setInteraction(state)) ??
      (() => undefined);
    this.unsubscribeFromRendererMetrics =
      this.renderer.subscribeMetrics?.((framesPerSecond) =>
        this.store.setRenderingFramesPerSecond(framesPerSecond),
      ) ?? (() => undefined);
    this.unsubscribeFromFieldVisualization =
      this.fieldVisualization?.subscribe((state) => this.store.setFieldVisualization(state)) ??
      (() => undefined);
  }

  public start(): void {
    if (this.started || this.destroyed) {
      return;
    }
    this.started = true;
    this.renderer.start();
    this.pageLifecycle.addPageHideListener(this.destroy);
    void this.tracking.initialize().catch(() => undefined);
  }

  public async requestCamera(): Promise<void> {
    if (this.destroyed || this.store.getSnapshot().camera.phase === 'requesting') {
      return;
    }

    const restarting = this.store.getSnapshot().camera.phase === 'active';
    this.store.setCamera(
      'requesting',
      restarting ? 'Restarting camera…' : 'Waiting for camera permission…',
    );
    this.tracking.stop();
    this.interactions?.trackingInput.reset();
    if (restarting) {
      this.camera.stop();
    }

    try {
      await this.camera.start();
    } catch (error: unknown) {
      if (!this.destroyed) {
        const cameraError = normalizeCameraError(error);
        this.store.setCamera('error', cameraError.message);
      }
      return;
    }

    if (!this.destroyed) {
      this.store.setCamera('active', 'Camera active. No video leaves this browser.');
      await this.tracking.start().catch(() => undefined);
    }
  }

  public runControlAction(action: DevelopmentControlAction): void {
    if (this.destroyed) {
      return;
    }

    switch (action) {
      case 'toggle-pause':
        this.simulation.togglePaused();
        break;
      case 'reset':
        this.simulation.resetParticles();
        break;
      case 'rotate-counter-clockwise':
        if (this.interactions !== undefined) {
          this.interactions.controller.rotateSelected(this.interactions.directionStepDegrees);
        } else {
          this.simulation.rotatePrimaryFieldByControlStep(1);
        }
        break;
      case 'rotate-clockwise':
        if (this.interactions !== undefined) {
          this.interactions.controller.rotateSelected(-this.interactions.directionStepDegrees);
        } else {
          this.simulation.rotatePrimaryFieldByControlStep(-1);
        }
        break;
      case 'decrease-magnitude':
        if (this.interactions !== undefined) {
          this.interactions.controller.adjustSelectedMagnitude(-this.interactions.magnitudeStep);
        } else {
          this.simulation.adjustPrimaryMagnitude(-1);
        }
        break;
      case 'increase-magnitude':
        if (this.interactions !== undefined) {
          this.interactions.controller.adjustSelectedMagnitude(this.interactions.magnitudeStep);
        } else {
          this.simulation.adjustPrimaryMagnitude(1);
        }
        break;
      case 'toggle-vector':
        this.simulation.toggleVectorVisibility();
        break;
      case 'toggle-fps':
        this.simulation.toggleFpsVisibility();
        break;
      case 'toggle-hand-debug':
        this.tracking.toggleDebugVisualization();
        break;
      case 'load-demo-vector':
        if (this.interactions !== undefined) {
          const demo = this.interactions.demo;
          this.interactions.controller.loadDemo(
            demo.originXRatio,
            demo.originYRatio,
            demo.angleDegrees,
            demo.magnitude,
          );
        }
        break;
      case 'clear-vectors':
        this.interactions?.controller.clearVectors();
        break;
      case 'delete-selected':
        this.interactions?.controller.deleteSelected();
        break;
      case 'toggle-vortex-rotation':
        this.interactions?.controller.toggleSelectedVortexRotation();
        break;
      case 'select-tool-directional':
        this.interactions?.controller.setActiveTool('directional');
        break;
      case 'select-tool-vortex':
        this.interactions?.controller.setActiveTool('vortex');
        break;
      case 'select-tool-attractor':
        this.interactions?.controller.setActiveTool('attractor');
        break;
      case 'select-tool-repulsor':
        this.interactions?.controller.setActiveTool('repulsor');
        break;
      case 'toggle-field-visualization':
        this.fieldVisualization?.toggle();
        break;
      case 'increase-field-density':
        this.fieldVisualization?.adjustDensity(1);
        break;
      case 'decrease-field-density':
        this.fieldVisualization?.adjustDensity(-1);
        break;
      case 'increase-field-scale':
        this.fieldVisualization?.adjustMagnitudeScale(1);
        break;
      case 'decrease-field-scale':
        this.fieldVisualization?.adjustMagnitudeScale(-1);
        break;
    }

    this.store.setSimulation(this.simulation.viewState);
  }

  public readonly destroy = (): void => {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    this.pageLifecycle.removePageHideListener(this.destroy);
    this.unsubscribeFromTracking();
    this.unsubscribeFromInteraction();
    this.unsubscribeFromRendererMetrics();
    this.unsubscribeFromFieldVisualization();
    this.unsubscribeFromStore();
    for (const view of this.views) {
      view.destroy();
    }
    this.renderer.stop();
    this.interactions?.trackingInput.reset();
    this.interactions?.pointerInput.destroy();
    this.interactions?.controller.cancel();
    this.tracking.destroy();
    this.simulation.destroy();
    this.camera.destroy();
  };
}
