import { describe, expect, it } from 'vitest';

import { VectorFieldEngine, type DirectionalField } from '../vector-field/DirectionalField';
import {
  accelerationToArrowLength,
  calculateFieldArrowGeometry,
  FieldVisualization,
  type FieldVisualizationConfiguration,
} from './FieldVisualization';

const config: FieldVisualizationConfiguration = {
  initialGridSpacing: 100,
  minimumGridSpacing: 50,
  maximumGridSpacing: 150,
  gridSpacingStep: 25,
  initialMagnitudeScale: 0.1,
  minimumMagnitudeScale: 0.05,
  maximumMagnitudeScale: 0.2,
  magnitudeScaleStep: 0.05,
  maximumArrowLength: 20,
  minimumVisibleMagnitude: 1,
  color: '#72b5ab',
};

describe('FieldVisualization', () => {
  it('samples grid-cell centers across the viewport and suppresses near-zero values', () => {
    const points: Array<[number, number]> = [];
    const visualization = new FieldVisualization(
      {
        sampleInto(x, y, output) {
          points.push([x, y]);
          output.x = x === 50 ? 0.5 : 2;
          output.y = 0;
          return output;
        },
      },
      config,
    );

    const samples = visualization.getSamples(220, 120, 0);

    expect(points).toEqual([
      [50, 50],
      [150, 50],
    ]);
    expect(samples).toEqual([{ x: 150, y: 50, accelerationX: 2, accelerationY: 0, magnitude: 2 }]);
  });

  it('uses combined acceleration from the same engine used by simulation', () => {
    const fields: DirectionalField[] = [
      {
        id: 'right',
        type: 'directional',
        origin: { x: 50, y: 50 },
        direction: { x: 1, y: 0 },
        magnitude: 10,
        influenceRadius: 100,
      },
      {
        id: 'down',
        type: 'directional',
        origin: { x: 50, y: 50 },
        direction: { x: 0, y: 1 },
        magnitude: 20,
        influenceRadius: 100,
      },
    ];
    const visualization = new FieldVisualization(new VectorFieldEngine(fields), config);

    expect(visualization.getSamples(100, 100, 0)[0]).toMatchObject({
      accelerationX: 10,
      accelerationY: 20,
      magnitude: Math.hypot(10, 20),
    });
  });

  it('caches unchanged samples and invalidates on revision, viewport, or density changes', () => {
    let evaluations = 0;
    const visualization = new FieldVisualization(
      {
        sampleInto(_x, _y, output) {
          evaluations += 1;
          output.x = 2;
          output.y = 0;
          return output;
        },
      },
      config,
    );
    const first = visualization.getSamples(200, 100, 1);
    expect(evaluations).toBe(2);
    expect(visualization.getSamples(200, 100, 1)).toBe(first);
    expect(evaluations).toBe(2);

    visualization.adjustMagnitudeScale(1);
    expect(visualization.getSamples(200, 100, 1)).toBe(first);
    visualization.getSamples(200, 100, 2);
    visualization.getSamples(300, 100, 2);
    visualization.adjustDensity(1);
    visualization.getSamples(300, 100, 2);
    expect(evaluations).toBeGreaterThan(7);
  });

  it('keeps display controls independent from field acceleration', () => {
    const engine = new VectorFieldEngine([
      {
        id: 'field',
        type: 'directional',
        origin: { x: 50, y: 50 },
        direction: { x: 1, y: 0 },
        magnitude: 10,
        influenceRadius: 100,
      },
    ]);
    const before = engine.sampleInto(50, 50, { x: 0, y: 0 });
    const visualization = new FieldVisualization(engine, config);
    expect(visualization.viewState.enabled).toBe(false);
    visualization.toggle();
    visualization.adjustDensity(1);
    visualization.adjustMagnitudeScale(1);
    expect(visualization.viewState.enabled).toBe(true);
    expect(visualization.viewState.gridSpacing).toBe(75);
    expect(visualization.viewState.magnitudeScale).toBeCloseTo(0.15);
    expect(engine.sampleInto(50, 50, { x: 0, y: 0 })).toEqual(before);
  });
});

describe('field arrow geometry', () => {
  it('preserves acceleration direction in CSS screen coordinates and caps length', () => {
    const geometry = calculateFieldArrowGeometry(
      { x: 40, y: 30, accelerationX: 30, accelerationY: 40, magnitude: 50 },
      { enabled: true, gridSpacing: 100, magnitudeScale: 1 },
      config,
    );
    expect(geometry).not.toBeNull();
    expect(geometry?.directionX).toBeCloseTo(0.6);
    expect(geometry?.directionY).toBeCloseTo(0.8);
    expect(geometry?.length).toBe(20);
    expect((geometry?.endX ?? 0) - (geometry?.startX ?? 0)).toBeCloseTo(12);
    expect((geometry?.endY ?? 0) - (geometry?.startY ?? 0)).toBeCloseTo(16);
  });

  it('maps magnitude linearly and suppresses invalid or near-zero arrows', () => {
    expect(accelerationToArrowLength(10, 0.1, 20, 1)).toBe(1);
    expect(accelerationToArrowLength(500, 0.1, 20, 1)).toBe(20);
    expect(accelerationToArrowLength(0.5, 0.1, 20, 1)).toBe(0);
    expect(accelerationToArrowLength(Number.NaN, 0.1, 20, 1)).toBe(0);
  });
});
