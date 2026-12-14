import type { Particle } from '../particles/ParticleSystem';

export interface ParticleRenderStyle {
  readonly diameter: number;
  readonly trailWidth: number;
}

export function renderParticles(
  context: CanvasRenderingContext2D,
  particles: readonly Particle[],
  style: ParticleRenderStyle,
): void {
  renderTrails(context, particles, style.trailWidth);
  renderPoints(context, particles, style.diameter);
}

function renderTrails(
  context: CanvasRenderingContext2D,
  particles: readonly Particle[],
  trailWidth: number,
): void {
  context.beginPath();
  for (const particle of particles) {
    if (particle.x === particle.previousX && particle.y === particle.previousY) {
      continue;
    }
    context.moveTo(particle.previousX, particle.previousY);
    context.lineTo(particle.x, particle.y);
  }

  // A narrow neutral under-stroke keeps white trajectories legible on bright
  // camera regions without introducing glow or a persistent canvas overlay.
  context.strokeStyle = 'rgb(20 23 21 / 28%)';
  context.lineWidth = trailWidth + 1.2;
  context.stroke();
  context.strokeStyle = 'rgb(255 255 255 / 78%)';
  context.lineWidth = trailWidth;
  context.stroke();
}

function renderPoints(
  context: CanvasRenderingContext2D,
  particles: readonly Particle[],
  diameter: number,
): void {
  const radius = diameter / 2;

  context.beginPath();
  for (const particle of particles) {
    context.moveTo(particle.x + radius + 0.45, particle.y);
    context.arc(particle.x, particle.y, radius + 0.45, 0, Math.PI * 2);
  }
  context.fillStyle = 'rgb(20 23 21 / 36%)';
  context.fill();

  context.beginPath();
  for (const particle of particles) {
    context.moveTo(particle.x + radius, particle.y);
    context.arc(particle.x, particle.y, radius, 0, Math.PI * 2);
  }
  context.fillStyle = '#ffffff';
  context.fill();
}
