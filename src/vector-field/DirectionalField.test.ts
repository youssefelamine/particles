import { describe, expect, it } from 'vitest';

import {
  directionAngleDegrees,
  evaluateDirectionalField,
  gaussianFalloff,
  normalizeDirection,
  vectorMagnitude,
  type DirectionalField,
  VectorFieldEngine,
} from './DirectionalField';

function createField(overrides: Partial<DirectionalField> = {}): DirectionalField {
  return {
    id: 'field',
    type: 'directional',
    origin: { x: 100, y: 100 },
    direction: { x: 3, y: 4 },
    magnitude: 10,
    influenceRadius: 200,
    ...overrides,
  };
}

describe('vector mathematics', () => {
  it('calculates magnitude and normalizes direction', () => {
    expect(vectorMagnitude({ x: 3, y: 4 })).toBe(5);
    expect(normalizeDirection({ x: 3, y: 4 })).toEqual({ x: 0.6, y: 0.8 });
  });

  it('reports mathematical angles despite screen-space positive y', () => {
    expect(directionAngleDegrees({ x: 1, y: 0 })).toBe(0);
    expect(directionAngleDegrees({ x: 0, y: -2 })).toBe(90);
    expect(directionAngleDegrees({ x: -1, y: 0 })).toBe(180);
  });

  it('handles zero and non-finite directions safely', () => {
    expect(normalizeDirection({ x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(directionAngleDegrees({ x: 0, y: 0 })).toBeNull();
    expect(normalizeDirection({ x: Number.NaN, y: 1 })).toEqual({ x: 0, y: 0 });
  });
});

describe('Gaussian directional fields', () => {
  it('uses the full magnitude at the origin and exp(-2) at the influence radius', () => {
    expect(gaussianFalloff(0, 200)).toBe(1);
    expect(gaussianFalloff(200 * 200, 200)).toBeCloseTo(Math.exp(-2), 12);

    const acceleration = evaluateDirectionalField(createField(), { x: 100, y: 100 });
    expect(acceleration.x).toBeCloseTo(6, 12);
    expect(acceleration.y).toBeCloseTo(8, 12);
  });

  it('reduces acceleration substantially outside the effective region', () => {
    const acceleration = evaluateDirectionalField(createField(), { x: 500, y: 100 });
    expect(Math.hypot(acceleration.x, acceleration.y)).toBeCloseTo(10 * Math.exp(-8), 12);
  });

  it('treats zero strength and degenerate direction as zero acceleration', () => {
    expect(
      evaluateDirectionalField(createField({ direction: { x: 0, y: 0 } }), { x: 100, y: 100 }),
    ).toEqual({ x: 0, y: 0 });
    expect(evaluateDirectionalField(createField({ magnitude: 0 }), { x: 100, y: 100 })).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('superposes multiple fields without changing their individual geometry', () => {
    const horizontal = createField({
      id: 'horizontal',
      direction: { x: 1, y: 0 },
      magnitude: 12,
    });
    const vertical = createField({
      id: 'vertical',
      direction: { x: 0, y: -1 },
      magnitude: 5,
    });
    const engine = new VectorFieldEngine([horizontal, vertical]);
    const result = { x: 0, y: 0 };

    engine.sampleInto(100, 100, result);

    expect(result.x).toBeCloseTo(12, 12);
    expect(result.y).toBeCloseTo(-5, 12);
  });

  it('rejects duplicate identifiers', () => {
    expect(() => new VectorFieldEngine([createField(), createField()])).toThrow(
      'Duplicate vector field identifier',
    );
  });
});
