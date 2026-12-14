import { describe, expect, it } from 'vitest';

import { ParticleSystem, type ParticleSystemConfig } from './ParticleSystem';
import {
  type FieldSampler,
  type MutableVector2,
  VectorFieldEngine,
} from '../vector-field/DirectionalField';

const ZERO_FIELD: FieldSampler = {
  sampleInto(_x: number, _y: number, result: MutableVector2): void {
    result.x = 0;
    result.y = 0;
  },
};

function createConfig(overrides: Partial<ParticleSystemConfig> = {}): ParticleSystemConfig {
  return {
    count: 4,
    randomSeed: 12345,
    velocityDampingPerSecond: 0,
    maximumSpeed: 1_000,
    initialSpeed: 0,
    minimumLifetimeSeconds: 100,
    maximumLifetimeSeconds: 100,
    ...overrides,
  };
}

function firstParticle(system: ParticleSystem) {
  const particle = system.particles[0];
  if (particle === undefined) {
    throw new Error('Expected one particle.');
  }
  return particle;
}

describe('ParticleSystem', () => {
  it('initializes and resets deterministically from the configured seed', () => {
    const first = new ParticleSystem(createConfig(), { width: 800, height: 600 });
    const second = new ParticleSystem(createConfig(), { width: 800, height: 600 });
    const initial = structuredClone(first.particles);

    expect(first.particles).toEqual(second.particles);
    first.step(1, {
      sampleInto(_x, _y, result) {
        result.x = 10;
        result.y = -5;
      },
    });
    first.reset();
    expect(first.particles).toEqual(initial);
  });

  it('uses semi-implicit Euler for velocity and position', () => {
    const system = new ParticleSystem(createConfig({ count: 1 }), { width: 1_000, height: 1_000 });
    const particle = firstParticle(system);
    particle.x = 100;
    particle.y = 100;
    particle.velocityX = 0;
    particle.velocityY = 0;

    system.step(1, {
      sampleInto(_x, _y, result) {
        result.x = 10;
        result.y = -4;
      },
    });

    expect(particle.velocityX).toBe(10);
    expect(particle.velocityY).toBe(-4);
    expect(particle.x).toBe(110);
    expect(particle.y).toBe(96);
    expect(particle.previousX).toBe(100);
    expect(particle.previousY).toBe(100);
  });

  it('applies frame-rate-independent exponential damping', () => {
    const system = new ParticleSystem(
      createConfig({ count: 1, velocityDampingPerSecond: Math.log(2) }),
      { width: 1_000, height: 1_000 },
    );
    const particle = firstParticle(system);
    particle.x = 100;
    particle.velocityX = 10;

    system.step(1, ZERO_FIELD);

    expect(particle.velocityX).toBeCloseTo(5, 12);
    expect(particle.x).toBeCloseTo(105, 12);
  });

  it('limits speed without changing direction', () => {
    const system = new ParticleSystem(createConfig({ count: 1, maximumSpeed: 5 }), {
      width: 1_000,
      height: 1_000,
    });
    const particle = firstParticle(system);
    particle.x = 100;
    particle.y = 100;
    particle.velocityX = 30;
    particle.velocityY = 40;

    system.step(0.1, ZERO_FIELD);

    expect(particle.velocityX).toBeCloseTo(3, 12);
    expect(particle.velocityY).toBeCloseTo(4, 12);
  });

  it('wraps at boundaries and suppresses cross-viewport trails', () => {
    const system = new ParticleSystem(createConfig({ count: 1 }), { width: 100, height: 80 });
    const particle = firstParticle(system);
    particle.x = 99;
    particle.y = 20;
    particle.velocityX = 5;

    system.step(1, ZERO_FIELD);

    expect(particle.x).toBe(4);
    expect(particle.previousX).toBe(4);
    expect(particle.previousY).toBe(particle.y);
  });

  it('respawns non-finite state and remains numerically valid', () => {
    const system = new ParticleSystem(createConfig({ count: 1 }), { width: 100, height: 80 });
    const particle = firstParticle(system);
    particle.x = Number.NaN;
    particle.velocityY = Number.POSITIVE_INFINITY;

    system.step(1 / 60, ZERO_FIELD);

    expect(Object.values(particle).every(Number.isFinite)).toBe(true);
    expect(particle.x).toBeGreaterThanOrEqual(0);
    expect(particle.x).toBeLessThan(100);
    expect(particle.y).toBeGreaterThanOrEqual(0);
    expect(particle.y).toBeLessThan(80);
  });

  it('integrates the summed acceleration from mixed field types', () => {
    const system = new ParticleSystem(createConfig({ count: 1 }), { width: 1_000, height: 1_000 });
    const particle = firstParticle(system);
    particle.x = 100;
    particle.y = 100;
    particle.velocityX = 0;
    particle.velocityY = 0;
    const engine = new VectorFieldEngine([
      {
        id: 'right',
        type: 'directional',
        origin: { x: 100, y: 100 },
        direction: { x: 1, y: 0 },
        magnitude: 20,
        influenceRadius: 1_000,
      },
      {
        id: 'up-vortex',
        type: 'vortex',
        center: { x: 0, y: 100 },
        strength: 20,
        influenceRadius: 1_000,
        regularizationRadius: 1,
        rotation: 'counterclockwise',
      },
    ]);

    system.step(0.1, engine);

    expect(particle.velocityX).toBeGreaterThan(0);
    expect(particle.velocityY).toBeLessThan(0);
  });
});
