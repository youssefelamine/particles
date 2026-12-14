export interface Vector2 {
  readonly x: number;
  readonly y: number;
}

export interface MutableVector2 {
  x: number;
  y: number;
}

export interface DirectionalField {
  readonly id: string;
  readonly type: 'directional';
  origin: MutableVector2;
  direction: MutableVector2;
  magnitude: number;
  influenceRadius: number;
}

export type RotationDirection = 'clockwise' | 'counterclockwise';

export interface VortexField {
  readonly id: string;
  readonly type: 'vortex';
  center: MutableVector2;
  strength: number;
  influenceRadius: number;
  regularizationRadius: number;
  rotation: RotationDirection;
}

export interface RadialField {
  readonly id: string;
  readonly type: 'attractor' | 'repulsor';
  center: MutableVector2;
  strength: number;
  influenceRadius: number;
  regularizationRadius: number;
}

export type MathematicalField = DirectionalField | VortexField | RadialField;

export interface FieldSampler {
  sampleInto(x: number, y: number, result: MutableVector2): void;
}

/**
 * The displayed influence radius is two Gaussian standard deviations. At the
 * circle, a field retains exp(-2), or about 13.5%, of its origin strength.
 */
export const INFLUENCE_RADIUS_IN_SIGMAS = 2;

const MINIMUM_DIRECTION_LENGTH = 1e-12;

export function vectorMagnitude(vector: Vector2): number {
  return Math.hypot(vector.x, vector.y);
}

export function normalizeDirection(direction: Vector2): Vector2 {
  const length = vectorMagnitude(direction);
  if (!Number.isFinite(length) || length <= MINIMUM_DIRECTION_LENGTH) {
    return { x: 0, y: 0 };
  }

  return {
    x: direction.x / length,
    y: direction.y / length,
  };
}

/**
 * Returns a conventional mathematical angle: 0° points right and positive
 * angles rotate counter-clockwise. Screen-space y increases downward, so its
 * sign is inverted for the angle calculation.
 */
export function directionAngleDegrees(direction: Vector2): number | null {
  const normalized = normalizeDirection(direction);
  if (normalized.x === 0 && normalized.y === 0) {
    return null;
  }

  const angle = (Math.atan2(-normalized.y, normalized.x) * 180) / Math.PI;
  return (angle + 360) % 360;
}

export function directionFromAngleDegrees(angleDegrees: number): Vector2 {
  if (!Number.isFinite(angleDegrees)) {
    return { x: 0, y: 0 };
  }

  const radians = (angleDegrees * Math.PI) / 180;
  return {
    x: Math.cos(radians),
    y: -Math.sin(radians),
  };
}

export function gaussianFalloff(distanceSquared: number, influenceRadius: number): number {
  if (
    !Number.isFinite(distanceSquared) ||
    distanceSquared < 0 ||
    !Number.isFinite(influenceRadius) ||
    influenceRadius <= 0
  ) {
    return 0;
  }

  const sigma = influenceRadius / INFLUENCE_RADIUS_IN_SIGMAS;
  return Math.exp(-distanceSquared / (2 * sigma * sigma));
}

export function evaluateDirectionalField(field: DirectionalField, point: Vector2): Vector2 {
  const result = { x: 0, y: 0 };
  addDirectionalFieldInto(field, point.x, point.y, result);
  return result;
}

function addDirectionalFieldInto(
  field: DirectionalField,
  x: number,
  y: number,
  result: MutableVector2,
): void {
  const directionLength = Math.hypot(field.direction.x, field.direction.y);
  if (
    !Number.isFinite(directionLength) ||
    directionLength <= MINIMUM_DIRECTION_LENGTH ||
    !Number.isFinite(field.magnitude) ||
    field.magnitude <= 0 ||
    !Number.isFinite(field.origin.x) ||
    !Number.isFinite(field.origin.y)
  ) {
    return;
  }

  const deltaX = x - field.origin.x;
  const deltaY = y - field.origin.y;
  const falloff = gaussianFalloff(deltaX * deltaX + deltaY * deltaY, field.influenceRadius);
  if (falloff === 0) {
    return;
  }

  const acceleration = field.magnitude * falloff;
  result.x += (field.direction.x / directionLength) * acceleration;
  result.y += (field.direction.y / directionLength) * acceleration;
}

export function evaluateVortexField(field: VortexField, point: Vector2): Vector2 {
  const result = { x: 0, y: 0 };
  addVortexFieldInto(field, point.x, point.y, result);
  return result;
}

export function evaluateRadialField(field: RadialField, point: Vector2): Vector2 {
  const result = { x: 0, y: 0 };
  addRadialFieldInto(field, point.x, point.y, result);
  return result;
}

function addVortexFieldInto(
  field: VortexField,
  x: number,
  y: number,
  result: MutableVector2,
): void {
  const scale = localizedScale(field, x, y);
  if (scale === 0) {
    return;
  }
  const deltaX = x - field.center.x;
  const deltaY = y - field.center.y;
  const sign = field.rotation === 'counterclockwise' ? 1 : -1;
  result.x += sign * deltaY * scale;
  result.y -= sign * deltaX * scale;
}

function addRadialFieldInto(
  field: RadialField,
  x: number,
  y: number,
  result: MutableVector2,
): void {
  const scale = localizedScale(field, x, y);
  if (scale === 0) {
    return;
  }
  const deltaX = x - field.center.x;
  const deltaY = y - field.center.y;
  const sign = field.type === 'attractor' ? -1 : 1;
  result.x += sign * deltaX * scale;
  result.y += sign * deltaY * scale;
}

function localizedScale(field: VortexField | RadialField, x: number, y: number): number {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(field.center.x) ||
    !Number.isFinite(field.center.y) ||
    !Number.isFinite(field.strength) ||
    field.strength <= 0 ||
    !Number.isFinite(field.regularizationRadius) ||
    field.regularizationRadius <= 0
  ) {
    return 0;
  }
  const deltaX = x - field.center.x;
  const deltaY = y - field.center.y;
  const distanceSquared = deltaX * deltaX + deltaY * deltaY;
  const denominator = Math.sqrt(
    distanceSquared + field.regularizationRadius * field.regularizationRadius,
  );
  const falloff = gaussianFalloff(distanceSquared, field.influenceRadius);
  if (!Number.isFinite(denominator) || denominator <= 0 || falloff === 0) {
    return 0;
  }
  return (field.strength * falloff) / denominator;
}

export class VectorFieldEngine implements FieldSampler {
  private readonly fieldsById = new Map<string, MathematicalField>();

  public constructor(fields: readonly MathematicalField[]) {
    for (const field of fields) {
      if (field.id.length === 0) {
        throw new Error('Vector field identifiers must not be empty.');
      }
      if (this.fieldsById.has(field.id)) {
        throw new Error(`Duplicate vector field identifier: ${field.id}`);
      }
      this.fieldsById.set(field.id, field);
    }
  }

  public get fields(): readonly MathematicalField[] {
    return [...this.fieldsById.values()];
  }

  public getField(id: string): MathematicalField | undefined {
    return this.fieldsById.get(id);
  }

  public addField(field: MathematicalField): void {
    if (field.id.length === 0) {
      throw new Error('Vector field identifiers must not be empty.');
    }
    if (this.fieldsById.has(field.id)) {
      throw new Error(`Duplicate vector field identifier: ${field.id}`);
    }
    this.fieldsById.set(field.id, field);
  }

  public removeField(id: string): boolean {
    return this.fieldsById.delete(id);
  }

  public clear(): void {
    this.fieldsById.clear();
  }

  public sampleInto(x: number, y: number, result: MutableVector2): void {
    result.x = 0;
    result.y = 0;

    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }

    for (const field of this.fieldsById.values()) {
      switch (field.type) {
        case 'directional':
          addDirectionalFieldInto(field, x, y, result);
          break;
        case 'vortex':
          addVortexFieldInto(field, x, y, result);
          break;
        case 'attractor':
        case 'repulsor':
          addRadialFieldInto(field, x, y, result);
          break;
      }
    }

    if (!Number.isFinite(result.x) || !Number.isFinite(result.y)) {
      result.x = 0;
      result.y = 0;
    }
  }
}
