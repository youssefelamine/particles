import { VectorInteractionController } from './VectorInteractionController';

export interface PointerSurface {
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
  getBoundingClientRect(): Pick<DOMRect, 'left' | 'top'>;
  setPointerCapture?(pointerId: number): void;
  releasePointerCapture?(pointerId: number): void;
}

export class PointerInteractionAdapter {
  private activePointerId: number | null = null;

  public constructor(
    private readonly surface: PointerSurface,
    private readonly interaction: VectorInteractionController,
  ) {
    surface.addEventListener('pointerdown', this.handlePointerDown);
    surface.addEventListener('pointermove', this.handlePointerMove);
    surface.addEventListener('pointerup', this.handlePointerUp);
    surface.addEventListener('pointercancel', this.handlePointerCancel);
  }

  public destroy(): void {
    this.surface.removeEventListener('pointerdown', this.handlePointerDown);
    this.surface.removeEventListener('pointermove', this.handlePointerMove);
    this.surface.removeEventListener('pointerup', this.handlePointerUp);
    this.surface.removeEventListener('pointercancel', this.handlePointerCancel);
    this.interaction.cancel('pointer');
    this.activePointerId = null;
  }

  private readonly handlePointerDown: EventListener = (event): void => {
    const pointer = event as PointerEvent;
    if (pointer.button !== 0 || this.activePointerId !== null) {
      return;
    }
    if (this.interaction.begin('pointer', this.point(pointer), pointer.timeStamp)) {
      this.activePointerId = pointer.pointerId;
      this.surface.setPointerCapture?.(pointer.pointerId);
      pointer.preventDefault();
    }
  };

  private readonly handlePointerMove: EventListener = (event): void => {
    const pointer = event as PointerEvent;
    if (pointer.pointerId === this.activePointerId) {
      this.interaction.move('pointer', this.point(pointer), pointer.timeStamp);
      pointer.preventDefault();
    }
  };

  private readonly handlePointerUp: EventListener = (event): void => {
    const pointer = event as PointerEvent;
    if (pointer.pointerId !== this.activePointerId) {
      return;
    }
    this.interaction.end('pointer', this.point(pointer), pointer.timeStamp);
    this.surface.releasePointerCapture?.(pointer.pointerId);
    this.activePointerId = null;
    pointer.preventDefault();
  };

  private readonly handlePointerCancel: EventListener = (event): void => {
    const pointer = event as PointerEvent;
    if (pointer.pointerId !== this.activePointerId) {
      return;
    }
    this.interaction.cancel('pointer');
    this.activePointerId = null;
  };

  private point(event: PointerEvent): { x: number; y: number } {
    const bounds = this.surface.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }
}
