import type { PinchGestureState } from '../gestures/GestureTypes';
import type { Vector2 } from '../vector-field/DirectionalField';
import { hitTestObjects, type HitTestConfiguration } from './hitTesting';
import {
  VectorScene,
  type FieldObjectType,
  type InteractiveFieldObject,
  type InteractiveVector,
  type VectorPreview,
  type VectorSceneViewState,
} from './VectorScene';

export type InteractionState =
  'IDLE' | 'CREATE_PENDING' | 'CREATING_VECTOR' | 'DRAGGING_VECTOR' | 'EDITING_VECTOR_ENDPOINT';

export type InteractionInputSource = 'hand' | 'pointer';

export interface VectorInteractionConfiguration extends HitTestConfiguration {
  readonly creationHoldDurationMilliseconds: number;
  readonly handDragSmoothing: number;
}

export interface VectorInteractionViewState extends VectorSceneViewState {
  readonly state: InteractionState;
  readonly activeSource: InteractionInputSource | null;
  readonly gestureState: PinchGestureState;
  readonly pinchDistanceRatio: number | null;
  readonly activeTool: FieldObjectType;
}

type InteractionListener = (state: VectorInteractionViewState) => void;

/** Maps input intent onto vector-scene operations; it knows no MediaPipe details. */
export class VectorInteractionController {
  private currentState: InteractionState = 'IDLE';
  private source: InteractionInputSource | null = null;
  private gestureState: PinchGestureState = 'open';
  private pinchDistanceRatio: number | null = null;
  private tool: FieldObjectType = 'directional';
  private activeVectorId: string | null = null;
  private startedAt = 0;
  private startPoint: Vector2 = { x: 0, y: 0 };
  private filteredPoint: Vector2 = { x: 0, y: 0 };
  private dragOffset: Vector2 = { x: 0, y: 0 };
  private viewportWidth = 1;
  private viewportHeight = 1;
  private hasViewport = false;
  private readonly listeners = new Set<InteractionListener>();

  public constructor(
    public readonly scene: VectorScene,
    private config: VectorInteractionConfiguration,
  ) {}

  public get viewState(): VectorInteractionViewState {
    return {
      ...this.scene.viewState,
      state: this.currentState,
      activeSource: this.source,
      gestureState: this.gestureState,
      pinchDistanceRatio: this.pinchDistanceRatio,
      activeTool: this.tool,
    };
  }

  public get vectors(): readonly InteractiveVector[] {
    return this.scene.vectors;
  }

  public get objects(): readonly InteractiveFieldObject[] {
    return this.scene.objects;
  }

  public get revision(): number {
    return this.scene.revision;
  }

  public get preview(): VectorPreview | null {
    return this.scene.preview;
  }

  public get selectedVectorId(): string | null {
    return this.scene.selectedVectorId;
  }

  public setViewport(width: number, height: number): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return;
    }
    if (this.hasViewport) {
      const scaleX = width / this.viewportWidth;
      const scaleY = height / this.viewportHeight;
      this.startPoint = scalePoint(this.startPoint, scaleX, scaleY);
      this.filteredPoint = scalePoint(this.filteredPoint, scaleX, scaleY);
      this.dragOffset = scalePoint(this.dragOffset, scaleX, scaleY);
    }
    this.scene.setViewport(width, height);
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.hasViewport = true;
  }

  public subscribe(listener: InteractionListener): () => void {
    this.listeners.add(listener);
    listener(this.viewState);
    return () => this.listeners.delete(listener);
  }

  public setGestureState(state: PinchGestureState): void {
    this.setGestureObservation(state, null);
  }

  public setGestureObservation(state: PinchGestureState, pinchDistanceRatio: number | null): void {
    if (this.gestureState !== state || this.pinchDistanceRatio !== pinchDistanceRatio) {
      this.gestureState = state;
      this.pinchDistanceRatio = pinchDistanceRatio;
      this.notify();
    }
  }

  public get canCalibrate(): boolean {
    return this.currentState === 'IDLE' && this.source === null;
  }

  public setActiveTool(tool: FieldObjectType): boolean {
    if (!this.canCalibrate || this.gestureState !== 'open') {
      return false;
    }
    if (this.tool !== tool) {
      this.tool = tool;
      this.notify();
    }
    return true;
  }

  public get creationHoldDurationMilliseconds(): number {
    return this.config.creationHoldDurationMilliseconds;
  }

  public updateCreationHoldDuration(milliseconds: number): boolean {
    if (!this.canCalibrate) {
      return false;
    }
    if (!Number.isFinite(milliseconds) || milliseconds < 0) {
      throw new RangeError('Vector creation hold must be finite and non-negative.');
    }
    this.config = { ...this.config, creationHoldDurationMilliseconds: milliseconds };
    return true;
  }

  public begin(
    source: InteractionInputSource,
    point: Vector2,
    timestampMilliseconds: number,
  ): boolean {
    if (this.source !== null && this.source !== source) {
      return false;
    }
    if (!isFinitePoint(point)) {
      return false;
    }

    this.source = source;
    this.startedAt = timestampMilliseconds;
    this.startPoint = { ...point };
    this.filteredPoint = { ...point };
    const hit = hitTestObjects(point, this.scene.objects, this.config);

    if (hit === null) {
      this.scene.select(null);
      this.scene.setPreview(point, point, this.tool);
      this.currentState = source === 'pointer' ? 'CREATING_VECTOR' : 'CREATE_PENDING';
      this.activeVectorId = null;
    } else {
      this.activeVectorId = hit.vectorId;
      this.scene.select(hit.vectorId);
      if (hit.part === 'endpoint' || hit.part === 'handle') {
        this.currentState = 'EDITING_VECTOR_ENDPOINT';
      } else {
        const object = this.scene.getObject(hit.vectorId);
        if (object === undefined) {
          this.finish();
          return false;
        }
        const position = object.type === 'directional' ? object.origin : object.center;
        this.dragOffset = { x: point.x - position.x, y: point.y - position.y };
        this.currentState = 'DRAGGING_VECTOR';
      }
    }
    this.notify();
    return true;
  }

  public move(source: InteractionInputSource, point: Vector2, timestampMilliseconds: number): void {
    if (this.source !== source || !isFinitePoint(point)) {
      return;
    }
    const nextPoint = this.smoothPoint(source, point);

    if (this.currentState === 'CREATE_PENDING') {
      this.scene.setPreview(this.startPoint, nextPoint, this.tool);
      if (timestampMilliseconds - this.startedAt >= this.config.creationHoldDurationMilliseconds) {
        this.currentState = 'CREATING_VECTOR';
      }
    } else if (this.currentState === 'CREATING_VECTOR') {
      this.scene.setPreview(this.startPoint, nextPoint, this.tool);
    } else if (this.currentState === 'DRAGGING_VECTOR' && this.activeVectorId !== null) {
      this.scene.moveObject(this.activeVectorId, {
        x: nextPoint.x - this.dragOffset.x,
        y: nextPoint.y - this.dragOffset.y,
      });
    } else if (this.currentState === 'EDITING_VECTOR_ENDPOINT' && this.activeVectorId !== null) {
      this.scene.updateHandle(this.activeVectorId, nextPoint);
    }
    this.notify();
  }

  public end(
    source: InteractionInputSource,
    point: Vector2 | null,
    timestampMilliseconds: number,
  ): void {
    if (this.source !== source) {
      return;
    }
    if (point !== null && isFinitePoint(point)) {
      this.move(source, point, timestampMilliseconds);
    }
    if (this.currentState === 'CREATING_VECTOR') {
      const preview = this.scene.preview;
      if (preview !== null) {
        this.scene.createObject(preview.type, preview.origin, preview.endpoint);
      }
    }
    this.scene.clearPreview();
    this.finish();
    this.notify();
  }

  /** Cancels creation but preserves the last valid geometry of existing vectors. */
  public cancel(source?: InteractionInputSource): void {
    if (source !== undefined && this.source !== source) {
      return;
    }
    this.scene.clearPreview();
    this.finish();
    this.notify();
  }

  public rotateSelected(deltaDegrees: number): void {
    if (!this.canCalibrate || this.gestureState !== 'open') {
      return;
    }
    this.scene.rotateSelected(deltaDegrees);
    this.notify();
  }

  public adjustSelectedMagnitude(deltaStrength: number): void {
    if (!this.canCalibrate || this.gestureState !== 'open') {
      return;
    }
    this.scene.adjustSelectedMagnitude(deltaStrength);
    this.notify();
  }

  public clearVectors(): void {
    this.cancel();
    this.scene.clear();
    this.notify();
  }

  public deleteSelected(): void {
    if (!this.canCalibrate || this.gestureState !== 'open') {
      return;
    }
    this.scene.deleteSelected();
    this.notify();
  }

  public toggleSelectedVortexRotation(): void {
    if (!this.canCalibrate || this.gestureState !== 'open') {
      return;
    }
    this.scene.toggleSelectedVortexRotation();
    this.notify();
  }

  public loadDemo(originX: number, originY: number, angle: number, magnitude: number): void {
    this.scene.loadDemo(originX, originY, angle, magnitude);
    this.notify();
  }

  private smoothPoint(source: InteractionInputSource, point: Vector2): Vector2 {
    const alpha = source === 'hand' ? this.config.handDragSmoothing : 1;
    this.filteredPoint = {
      x: this.filteredPoint.x + (point.x - this.filteredPoint.x) * alpha,
      y: this.filteredPoint.y + (point.y - this.filteredPoint.y) * alpha,
    };
    return this.filteredPoint;
  }

  private finish(): void {
    this.currentState = 'IDLE';
    this.source = null;
    this.activeVectorId = null;
  }

  private notify(): void {
    const state = this.viewState;
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}

function isFinitePoint(point: Vector2): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

function scalePoint(point: Vector2, scaleX: number, scaleY: number): Vector2 {
  return { x: point.x * scaleX, y: point.y * scaleY };
}
