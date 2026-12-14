import { describe, expect, it } from 'vitest';

import { ParticleSystem } from './ParticleSystem';
import { SimulationController } from './SimulationController';
import {
  directionAngleDegrees,
  type DirectionalField,
  VectorFieldEngine,
} from '../vector-field/DirectionalField';

function createController() {
  const field: DirectionalField = {
    id: 'primary',
    type: 'directional',
    origin: { x: 0, y: 0 },
    direction: { x: 1, y: 0 },
    magnitude: 20,
    influenceRadius: 10_000,
  };
  const particles = new ParticleSystem(
    {
      count: 3,
      randomSeed: 42,
      velocityDampingPerSecond: 0.2,
      maximumSpeed: 500,
      initialSpeed: 0,
      minimumLifetimeSeconds: 100,
      maximumLifetimeSeconds: 100,
    },
    { width: 100, height: 100 },
  );
  const fields = new VectorFieldEngine([field]);
  const controller = new SimulationController(particles, fields, field, {
    fixedTimeStepSeconds: 0.01,
    maximumFrameDeltaSeconds: 0.1,
    maximumStepsPerFrame: 20,
    initialOriginXRatio: 0.5,
    initialOriginYRatio: 0.5,
    directionStepDegrees: 15,
    magnitudeStep: 5,
    minimumMagnitude: 0,
    maximumMagnitude: 30,
  });
  controller.setViewport(100, 100);
  return { controller, field, particles };
}

describe('SimulationController', () => {
  it('produces the same fixed-step state at different render frequencies', () => {
    const fastFrames = createController();
    const slowFrames = createController();

    for (let time = 0; time <= 100; time += 10) {
      fastFrames.controller.advanceFrame(time);
    }
    for (let time = 0; time <= 100; time += 20) {
      slowFrames.controller.advanceFrame(time);
    }

    expect(fastFrames.particles.particles).toEqual(slowFrames.particles.particles);
  });

  it('pauses advancement and resumes without accumulating paused time', () => {
    const { controller, particles } = createController();
    controller.advanceFrame(0);
    controller.advanceFrame(20);
    const positionBeforePause = particles.particles[0]?.x;

    controller.setPaused(true);
    controller.advanceFrame(1_000);
    controller.advanceFrame(2_000);
    expect(particles.particles[0]?.x).toBe(positionBeforePause);

    controller.setPaused(false);
    controller.advanceFrame(3_000);
    controller.advanceFrame(3_010);
    expect(particles.particles[0]?.x).toBeGreaterThan(positionBeforePause ?? 0);
  });

  it('resets particles to the deterministic initial state', () => {
    const { controller, particles } = createController();
    const initial = structuredClone(particles.particles);
    controller.advanceFrame(0);
    controller.advanceFrame(50);
    expect(particles.particles).not.toEqual(initial);

    controller.resetParticles();
    expect(particles.particles).toEqual(initial);
  });

  it('updates vector direction and clamps magnitude controls', () => {
    const { controller, field } = createController();

    controller.rotatePrimaryFieldByControlStep(1);
    expect(directionAngleDegrees(field.direction)).toBeCloseTo(15, 12);

    controller.adjustPrimaryMagnitude(1);
    controller.adjustPrimaryMagnitude(1);
    controller.adjustPrimaryMagnitude(1);
    expect(field.magnitude).toBe(30);

    controller.adjustPrimaryMagnitude(-1);
    expect(field.magnitude).toBe(25);
  });

  it('rescales particles and field origins with the CSS-pixel viewport', () => {
    const { controller, field, particles } = createController();
    const originalX = particles.particles[0]?.x ?? 0;

    controller.setViewport(200, 50);

    expect(field.origin).toEqual({ x: 100, y: 25 });
    expect(particles.particles[0]?.x).toBeCloseTo(originalX * 2, 12);
  });
});
