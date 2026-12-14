import { describe, expect, it } from 'vitest';

import {
  evaluateRadialField,
  evaluateVortexField,
  type RadialField,
  VectorFieldEngine,
  type VortexField,
} from './DirectionalField';

function vortex(overrides: Partial<VortexField> = {}): VortexField {
  return {
    id: 'vortex',
    type: 'vortex',
    center: { x: 0, y: 0 },
    strength: 100,
    influenceRadius: 200,
    regularizationRadius: 10,
    rotation: 'counterclockwise',
    ...overrides,
  };
}

function radial(type: RadialField['type'], overrides: Partial<RadialField> = {}): RadialField {
  return {
    id: type,
    type,
    center: { x: 0, y: 0 },
    strength: 100,
    influenceRadius: 200,
    regularizationRadius: 10,
    ...overrides,
  };
}

describe('vortex field mathematics', () => {
  it('accelerates tangentially with counterclockwise screen-space orientation', () => {
    const acceleration = evaluateVortexField(vortex(), { x: 100, y: 0 });
    expect(acceleration.x).toBeCloseTo(0);
    expect(acceleration.y).toBeLessThan(0);
  });

  it('reverses tangent direction for clockwise rotation', () => {
    const counterclockwise = evaluateVortexField(vortex(), { x: 100, y: 0 });
    const clockwise = evaluateVortexField(vortex({ rotation: 'clockwise' }), { x: 100, y: 0 });
    expect(clockwise.x).toBeCloseTo(-counterclockwise.x);
    expect(clockwise.y).toBeCloseTo(-counterclockwise.y);
  });

  it('is finite and zero at its regularized center', () => {
    expect(evaluateVortexField(vortex(), { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
  });
});

describe('radial field mathematics', () => {
  it('points an attractor inward and a repulsor outward', () => {
    const attractor = evaluateRadialField(radial('attractor'), { x: 80, y: 0 });
    const repulsor = evaluateRadialField(radial('repulsor'), { x: 80, y: 0 });
    expect(attractor.x).toBeLessThan(0);
    expect(repulsor.x).toBeGreaterThan(0);
    expect(attractor.y).toBeCloseTo(0);
    expect(repulsor.x).toBeCloseTo(-attractor.x);
  });

  it('decreases smoothly with distance through Gaussian falloff', () => {
    const field = radial('repulsor');
    const near = evaluateRadialField(field, { x: 30, y: 0 });
    const far = evaluateRadialField(field, { x: 200, y: 0 });
    expect(near.x).toBeGreaterThan(far.x);
    expect(far.x).toBeGreaterThan(0);
  });

  it('is finite at the center and rejects degenerate parameters', () => {
    expect(evaluateRadialField(radial('attractor'), { x: 0, y: 0 })).toEqual({ x: 0, y: 0 });
    expect(
      evaluateRadialField(radial('repulsor', { regularizationRadius: 0 }), { x: 10, y: 0 }),
    ).toEqual({ x: 0, y: 0 });
    expect(
      evaluateRadialField(radial('repulsor', { strength: Number.NaN }), { x: 10, y: 0 }),
    ).toEqual({ x: 0, y: 0 });
  });

  it('scales acceleration with strength', () => {
    const weak = evaluateRadialField(radial('repulsor', { strength: 50 }), { x: 80, y: 0 });
    const strong = evaluateRadialField(radial('repulsor', { strength: 100 }), { x: 80, y: 0 });
    expect(strong.x).toBeCloseTo(weak.x * 2);
  });
});

describe('mixed-field superposition', () => {
  it('sums vortex, attractor, and repulsor contributions', () => {
    const fields = [
      vortex(),
      radial('attractor', { id: 'attractor' }),
      radial('repulsor', { id: 'repulsor', center: { x: 200, y: 0 } }),
    ] as const;
    const engine = new VectorFieldEngine(fields);
    const combined = { x: 0, y: 0 };
    engine.sampleInto(80, 0, combined);
    const expected = fields
      .map((field) =>
        field.type === 'vortex'
          ? evaluateVortexField(field, { x: 80, y: 0 })
          : evaluateRadialField(field, { x: 80, y: 0 }),
      )
      .reduce((sum, value) => ({ x: sum.x + value.x, y: sum.y + value.y }), { x: 0, y: 0 });
    expect(combined.x).toBeCloseTo(expected.x);
    expect(combined.y).toBeCloseTo(expected.y);
  });
});
