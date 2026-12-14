import type { SimulationViewState } from '../particles/SimulationController';
import type { HandTrackingViewState } from '../vision/HandTrackingTypes';
import type { VectorInteractionViewState } from '../interaction/VectorInteractionController';
import type { FieldVisualizationViewState } from '../rendering/FieldVisualization';

export type CameraPhase = 'idle' | 'requesting' | 'active' | 'error';

export interface AppState {
  readonly camera: {
    readonly phase: CameraPhase;
    readonly message: string;
  };
  readonly simulation: SimulationViewState;
  readonly tracking: HandTrackingViewState;
  readonly interaction: VectorInteractionViewState;
  readonly fieldVisualization: FieldVisualizationViewState;
  readonly runtime: {
    readonly renderingFramesPerSecond: number;
  };
}

type StateListener = (state: AppState) => void;

export class AppStore {
  private state: AppState;
  private readonly listeners = new Set<StateListener>();

  public constructor(
    initialSimulationState: SimulationViewState,
    initialTrackingState: HandTrackingViewState,
    initialInteractionState: VectorInteractionViewState = {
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
    },
    initialFieldVisualizationState: FieldVisualizationViewState = {
      enabled: false,
      gridSpacing: 90,
      magnitudeScale: 0.12,
    },
  ) {
    this.state = {
      camera: {
        phase: 'idle',
        message: 'Camera access is off. Video remains on this device.',
      },
      simulation: initialSimulationState,
      tracking: initialTrackingState,
      interaction: initialInteractionState,
      fieldVisualization: initialFieldVisualizationState,
      runtime: { renderingFramesPerSecond: 0 },
    };
  }

  public getSnapshot(): AppState {
    return this.state;
  }

  public setCamera(phase: CameraPhase, message: string): void {
    this.state = { ...this.state, camera: { phase, message } };
    this.notify();
  }

  public setSimulation(simulation: SimulationViewState): void {
    this.state = { ...this.state, simulation };
    this.notify();
  }

  public setTracking(tracking: HandTrackingViewState): void {
    this.state = { ...this.state, tracking };
    this.notify();
  }

  public setInteraction(interaction: VectorInteractionViewState): void {
    this.state = { ...this.state, interaction };
    this.notify();
  }

  public setFieldVisualization(fieldVisualization: FieldVisualizationViewState): void {
    this.state = { ...this.state, fieldVisualization };
    this.notify();
  }

  public setRenderingFramesPerSecond(renderingFramesPerSecond: number): void {
    if (!Number.isFinite(renderingFramesPerSecond) || renderingFramesPerSecond < 0) {
      return;
    }
    this.state = { ...this.state, runtime: { renderingFramesPerSecond } };
    this.notify();
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }
}
