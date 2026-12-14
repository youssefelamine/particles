import type { Vector2 } from '../vector-field/DirectionalField';
import type { InteractiveFieldObject, InteractiveVector } from './VectorScene';

export type VectorHitPart = 'endpoint' | 'origin' | 'shaft';
export type FieldHitPart = VectorHitPart | 'center' | 'handle';

export interface VectorHit {
  readonly vectorId: string;
  readonly part: FieldHitPart;
  readonly distance: number;
}

export interface HitTestConfiguration {
  readonly endpointRadius: number;
  readonly originRadius: number;
  readonly shaftTolerance: number;
}

export function hitTestVectors(
  point: Vector2,
  vectors: readonly InteractiveVector[],
  config: HitTestConfiguration,
): VectorHit | null {
  const candidates: VectorHit[] = [];
  for (const vector of vectors) {
    addCandidate(
      candidates,
      vector.id,
      'endpoint',
      distance(point, vector.endpoint),
      config.endpointRadius,
    );
    addCandidate(
      candidates,
      vector.id,
      'origin',
      distance(point, vector.origin),
      config.originRadius,
    );
    addCandidate(
      candidates,
      vector.id,
      'shaft',
      distanceToSegment(point, vector.origin, vector.endpoint),
      config.shaftTolerance,
    );
  }
  // An endpoint may overlap the shaft tolerance band, but must still enter
  // endpoint editing when the gesture begins near its handle.
  candidates.sort((a, b) => priority(a.part) - priority(b.part) || a.distance - b.distance);
  return candidates[0] ?? null;
}

export function hitTestObjects(
  point: Vector2,
  objects: readonly InteractiveFieldObject[],
  config: HitTestConfiguration,
): VectorHit | null {
  const candidates: VectorHit[] = [];
  for (const object of objects) {
    if (object.type === 'directional') {
      addVectorCandidates(candidates, point, object, config);
    } else {
      addCandidate(
        candidates,
        object.id,
        'handle',
        distance(point, object.radiusHandle),
        config.endpointRadius,
      );
      addCandidate(
        candidates,
        object.id,
        'center',
        distance(point, object.center),
        config.originRadius,
      );
    }
  }
  candidates.sort((a, b) => priority(a.part) - priority(b.part) || a.distance - b.distance);
  return candidates[0] ?? null;
}

function addVectorCandidates(
  candidates: VectorHit[],
  point: Vector2,
  vector: InteractiveVector,
  config: HitTestConfiguration,
): void {
  addCandidate(
    candidates,
    vector.id,
    'endpoint',
    distance(point, vector.endpoint),
    config.endpointRadius,
  );
  addCandidate(
    candidates,
    vector.id,
    'origin',
    distance(point, vector.origin),
    config.originRadius,
  );
  addCandidate(
    candidates,
    vector.id,
    'shaft',
    distanceToSegment(point, vector.origin, vector.endpoint),
    config.shaftTolerance,
  );
}

export function distanceToSegment(point: Vector2, start: Vector2, end: Vector2): number {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (lengthSquared === 0) {
    return distance(point, start);
  }
  const projection = clamp(
    ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) / lengthSquared,
    0,
    1,
  );
  return Math.hypot(
    point.x - (start.x + projection * deltaX),
    point.y - (start.y + projection * deltaY),
  );
}

function addCandidate(
  candidates: VectorHit[],
  vectorId: string,
  part: FieldHitPart,
  candidateDistance: number,
  limit: number,
): void {
  if (candidateDistance <= limit) {
    candidates.push({ vectorId, part, distance: candidateDistance });
  }
}

function priority(part: FieldHitPart): number {
  return part === 'endpoint' || part === 'handle'
    ? 0
    : part === 'origin' || part === 'center'
      ? 1
      : 2;
}

function distance(a: Vector2, b: Vector2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}
