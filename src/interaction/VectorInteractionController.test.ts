import { describe, expect, it } from 'vitest';

import { VectorFieldEngine } from '../vector-field/DirectionalField';
import { VectorInteractionController } from './VectorInteractionController';
import { VectorScene } from './VectorScene';

describe('VectorInteractionController', () => {
  it('creates a vector after the hand hold and commits on release', () => {
    const { controller, scene } = createController();
    controller.begin('hand', { x: 20, y: 30 }, 0);
    expect(controller.viewState.state).toBe('CREATE_PENDING');
    controller.move('hand', { x: 90, y: 30 }, 80);
    expect(controller.viewState.state).toBe('CREATE_PENDING');
    controller.move('hand', { x: 120, y: 30 }, 120);
    expect(controller.viewState.state).toBe('CREATING_VECTOR');
    controller.end('hand', { x: 120, y: 30 }, 130);

    expect(scene.vectors).toHaveLength(1);
    expect(scene.vectors[0]?.origin).toEqual({ x: 20, y: 30 });
    expect(controller.viewState.state).toBe('IDLE');
  });

  it('cancels short and interrupted creation without adding a field', () => {
    const { controller, scene } = createController();
    controller.begin('hand', { x: 0, y: 0 }, 0);
    controller.end('hand', { x: 100, y: 0 }, 40);
    expect(scene.vectors).toHaveLength(0);

    controller.begin('hand', { x: 0, y: 0 }, 100);
    controller.move('hand', { x: 100, y: 0 }, 250);
    controller.cancel('hand');
    expect(scene.preview).toBeNull();
    expect(scene.vectors).toHaveLength(0);
  });

  it('uses the same state machine for pointer creation without a hold', () => {
    const { controller, scene } = createController();
    controller.begin('pointer', { x: 10, y: 10 }, 0);
    expect(controller.viewState.state).toBe('CREATING_VECTOR');
    controller.move('pointer', { x: 100, y: 10 }, 10);
    controller.end('pointer', { x: 100, y: 10 }, 20);
    expect(scene.vectors).toHaveLength(1);
  });

  it('moves a vector with drag offset and edits its endpoint independently', () => {
    const { controller, scene } = createController();
    const vector = scene.create({ x: 20, y: 20 }, { x: 120, y: 20 })!;

    controller.begin('pointer', { x: 60, y: 20 }, 0);
    expect(controller.viewState.state).toBe('DRAGGING_VECTOR');
    controller.move('pointer', { x: 90, y: 50 }, 10);
    controller.end('pointer', { x: 90, y: 50 }, 20);
    expect(vector.origin).toEqual({ x: 50, y: 50 });
    expect(vector.endpoint).toEqual({ x: 150, y: 50 });
    expect(vector.field.magnitude).toBe(50);

    controller.begin('pointer', { ...vector.endpoint }, 30);
    expect(controller.viewState.state).toBe('EDITING_VECTOR_ENDPOINT');
    controller.move('pointer', { x: 50, y: 150 }, 40);
    controller.end('pointer', { x: 50, y: 150 }, 50);
    expect(vector.origin).toEqual({ x: 50, y: 50 });
    expect(vector.endpoint).toEqual({ x: 50, y: 150 });
  });

  it('enters endpoint editing inside the overlapping shaft tolerance band', () => {
    const { controller, scene } = createController();
    const vector = scene.create({ x: 20, y: 20 }, { x: 120, y: 20 })!;

    expect(controller.begin('pointer', { x: 114, y: 20 }, 0)).toBe(true);
    expect(controller.viewState.state).toBe('EDITING_VECTOR_ENDPOINT');
    controller.move('pointer', { x: 80, y: 100 }, 10);
    controller.end('pointer', { x: 80, y: 100 }, 20);

    expect(vector.origin).toEqual({ x: 20, y: 20 });
    expect(vector.endpoint).toEqual({ x: 80, y: 100 });
    expect(vector.field.magnitude).toBeCloseTo(Math.hypot(60, 80) * 0.5);
  });

  it('locks ownership and preserves the last geometry when an edit is cancelled', () => {
    const { controller, scene } = createController();
    const vector = scene.create({ x: 0, y: 0 }, { x: 100, y: 0 })!;
    expect(controller.begin('hand', { x: 50, y: 0 }, 0)).toBe(true);
    expect(controller.begin('pointer', { x: 50, y: 0 }, 1)).toBe(false);
    controller.move('hand', { x: 70, y: 20 }, 20);
    controller.cancel('hand');
    expect(vector.origin.x).toBeGreaterThan(0);
    expect(controller.viewState.state).toBe('IDLE');
  });

  it('rotates and changes the magnitude of the selected vector', () => {
    const { controller, scene } = createController();
    const vector = scene.create({ x: 0, y: 0 }, { x: 100, y: 0 })!;
    controller.rotateSelected(90);
    expect(vector.endpoint.x).toBeCloseTo(0);
    expect(vector.endpoint.y).toBeCloseTo(-100);
    controller.adjustSelectedMagnitude(-20);
    expect(vector.field.magnitude).toBeCloseTo(30);
    expect(Math.hypot(vector.field.direction.x, vector.field.direction.y)).toBeCloseTo(60);
  });

  it('rescales active drag coordinates with the viewport', () => {
    const { controller, scene } = createController();
    controller.setViewport(100, 100);
    const vector = scene.create({ x: 20, y: 20 }, { x: 80, y: 20 })!;
    controller.begin('pointer', { x: 50, y: 20 }, 0);
    controller.setViewport(200, 200);
    controller.move('pointer', { x: 120, y: 60 }, 10);

    expect(vector.origin).toEqual({ x: 60, y: 60 });
    expect(vector.endpoint).toEqual({ x: 180, y: 60 });
  });

  it('rescales active creation and preserves its logical origin', () => {
    const { controller, scene } = createController();
    controller.setViewport(100, 100);
    controller.begin('pointer', { x: 10, y: 20 }, 0);
    controller.move('pointer', { x: 60, y: 20 }, 10);
    controller.setViewport(200, 300);
    controller.move('pointer', { x: 140, y: 60 }, 20);
    controller.end('pointer', { x: 140, y: 60 }, 30);

    expect(scene.vectors[0]?.origin).toEqual({ x: 20, y: 60 });
    expect(scene.vectors[0]?.endpoint).toEqual({ x: 140, y: 60 });
  });

  it('rescales endpoint editing without moving the vector origin', () => {
    const { controller, scene } = createController();
    controller.setViewport(100, 100);
    const vector = scene.create({ x: 20, y: 20 }, { x: 80, y: 20 });
    if (vector === null) {
      throw new Error('Expected test vector to be created.');
    }
    controller.begin('pointer', { x: 80, y: 20 }, 0);
    controller.setViewport(200, 200);
    controller.move('pointer', { x: 160, y: 100 }, 10);

    expect(vector.origin).toEqual({ x: 40, y: 40 });
    expect(vector.endpoint).toEqual({ x: 160, y: 100 });
  });

  it('produces equivalent vector mathematics from hand and pointer input', () => {
    const hand = createController();
    hand.controller.begin('hand', { x: 10, y: 20 }, 0);
    hand.controller.move('hand', { x: 110, y: 20 }, 120);
    hand.controller.end('hand', { x: 110, y: 20 }, 130);

    const pointer = createController();
    pointer.controller.begin('pointer', { x: 10, y: 20 }, 0);
    pointer.controller.move('pointer', { x: 110, y: 20 }, 10);
    pointer.controller.end('pointer', { x: 110, y: 20 }, 20);

    expect(hand.scene.vectors[0]?.field.direction).toEqual(
      pointer.scene.vectors[0]?.field.direction,
    );
    expect(hand.scene.vectors[0]?.field.magnitude).toBe(pointer.scene.vectors[0]?.field.magnitude);
  });

  it.each(['vortex', 'attractor', 'repulsor'] as const)(
    'creates a %s with pointer input using the active tool',
    (tool) => {
      const { controller, scene } = createController();
      expect(controller.setActiveTool(tool)).toBe(true);
      controller.begin('pointer', { x: 20, y: 20 }, 0);
      controller.move('pointer', { x: 120, y: 20 }, 10);
      controller.end('pointer', { x: 120, y: 20 }, 20);
      expect(scene.objects).toHaveLength(1);
      expect(scene.objects[0]?.type).toBe(tool);
    },
  );

  it('locks tool switching during interaction and prioritizes existing objects', () => {
    const { controller, scene } = createController();
    const vortex = scene.createObject('vortex', { x: 100, y: 100 }, { x: 180, y: 100 });
    if (vortex === null) {
      throw new Error('Expected a vortex.');
    }
    controller.setActiveTool('repulsor');
    controller.begin('pointer', { x: 100, y: 100 }, 0);
    expect(controller.viewState.state).toBe('DRAGGING_VECTOR');
    expect(controller.setActiveTool('attractor')).toBe(false);
    controller.move('pointer', { x: 120, y: 120 }, 10);
    controller.end('pointer', { x: 120, y: 120 }, 20);
    expect(scene.objects).toHaveLength(1);
    expect(vortex.type).toBe('vortex');
  });

  it('edits a radial radius handle without coupling radius to strength', () => {
    const { controller, scene } = createController();
    const attractor = scene.createObject('attractor', { x: 100, y: 100 }, { x: 180, y: 100 });
    if (attractor === null || attractor.type === 'directional') {
      throw new Error('Expected an attractor.');
    }
    const strength = attractor.field.strength;
    controller.begin('pointer', { x: 180, y: 100 }, 0);
    expect(controller.viewState.state).toBe('EDITING_VECTOR_ENDPOINT');
    controller.move('pointer', { x: 260, y: 100 }, 10);
    controller.end('pointer', { x: 260, y: 100 }, 20);
    expect(attractor.field.influenceRadius).toBe(160);
    expect(attractor.field.strength).toBe(strength);
  });
});

function createController() {
  const scene = new VectorScene(new VectorFieldEngine([]), {
    minimumVectorLength: 20,
    maximumVectorLength: 200,
    strengthPerPixel: 0.5,
    maximumFieldStrength: 100,
    influenceRadius: 150,
    maximumVectorCount: 5,
  });
  const controller = new VectorInteractionController(scene, {
    creationHoldDurationMilliseconds: 100,
    endpointRadius: 10,
    originRadius: 8,
    shaftTolerance: 5,
    handDragSmoothing: 1,
  });
  return { controller, scene };
}
