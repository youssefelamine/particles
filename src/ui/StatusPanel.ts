import type { AppState } from '../state/AppStore';

export class StatusPanel {
  public constructor(
    private readonly statusElement: HTMLElement,
    private readonly controlElement: HTMLButtonElement,
    onCameraRequest: () => void,
  ) {
    this.onCameraRequest = onCameraRequest;
    this.controlElement.addEventListener('click', this.handleControlClick);
  }

  private readonly onCameraRequest: () => void;

  public render(state: AppState): void {
    const { phase, message } = state.camera;
    this.statusElement.textContent = message;
    this.statusElement.dataset.phase = phase;

    switch (phase) {
      case 'idle':
        this.controlElement.textContent = 'Start camera';
        this.controlElement.disabled = false;
        break;
      case 'requesting':
        this.controlElement.textContent = 'Requesting access…';
        this.controlElement.disabled = true;
        break;
      case 'active':
        this.controlElement.textContent = 'Restart camera';
        this.controlElement.disabled = false;
        break;
      case 'error':
        this.controlElement.textContent = 'Retry camera';
        this.controlElement.disabled = false;
        break;
    }
  }

  public destroy(): void {
    this.controlElement.removeEventListener('click', this.handleControlClick);
  }

  private readonly handleControlClick = (): void => {
    this.onCameraRequest();
  };
}
