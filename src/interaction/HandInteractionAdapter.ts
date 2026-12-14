import { PinchGestureRecognizer } from '../gestures/PinchGestureRecognizer';
import { cameraPointToDisplay, type Size } from '../rendering/displayMetrics';
import type { HandTrackingSnapshot } from '../vision/HandTrackingTypes';
import { VectorInteractionController } from './VectorInteractionController';

export interface ViewportProvider {
  getSize(): Size;
}

const browserViewport: ViewportProvider = {
  getSize: () => ({ width: window.innerWidth, height: window.innerHeight }),
};

export class HandInteractionAdapter {
  private lastTimestamp = -Infinity;

  public constructor(
    private readonly recognizer: PinchGestureRecognizer,
    private readonly interaction: VectorInteractionController,
    private readonly viewport: ViewportProvider = browserViewport,
  ) {}

  public process(snapshot: HandTrackingSnapshot): void {
    if (snapshot.timestampMilliseconds <= this.lastTimestamp) {
      return;
    }
    this.lastTimestamp = snapshot.timestampMilliseconds;
    const observation = this.recognizer.update(snapshot);
    this.interaction.setGestureObservation(observation.state, observation.normalizedDistance);
    const gestureEvent = observation.event;
    if (gestureEvent === null) {
      return;
    }

    const displayPoint =
      gestureEvent.point !== null && snapshot.videoSize !== null
        ? cameraPointToDisplay(gestureEvent.point, snapshot.videoSize, this.viewport.getSize())
        : null;
    switch (gestureEvent.type) {
      case 'pinch-start':
        if (displayPoint !== null) {
          this.interaction.begin('hand', displayPoint, gestureEvent.timestampMilliseconds);
        }
        break;
      case 'pinch-move':
        if (displayPoint !== null) {
          this.interaction.move('hand', displayPoint, gestureEvent.timestampMilliseconds);
        }
        break;
      case 'pinch-end':
        this.interaction.end('hand', displayPoint, gestureEvent.timestampMilliseconds);
        break;
      case 'pinch-cancel':
        this.interaction.cancel('hand');
        break;
    }
  }

  public reset(): void {
    this.lastTimestamp = -Infinity;
    this.recognizer.reset();
    this.interaction.cancel('hand');
    this.interaction.setGestureObservation('open', null);
  }
}
