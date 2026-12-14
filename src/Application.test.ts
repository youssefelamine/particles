import { describe, expect, it } from 'vitest';

import {
  Application,
  type ApplicationInteractions,
  type AppView,
  type CameraLifecycle,
  type PageLifecycle,
  type RendererLifecycle,
  type SimulationLifecycle,
  type TrackingLifecycle,
} from './Application';
import type { SimulationViewState } from './particles/SimulationController';
import { AppStore, type AppState } from './state/AppStore';
import type { HandTrackingSnapshot, HandTrackingViewState } from './vision/HandTrackingTypes';
import type { VectorInteractionViewState } from './interaction/VectorInteractionController';

class FakeCamera implements CameraLifecycle {
  public startCalls = 0;
  public stopCalls = 0;
  public destroyCalls = 0;

  public async start(): Promise<void> {
    this.startCalls += 1;
  }

  public stop(): void {
    this.stopCalls += 1;
  }

  public destroy(): void {
    this.destroyCalls += 1;
  }
}

class FakeRenderer implements RendererLifecycle {
  public startCalls = 0;
  public stopCalls = 0;

  public start(): void {
    this.startCalls += 1;
  }

  public stop(): void {
    this.stopCalls += 1;
  }
}

class FakeSimulation implements SimulationLifecycle {
  private state: SimulationViewState = {
    paused: false,
    vectorVisible: true,
    fpsVisible: false,
    vectorMagnitude: 100,
    vectorAngleDegrees: 0,
  };

  public resetCalls = 0;
  public destroyCalls = 0;

  public get viewState(): SimulationViewState {
    return { ...this.state };
  }

  public togglePaused(): void {
    this.state = { ...this.state, paused: !this.state.paused };
  }

  public resetParticles(): void {
    this.resetCalls += 1;
  }

  public rotatePrimaryFieldByControlStep(direction: -1 | 1): void {
    this.state = {
      ...this.state,
      vectorAngleDegrees: (this.state.vectorAngleDegrees ?? 0) + direction * 15,
    };
  }

  public adjustPrimaryMagnitude(direction: -1 | 1): void {
    this.state = {
      ...this.state,
      vectorMagnitude: this.state.vectorMagnitude + direction * 20,
    };
  }

  public toggleVectorVisibility(): void {
    this.state = { ...this.state, vectorVisible: !this.state.vectorVisible };
  }

  public toggleFpsVisibility(): void {
    this.state = { ...this.state, fpsVisible: !this.state.fpsVisible };
  }

  public destroy(): void {
    this.destroyCalls += 1;
  }
}

class FakeTracking implements TrackingLifecycle {
  private state: HandTrackingViewState = {
    status: 'unavailable',
    message: 'Unavailable.',
    debugVisible: false,
    updatesPerSecond: 0,
    averageInferenceMilliseconds: 0,
  };
  private readonly listeners = new Set<(snapshot: HandTrackingSnapshot) => void>();
  public initializeCalls = 0;
  public startCalls = 0;
  public stopCalls = 0;
  public destroyCalls = 0;

  public get viewState(): HandTrackingViewState {
    return { ...this.state };
  }

  public async initialize(): Promise<void> {
    this.initializeCalls += 1;
  }

  public async start(): Promise<void> {
    this.startCalls += 1;
  }

  public stop(): void {
    this.stopCalls += 1;
  }

  public toggleDebugVisualization(): void {
    this.state = { ...this.state, debugVisible: !this.state.debugVisible };
    this.emit();
  }

  public subscribe(listener: (snapshot: HandTrackingSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  public destroy(): void {
    this.destroyCalls += 1;
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot());
    }
  }

  private snapshot(): HandTrackingSnapshot {
    return {
      timestampMilliseconds: 0,
      status: this.state.status,
      hands: [],
      videoSize: null,
      metrics: {
        updatesPerSecond: 0,
        averageInferenceMilliseconds: 0,
        inferenceCount: 0,
      },
      debugVisible: this.state.debugVisible,
      message: this.state.message,
    };
  }
}

class FakeView implements AppView {
  public renderedStates: AppState[] = [];
  public destroyCalls = 0;

  public render(state: AppState): void {
    this.renderedStates.push(state);
  }

  public destroy(): void {
    this.destroyCalls += 1;
  }
}

class FakePageLifecycle implements PageLifecycle {
  public listener: (() => void) | null = null;
  public removeCalls = 0;
  public addCalls = 0;

  public addPageHideListener(listener: () => void): void {
    this.addCalls += 1;
    this.listener = listener;
  }

  public removePageHideListener(listener: () => void): void {
    if (this.listener === listener) {
      this.removeCalls += 1;
      this.listener = null;
    }
  }
}

function createInteractions(): ApplicationInteractions & {
  rotateCalls: number[];
  magnitudeCalls: number[];
  processedSnapshots: HandTrackingSnapshot[];
  resetCalls: number;
  pointerDestroyCalls: number;
  cancelCalls: number;
} {
  const interactionState: VectorInteractionViewState = {
    vectorCount: 0,
    fieldCount: 0,
    selectedVectorId: null,
    selectedType: null,
    selectedMagnitude: null,
    selectedAngleDegrees: null,
    selectedRadius: null,
    selectedRotation: null,
    state: 'IDLE',
    activeSource: null,
    gestureState: 'open',
    pinchDistanceRatio: null,
    activeTool: 'directional',
  };
  const result = {
    rotateCalls: [] as number[],
    magnitudeCalls: [] as number[],
    processedSnapshots: [] as HandTrackingSnapshot[],
    resetCalls: 0,
    pointerDestroyCalls: 0,
    cancelCalls: 0,
    directionStepDegrees: 15,
    magnitudeStep: 20,
    demo: { originXRatio: 0.5, originYRatio: 0.5, angleDegrees: 25, magnitude: 100 },
    controller: {
      viewState: interactionState,
      subscribe(listener: (state: VectorInteractionViewState) => void) {
        listener(interactionState);
        return () => undefined;
      },
      rotateSelected(delta: number) {
        result.rotateCalls.push(delta);
      },
      adjustSelectedMagnitude(delta: number) {
        result.magnitudeCalls.push(delta);
      },
      loadDemo() {},
      clearVectors() {},
      deleteSelected() {},
      toggleSelectedVortexRotation() {},
      setActiveTool() {
        return true;
      },
      cancel() {
        result.cancelCalls += 1;
      },
    },
    trackingInput: {
      process(snapshot: HandTrackingSnapshot) {
        result.processedSnapshots.push(snapshot);
      },
      reset() {
        result.resetCalls += 1;
      },
    },
    pointerInput: {
      destroy() {
        result.pointerDestroyCalls += 1;
      },
    },
  };
  return result;
}

function createApplication(interactions?: ApplicationInteractions) {
  const camera = new FakeCamera();
  const renderer = new FakeRenderer();
  const simulation = new FakeSimulation();
  const tracking = new FakeTracking();
  const view = new FakeView();
  const page = new FakePageLifecycle();
  const store = new AppStore(simulation.viewState, tracking.viewState);
  const application = new Application(
    camera,
    renderer,
    simulation,
    tracking,
    store,
    [view],
    page,
    interactions,
  );
  return { application, camera, renderer, simulation, tracking, store, view, page };
}

describe('Application simulation integration', () => {
  it('propagates pause, reset, direction, and magnitude actions into typed state', () => {
    const { application, simulation, store } = createApplication();

    application.runControlAction('toggle-pause');
    expect(store.getSnapshot().simulation.paused).toBe(true);

    application.runControlAction('reset');
    expect(simulation.resetCalls).toBe(1);

    application.runControlAction('rotate-counter-clockwise');
    expect(store.getSnapshot().simulation.vectorAngleDegrees).toBe(15);

    application.runControlAction('increase-magnitude');
    expect(store.getSnapshot().simulation.vectorMagnitude).toBe(120);

    application.runControlAction('toggle-hand-debug');
    expect(store.getSnapshot().tracking.debugVisible).toBe(true);
  });

  it('preserves camera startup state transitions', async () => {
    const { application, camera, tracking, store } = createApplication();

    await application.requestCamera();

    expect(camera.startCalls).toBe(1);
    expect(tracking.startCalls).toBe(1);
    expect(tracking.stopCalls).toBe(1);
    expect(store.getSnapshot().camera.phase).toBe('active');
  });

  it('cleans up renderer, simulation, camera, views, and page lifecycle exactly once', () => {
    const { application, camera, renderer, simulation, tracking, view, page } = createApplication();
    application.start();
    const pageHideListener = page.listener;
    if (pageHideListener === null) {
      throw new Error('Expected a registered pagehide listener.');
    }

    pageHideListener();
    application.destroy();

    expect(renderer.startCalls).toBe(1);
    expect(renderer.stopCalls).toBe(1);
    expect(simulation.destroyCalls).toBe(1);
    expect(tracking.destroyCalls).toBe(1);
    expect(camera.destroyCalls).toBe(1);
    expect(view.destroyCalls).toBe(1);
    expect(page.removeCalls).toBe(1);
  });

  it('does not duplicate startup listeners or rendering loops', () => {
    const { application, renderer, tracking, page } = createApplication();
    application.start();
    application.start();

    expect(renderer.startCalls).toBe(1);
    expect(tracking.initializeCalls).toBe(1);
    expect(page.addCalls).toBe(1);
  });

  it('routes tracking and selected-vector actions through the interaction boundary', () => {
    const interactions = createInteractions();
    const { application } = createApplication(interactions);

    application.runControlAction('rotate-counter-clockwise');
    application.runControlAction('decrease-magnitude');
    expect(interactions.rotateCalls).toEqual([15]);
    expect(interactions.magnitudeCalls).toEqual([-20]);
    expect(interactions.processedSnapshots).toHaveLength(1);

    application.destroy();
    expect(interactions.resetCalls).toBe(1);
    expect(interactions.pointerDestroyCalls).toBe(1);
    expect(interactions.cancelCalls).toBeGreaterThanOrEqual(1);
  });

  it('resets gesture input before every camera start or restart', async () => {
    const interactions = createInteractions();
    const { application, camera, tracking } = createApplication(interactions);

    await application.requestCamera();
    await application.requestCamera();

    expect(interactions.resetCalls).toBe(2);
    expect(camera.startCalls).toBe(2);
    expect(camera.stopCalls).toBe(1);
    expect(tracking.stopCalls).toBe(2);
    expect(tracking.startCalls).toBe(2);
  });
});
