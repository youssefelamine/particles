import { ParticleSystem } from './ParticleSystem';
import {
  directionAngleDegrees,
  directionFromAngleDegrees,
  type DirectionalField,
  VectorFieldEngine,
} from '../vector-field/DirectionalField';

export interface SimulationControllerConfig {
  readonly fixedTimeStepSeconds: number;
  readonly maximumFrameDeltaSeconds: number;
  readonly maximumStepsPerFrame: number;
  readonly initialOriginXRatio: number;
  readonly initialOriginYRatio: number;
  readonly directionStepDegrees: number;
  readonly magnitudeStep: number;
  readonly minimumMagnitude: number;
  readonly maximumMagnitude: number;
}

export interface SimulationViewState {
  readonly paused: boolean;
  readonly vectorVisible: boolean;
  readonly fpsVisible: boolean;
  readonly vectorMagnitude: number;
  readonly vectorAngleDegrees: number | null;
}

export class SimulationController {
  private accumulatorSeconds = 0;
  private lastFrameTimeMilliseconds: number | null = null;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private hasViewport = false;
  private paused = false;
  private vectorVisible = true;
  private fpsVisible = false;
  private destroyed = false;

  public constructor(
    public readonly particleSystem: ParticleSystem,
    public readonly fieldEngine: VectorFieldEngine,
    public readonly primaryField: DirectionalField,
    private readonly config: SimulationControllerConfig,
    private readonly managesFieldViewport = true,
  ) {
    if (managesFieldViewport && fieldEngine.getField(primaryField.id) !== primaryField) {
      throw new Error('The primary field must belong to the supplied field engine.');
    }
  }

  public get viewState(): SimulationViewState {
    return {
      paused: this.paused,
      vectorVisible: this.vectorVisible,
      fpsVisible: this.fpsVisible,
      vectorMagnitude: this.primaryField.magnitude,
      vectorAngleDegrees: directionAngleDegrees(this.primaryField.direction),
    };
  }

  public get shouldRenderVector(): boolean {
    return this.vectorVisible;
  }

  public get shouldRenderFps(): boolean {
    return this.fpsVisible;
  }

  public setViewport(width: number, height: number): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return;
    }

    if (this.hasViewport && this.managesFieldViewport) {
      const scaleX = width / this.viewportWidth;
      const scaleY = height / this.viewportHeight;
      for (const field of this.fieldEngine.fields) {
        const position = field.type === 'directional' ? field.origin : field.center;
        position.x *= scaleX;
        position.y *= scaleY;
      }
    } else if (!this.hasViewport) {
      this.primaryField.origin.x = width * this.config.initialOriginXRatio;
      this.primaryField.origin.y = height * this.config.initialOriginYRatio;
      this.hasViewport = true;
    }

    this.viewportWidth = width;
    this.viewportHeight = height;
    this.particleSystem.resize({ width, height });
  }

  public advanceFrame(timestampMilliseconds: number): number {
    if (this.destroyed || !Number.isFinite(timestampMilliseconds)) {
      return 0;
    }

    if (this.lastFrameTimeMilliseconds === null) {
      this.lastFrameTimeMilliseconds = timestampMilliseconds;
      return 0;
    }

    const elapsedSeconds = Math.max(
      0,
      Math.min(
        (timestampMilliseconds - this.lastFrameTimeMilliseconds) / 1_000,
        this.config.maximumFrameDeltaSeconds,
      ),
    );
    this.lastFrameTimeMilliseconds = timestampMilliseconds;

    if (this.paused) {
      this.accumulatorSeconds = 0;
      return 0;
    }

    this.accumulatorSeconds += elapsedSeconds;
    let steps = 0;
    const epsilon = this.config.fixedTimeStepSeconds * 1e-9;

    while (
      this.accumulatorSeconds + epsilon >= this.config.fixedTimeStepSeconds &&
      steps < this.config.maximumStepsPerFrame
    ) {
      this.particleSystem.step(this.config.fixedTimeStepSeconds, this.fieldEngine);
      this.accumulatorSeconds -= this.config.fixedTimeStepSeconds;
      steps += 1;
    }

    if (steps === this.config.maximumStepsPerFrame) {
      this.accumulatorSeconds %= this.config.fixedTimeStepSeconds;
    }

    return steps;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.resetTiming();
  }

  public togglePaused(): void {
    this.setPaused(!this.paused);
  }

  public resetParticles(): void {
    this.particleSystem.reset();
    this.resetTiming();
  }

  public rotatePrimaryField(deltaDegrees: number): void {
    const currentAngle = directionAngleDegrees(this.primaryField.direction) ?? 0;
    const direction = directionFromAngleDegrees(currentAngle + deltaDegrees);
    this.primaryField.direction.x = direction.x;
    this.primaryField.direction.y = direction.y;
  }

  public rotatePrimaryFieldByControlStep(direction: -1 | 1): void {
    this.rotatePrimaryField(direction * this.config.directionStepDegrees);
  }

  public adjustPrimaryMagnitude(direction: -1 | 1): void {
    this.primaryField.magnitude = clamp(
      this.primaryField.magnitude + direction * this.config.magnitudeStep,
      this.config.minimumMagnitude,
      this.config.maximumMagnitude,
    );
  }

  public toggleVectorVisibility(): void {
    this.vectorVisible = !this.vectorVisible;
  }

  public toggleFpsVisibility(): void {
    this.fpsVisible = !this.fpsVisible;
  }

  public destroy(): void {
    this.destroyed = true;
    this.resetTiming();
  }

  private resetTiming(): void {
    this.accumulatorSeconds = 0;
    this.lastFrameTimeMilliseconds = null;
  }
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
