import type { FieldSampler, MutableVector2 } from '../vector-field/DirectionalField';

export interface SimulationBounds {
  readonly width: number;
  readonly height: number;
}

export interface Particle {
  x: number;
  y: number;
  previousX: number;
  previousY: number;
  velocityX: number;
  velocityY: number;
  ageSeconds: number;
  lifetimeSeconds: number;
}

export interface ParticleSystemConfig {
  readonly count: number;
  readonly randomSeed: number;
  readonly velocityDampingPerSecond: number;
  readonly maximumSpeed: number;
  readonly initialSpeed: number;
  readonly minimumLifetimeSeconds: number;
  readonly maximumLifetimeSeconds: number;
}

export class ParticleSystem {
  private readonly acceleration: MutableVector2 = { x: 0, y: 0 };
  private readonly mutableParticles: Particle[] = [];
  private random: DeterministicRandom;
  private bounds: SimulationBounds;

  public constructor(
    private readonly config: ParticleSystemConfig,
    initialBounds: SimulationBounds,
  ) {
    validateConfig(config);
    this.bounds = sanitizeBounds(initialBounds);
    this.random = new DeterministicRandom(config.randomSeed);
    this.reset();
  }

  public get particles(): readonly Particle[] {
    return this.mutableParticles;
  }

  public get currentBounds(): SimulationBounds {
    return this.bounds;
  }

  public reset(): void {
    this.random = new DeterministicRandom(this.config.randomSeed);
    this.mutableParticles.length = 0;

    for (let index = 0; index < this.config.count; index += 1) {
      const particle = createEmptyParticle();
      this.respawn(particle, true);
      this.mutableParticles.push(particle);
    }
  }

  public resize(nextBounds: SimulationBounds): void {
    const sanitized = sanitizeBounds(nextBounds);
    const scaleX = sanitized.width / this.bounds.width;
    const scaleY = sanitized.height / this.bounds.height;

    for (const particle of this.mutableParticles) {
      particle.x *= scaleX;
      particle.previousX *= scaleX;
      particle.y *= scaleY;
      particle.previousY *= scaleY;
    }

    this.bounds = sanitized;
  }

  /**
   * Advances display-space positions measured in CSS pixels. Velocity uses
   * CSS px/s and field acceleration uses CSS px/s².
   */
  public step(deltaSeconds: number, field: FieldSampler): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
      return;
    }

    const damping = Math.exp(-this.config.velocityDampingPerSecond * deltaSeconds);
    const maximumSpeedSquared = this.config.maximumSpeed * this.config.maximumSpeed;

    for (const particle of this.mutableParticles) {
      if (!isFiniteParticle(particle) || particle.ageSeconds >= particle.lifetimeSeconds) {
        this.respawn(particle, false);
        continue;
      }

      particle.previousX = particle.x;
      particle.previousY = particle.y;

      field.sampleInto(particle.x, particle.y, this.acceleration);
      const accelerationX = Number.isFinite(this.acceleration.x) ? this.acceleration.x : 0;
      const accelerationY = Number.isFinite(this.acceleration.y) ? this.acceleration.y : 0;

      // Semi-implicit Euler: update velocity before position for better
      // stability under continuously applied acceleration.
      particle.velocityX = (particle.velocityX + accelerationX * deltaSeconds) * damping;
      particle.velocityY = (particle.velocityY + accelerationY * deltaSeconds) * damping;

      const speedSquared =
        particle.velocityX * particle.velocityX + particle.velocityY * particle.velocityY;
      if (speedSquared > maximumSpeedSquared) {
        const speedScale = this.config.maximumSpeed / Math.sqrt(speedSquared);
        particle.velocityX *= speedScale;
        particle.velocityY *= speedScale;
      }

      particle.x += particle.velocityX * deltaSeconds;
      particle.y += particle.velocityY * deltaSeconds;
      particle.ageSeconds += deltaSeconds;

      if (!isFiniteParticle(particle)) {
        this.respawn(particle, false);
        continue;
      }

      const wrappedX = wrap(particle.x, this.bounds.width);
      const wrappedY = wrap(particle.y, this.bounds.height);
      if (wrappedX !== particle.x || wrappedY !== particle.y) {
        particle.x = wrappedX;
        particle.y = wrappedY;
        particle.previousX = wrappedX;
        particle.previousY = wrappedY;
      }
    }
  }

  private respawn(particle: Particle, distributeAge: boolean): void {
    particle.x = this.random.next() * this.bounds.width;
    particle.y = this.random.next() * this.bounds.height;
    particle.previousX = particle.x;
    particle.previousY = particle.y;

    const initialAngle = this.random.next() * Math.PI * 2;
    particle.velocityX = Math.cos(initialAngle) * this.config.initialSpeed;
    particle.velocityY = Math.sin(initialAngle) * this.config.initialSpeed;
    particle.lifetimeSeconds =
      this.config.minimumLifetimeSeconds +
      this.random.next() *
        (this.config.maximumLifetimeSeconds - this.config.minimumLifetimeSeconds);
    particle.ageSeconds = distributeAge ? this.random.next() * particle.lifetimeSeconds : 0;
  }
}

function createEmptyParticle(): Particle {
  return {
    x: 0,
    y: 0,
    previousX: 0,
    previousY: 0,
    velocityX: 0,
    velocityY: 0,
    ageSeconds: 0,
    lifetimeSeconds: 0,
  };
}

function validateConfig(config: ParticleSystemConfig): void {
  if (!Number.isInteger(config.count) || config.count <= 0) {
    throw new RangeError('Particle count must be a positive integer.');
  }
  if (!Number.isFinite(config.maximumSpeed) || config.maximumSpeed <= 0) {
    throw new RangeError('Maximum speed must be positive.');
  }
  if (!Number.isFinite(config.velocityDampingPerSecond) || config.velocityDampingPerSecond < 0) {
    throw new RangeError('Velocity damping must be non-negative.');
  }
  if (!Number.isFinite(config.initialSpeed) || config.initialSpeed < 0) {
    throw new RangeError('Initial speed must be non-negative.');
  }
  if (
    !Number.isFinite(config.minimumLifetimeSeconds) ||
    !Number.isFinite(config.maximumLifetimeSeconds) ||
    config.minimumLifetimeSeconds <= 0 ||
    config.maximumLifetimeSeconds < config.minimumLifetimeSeconds
  ) {
    throw new RangeError('Particle lifetime range is invalid.');
  }
}

function sanitizeBounds(bounds: SimulationBounds): SimulationBounds {
  return {
    width: Number.isFinite(bounds.width) ? Math.max(1, bounds.width) : 1,
    height: Number.isFinite(bounds.height) ? Math.max(1, bounds.height) : 1,
  };
}

function wrap(value: number, limit: number): number {
  return ((value % limit) + limit) % limit;
}

function isFiniteParticle(particle: Particle): boolean {
  return (
    Number.isFinite(particle.x) &&
    Number.isFinite(particle.y) &&
    Number.isFinite(particle.previousX) &&
    Number.isFinite(particle.previousY) &&
    Number.isFinite(particle.velocityX) &&
    Number.isFinite(particle.velocityY) &&
    Number.isFinite(particle.ageSeconds) &&
    Number.isFinite(particle.lifetimeSeconds)
  );
}

class DeterministicRandom {
  private state: number;

  public constructor(seed: number) {
    this.state = seed >>> 0;
  }

  public next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  }
}
