import { describe, expect, it } from 'vitest';

import { VectorFieldEngine } from '../vector-field/DirectionalField';
import { hitTestVectors } from './hitTesting';
import { VectorScene } from './VectorScene';

describe('VectorScene', () => {
  it('maps arrow geometry to field direction and strength', () => {
    const { scene, engine } = createScene();
    const vector = scene.create({ x: 10, y: 20 }, { x: 110, y: 20 });

    expect(vector?.field.direction).toEqual({ x: 100, y: 0 });
    expect(vector?.field.magnitude).toBe(50);
    expect(engine.getField(vector!.id)).toBe(vector?.field);
  });

  it('supports multiple unique fields and removes them from superposition', () => {
    const { scene, engine } = createScene();
    const first = scene.create({ x: 0, y: 0 }, { x: 100, y: 0 })!;
    const second = scene.create({ x: 0, y: 0 }, { x: 0, y: 100 })!;
    const sample = { x: 0, y: 0 };
    engine.sampleInto(0, 0, sample);
    expect(sample.x).toBeCloseTo(50);
    expect(sample.y).toBeCloseTo(50);
    expect(first.id).not.toBe(second.id);

    scene.remove(first.id);
    engine.sampleInto(0, 0, sample);
    expect(sample.x).toBeCloseTo(0);
    expect(sample.y).toBeCloseTo(50);
  });

  it('clamps endpoint edits and preserves geometry while moving', () => {
    const { scene } = createScene();
    const vector = scene.create({ x: 10, y: 10 }, { x: 110, y: 10 })!;
    scene.updateEndpoint(vector.id, { x: 1_000, y: 10 });
    expect(vector.endpoint.x - vector.origin.x).toBe(200);
    expect(vector.field.magnitude).toBe(100);

    scene.moveOrigin(vector.id, { x: 30, y: 40 });
    expect(vector.origin).toEqual({ x: 30, y: 40 });
    expect(vector.endpoint).toEqual({ x: 230, y: 40 });
  });

  it('rescales geometry with viewport changes', () => {
    const { scene } = createScene();
    scene.setViewport(100, 100);
    const vector = scene.create({ x: 25, y: 25 }, { x: 75, y: 25 })!;
    scene.setViewport(200, 300);
    expect(vector.origin).toEqual({ x: 50, y: 75 });
    expect(vector.endpoint).toEqual({ x: 150, y: 75 });
  });

  it('rescales an in-progress preview with the viewport', () => {
    const { scene } = createScene();
    scene.setViewport(100, 100);
    scene.setPreview({ x: 10, y: 20 }, { x: 60, y: 20 });
    scene.setViewport(200, 300);
    expect(scene.preview?.origin).toEqual({ x: 20, y: 60 });
    expect(scene.preview?.endpoint).toEqual({ x: 120, y: 60 });
  });

  it('rejects non-finite geometry without corrupting the field engine', () => {
    const { scene, engine } = createScene();
    expect(scene.create({ x: Number.NaN, y: 0 }, { x: 100, y: 0 })).toBeNull();
    expect(scene.vectors).toHaveLength(0);
    expect(engine.fields).toHaveLength(0);
  });

  it('creates all radial field types with unique persistent identifiers', () => {
    const { scene, engine } = createScene();
    const vortex = scene.createObject('vortex', { x: 0, y: 0 }, { x: 100, y: 0 });
    const attractor = scene.createObject('attractor', { x: 200, y: 0 }, { x: 300, y: 0 });
    const repulsor = scene.createObject('repulsor', { x: 400, y: 0 }, { x: 500, y: 0 });

    expect(scene.objects.map((object) => object.type)).toEqual(['vortex', 'attractor', 'repulsor']);
    expect(new Set(scene.objects.map((object) => object.id)).size).toBe(3);
    expect(engine.fields).toHaveLength(3);
    expect(scene.selectedVectorId).toBe(repulsor?.id);
    expect(vortex?.id).not.toBe(attractor?.id);
  });

  it('moves radial centers and resizes radius without changing strength', () => {
    const { scene } = createScene();
    const object = scene.createObject('attractor', { x: 10, y: 20 }, { x: 110, y: 20 });
    if (object === null || object.type === 'directional') {
      throw new Error('Expected a radial object.');
    }
    const strength = object.field.strength;
    scene.moveObject(object.id, { x: 40, y: 50 });
    expect(object.radiusHandle).toEqual({ x: 140, y: 50 });
    scene.updateHandle(object.id, { x: 240, y: 50 });
    expect(object.field.influenceRadius).toBe(200);
    expect(object.field.strength).toBe(strength);
  });

  it('adjusts radial strength, flips vortex rotation, deletes, and clears', () => {
    const { scene, engine } = createScene();
    const vortex = scene.createObject('vortex', { x: 0, y: 0 }, { x: 100, y: 0 });
    if (vortex === null || vortex.type !== 'vortex') {
      throw new Error('Expected a vortex.');
    }
    scene.adjustSelectedMagnitude(20);
    expect(vortex.field.strength).toBe(140);
    scene.toggleSelectedVortexRotation();
    expect(vortex.field.rotation).toBe('clockwise');
    expect(scene.deleteSelected()).toBe(true);
    expect(engine.fields).toHaveLength(0);

    scene.createObject('repulsor', { x: 0, y: 0 }, { x: 100, y: 0 });
    scene.create({ x: 0, y: 0 }, { x: 100, y: 0 });
    scene.clear();
    expect(scene.objects).toHaveLength(0);
    expect(engine.fields).toHaveLength(0);
  });

  it('updates engine influence after moving, resizing, and strengthening a radial object', () => {
    const { scene, engine } = createScene();
    const object = scene.createObject('repulsor', { x: 0, y: 0 }, { x: 100, y: 0 });
    if (object === null || object.type === 'directional') {
      throw new Error('Expected a radial object.');
    }
    const sample = { x: 0, y: 0 };
    engine.sampleInto(50, 0, sample);
    const initialAcceleration = sample.x;

    scene.moveObject(object.id, { x: 200, y: 0 });
    engine.sampleInto(50, 0, sample);
    expect(Math.abs(sample.x)).toBeLessThan(initialAcceleration);

    scene.moveObject(object.id, { x: 0, y: 0 });
    scene.updateHandle(object.id, { x: 200, y: 0 });
    engine.sampleInto(50, 0, sample);
    const resizedAcceleration = sample.x;
    expect(resizedAcceleration).toBeGreaterThan(initialAcceleration);

    scene.adjustSelectedMagnitude(20);
    engine.sampleInto(50, 0, sample);
    expect(sample.x).toBeGreaterThan(resizedAcceleration);
  });

  it('increments its field revision for every sample-affecting scene mutation', () => {
    const { scene } = createScene();
    const revisions: number[] = [scene.revision];
    const vortex = scene.createObject('vortex', { x: 0, y: 0 }, { x: 100, y: 0 });
    revisions.push(scene.revision);
    if (vortex === null || vortex.type !== 'vortex') {
      throw new Error('Expected a vortex.');
    }
    scene.moveObject(vortex.id, { x: 10, y: 10 });
    revisions.push(scene.revision);
    scene.updateHandle(vortex.id, { x: 160, y: 10 });
    revisions.push(scene.revision);
    scene.adjustSelectedMagnitude(10);
    revisions.push(scene.revision);
    scene.toggleSelectedVortexRotation();
    revisions.push(scene.revision);
    scene.remove(vortex.id);
    revisions.push(scene.revision);

    expect(revisions).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});

describe('vector hit testing', () => {
  it('distinguishes endpoints, origins, shafts, and empty space', () => {
    const { scene } = createScene();
    const vector = scene.create({ x: 10, y: 10 }, { x: 110, y: 10 })!;
    const config = { endpointRadius: 10, originRadius: 8, shaftTolerance: 5 };
    expect(hitTestVectors({ x: 110, y: 10 }, [vector], config)?.part).toBe('endpoint');
    expect(hitTestVectors({ x: 10, y: 10 }, [vector], config)?.part).toBe('origin');
    expect(hitTestVectors({ x: 60, y: 12 }, [vector], config)?.part).toBe('shaft');
    expect(hitTestVectors({ x: 60, y: 30 }, [vector], config)).toBeNull();
  });

  it('prioritizes an endpoint when its hit radius overlaps the shaft tolerance', () => {
    const { scene } = createScene();
    const vector = scene.create({ x: 10, y: 10 }, { x: 110, y: 10 })!;
    const hit = hitTestVectors({ x: 104, y: 10 }, [vector], {
      endpointRadius: 10,
      originRadius: 8,
      shaftTolerance: 5,
    });

    expect(hit).toMatchObject({ vectorId: vector.id, part: 'endpoint' });
  });

  it('resolves overlapping vectors deterministically', () => {
    const { scene } = createScene();
    const first = scene.create({ x: 10, y: 10 }, { x: 110, y: 10 })!;
    const second = scene.create({ x: 10, y: 10 }, { x: 110, y: 10 })!;
    const hit = hitTestVectors({ x: 60, y: 10 }, [first, second], {
      endpointRadius: 10,
      originRadius: 8,
      shaftTolerance: 5,
    });
    expect(hit?.vectorId).toBe(first.id);
    expect(hit?.part).toBe('shaft');
  });
});

function createScene() {
  const engine = new VectorFieldEngine([]);
  const scene = new VectorScene(engine, {
    minimumVectorLength: 20,
    maximumVectorLength: 200,
    strengthPerPixel: 0.5,
    maximumFieldStrength: 100,
    influenceRadius: 150,
    maximumVectorCount: 4,
  });
  return { scene, engine };
}
