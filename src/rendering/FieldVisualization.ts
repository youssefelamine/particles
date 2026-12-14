import type { FieldSampler, MutableVector2 } from '../vector-field/DirectionalField';

export interface FieldVisualizationConfiguration {
  readonly initialGridSpacing: number;
  readonly minimumGridSpacing: number;
  readonly maximumGridSpacing: number;
  readonly gridSpacingStep: number;
  readonly initialMagnitudeScale: number;
  readonly minimumMagnitudeScale: number;
  readonly maximumMagnitudeScale: number;
  readonly magnitudeScaleStep: number;
  readonly maximumArrowLength: number;
  readonly minimumVisibleMagnitude: number;
  readonly color: string;
}

export interface FieldVisualizationSample {
  readonly x: number;
  readonly y: number;
  readonly accelerationX: number;
  readonly accelerationY: number;
  readonly magnitude: number;
}

export interface FieldVisualizationViewState {
  readonly enabled: boolean;
  readonly gridSpacing: number;
  readonly magnitudeScale: number;
}

export interface FieldArrowGeometry {
  readonly startX: number;
  readonly startY: number;
  readonly endX: number;
  readonly endY: number;
  readonly directionX: number;
  readonly directionY: number;
  readonly length: number;
}

type VisualizationListener = (state: FieldVisualizationViewState) => void;

/** Caches combined-field samples until field revision, grid, or viewport changes. */
export class FieldVisualization {
  private enabledValue = false;
  private gridSpacingValue: number;
  private magnitudeScaleValue: number;
  private cachedWidth = -1;
  private cachedHeight = -1;
  private cachedRevision = -1;
  private cachedSpacing = -1;
  private cachedSamples: readonly FieldVisualizationSample[] = [];
  private readonly listeners = new Set<VisualizationListener>();
  private readonly acceleration: MutableVector2 = { x: 0, y: 0 };

  public constructor(
    private readonly field: FieldSampler,
    public readonly config: FieldVisualizationConfiguration,
  ) {
    this.gridSpacingValue = config.initialGridSpacing;
    this.magnitudeScaleValue = config.initialMagnitudeScale;
  }

  public get viewState(): FieldVisualizationViewState {
    return {
      enabled: this.enabledValue,
      gridSpacing: this.gridSpacingValue,
      magnitudeScale: this.magnitudeScaleValue,
    };
  }

  public subscribe(listener: VisualizationListener): () => void {
    this.listeners.add(listener);
    listener(this.viewState);
    return () => this.listeners.delete(listener);
  }

  public toggle(): void {
    this.enabledValue = !this.enabledValue;
    this.notify();
  }

  public adjustDensity(direction: -1 | 1): void {
    const nextSpacing = clamp(
      this.gridSpacingValue - direction * this.config.gridSpacingStep,
      this.config.minimumGridSpacing,
      this.config.maximumGridSpacing,
    );
    if (nextSpacing !== this.gridSpacingValue) {
      this.gridSpacingValue = nextSpacing;
      this.notify();
    }
  }

  public adjustMagnitudeScale(direction: -1 | 1): void {
    const nextScale = clamp(
      this.magnitudeScaleValue + direction * this.config.magnitudeScaleStep,
      this.config.minimumMagnitudeScale,
      this.config.maximumMagnitudeScale,
    );
    if (nextScale !== this.magnitudeScaleValue) {
      this.magnitudeScaleValue = nextScale;
      this.notify();
    }
  }

  public getSamples(
    width: number,
    height: number,
    fieldRevision: number,
  ): readonly FieldVisualizationSample[] {
    const safeWidth = Math.max(1, width);
    const safeHeight = Math.max(1, height);
    if (
      safeWidth === this.cachedWidth &&
      safeHeight === this.cachedHeight &&
      fieldRevision === this.cachedRevision &&
      this.gridSpacingValue === this.cachedSpacing
    ) {
      return this.cachedSamples;
    }

    const samples: FieldVisualizationSample[] = [];
    const offset = this.gridSpacingValue / 2;
    for (let y = offset; y < safeHeight; y += this.gridSpacingValue) {
      for (let x = offset; x < safeWidth; x += this.gridSpacingValue) {
        this.field.sampleInto(x, y, this.acceleration);
        const magnitude = Math.hypot(this.acceleration.x, this.acceleration.y);
        if (!Number.isFinite(magnitude) || magnitude < this.config.minimumVisibleMagnitude) {
          continue;
        }
        samples.push({
          x,
          y,
          accelerationX: this.acceleration.x,
          accelerationY: this.acceleration.y,
          magnitude,
        });
      }
    }

    this.cachedWidth = safeWidth;
    this.cachedHeight = safeHeight;
    this.cachedRevision = fieldRevision;
    this.cachedSpacing = this.gridSpacingValue;
    this.cachedSamples = samples;
    return samples;
  }

  private notify(): void {
    const state = this.viewState;
    for (const listener of this.listeners) {
      listener(state);
    }
  }
}

export function accelerationToArrowLength(
  magnitude: number,
  magnitudeScale: number,
  maximumArrowLength: number,
  minimumVisibleMagnitude: number,
): number {
  if (
    !Number.isFinite(magnitude) ||
    !Number.isFinite(magnitudeScale) ||
    magnitude < minimumVisibleMagnitude ||
    magnitudeScale <= 0
  ) {
    return 0;
  }
  return Math.min(magnitude * magnitudeScale, maximumArrowLength);
}

export function renderFieldVisualization(
  context: CanvasRenderingContext2D,
  samples: readonly FieldVisualizationSample[],
  state: FieldVisualizationViewState,
  config: FieldVisualizationConfiguration,
): void {
  context.save();
  context.lineCap = 'round';
  context.lineJoin = 'round';
  for (const sample of samples) {
    const geometry = calculateFieldArrowGeometry(sample, state, config);
    if (geometry === null) {
      continue;
    }
    drawArrow(context, geometry, config.color);
  }
  context.restore();
}

export function calculateFieldArrowGeometry(
  sample: FieldVisualizationSample,
  state: FieldVisualizationViewState,
  config: FieldVisualizationConfiguration,
): FieldArrowGeometry | null {
  const length = accelerationToArrowLength(
    sample.magnitude,
    state.magnitudeScale,
    config.maximumArrowLength,
    config.minimumVisibleMagnitude,
  );
  if (
    length === 0 ||
    !Number.isFinite(sample.accelerationX) ||
    !Number.isFinite(sample.accelerationY)
  ) {
    return null;
  }
  const directionX = sample.accelerationX / sample.magnitude;
  const directionY = sample.accelerationY / sample.magnitude;
  const halfLength = length / 2;
  return {
    startX: sample.x - directionX * halfLength,
    startY: sample.y - directionY * halfLength,
    endX: sample.x + directionX * halfLength,
    endY: sample.y + directionY * halfLength,
    directionX,
    directionY,
    length,
  };
}

function drawArrow(
  context: CanvasRenderingContext2D,
  geometry: FieldArrowGeometry,
  color: string,
): void {
  const { startX, startY, endX, endY, directionX, directionY, length } = geometry;
  const headLength = Math.min(4, length * 0.3);
  const perpendicularX = -directionY;
  const perpendicularY = directionX;
  const headWidth = headLength * 0.5;

  context.beginPath();
  context.moveTo(startX, startY);
  context.lineTo(endX, endY);
  context.moveTo(endX, endY);
  context.lineTo(
    endX - directionX * headLength + perpendicularX * headWidth,
    endY - directionY * headLength + perpendicularY * headWidth,
  );
  context.moveTo(endX, endY);
  context.lineTo(
    endX - directionX * headLength - perpendicularX * headWidth,
    endY - directionY * headLength - perpendicularY * headWidth,
  );
  context.strokeStyle = 'rgb(18 27 25 / 30%)';
  context.lineWidth = 2.2;
  context.stroke();
  context.strokeStyle = color;
  context.lineWidth = 0.8;
  context.stroke();
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
