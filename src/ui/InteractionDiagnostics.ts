import type { InteractionCalibrationController } from '../interaction/InteractionCalibration';
import type { AppState } from '../state/AppStore';

type CalibrationInputName =
  | 'activationRatio'
  | 'releaseRatio'
  | 'activationDurationMilliseconds'
  | 'releaseDurationMilliseconds'
  | 'creationHoldDurationMilliseconds';

export class InteractionDiagnostics {
  private readonly values: HTMLElement;
  private readonly form: HTMLFormElement;
  private readonly message: HTMLElement;
  private readonly inputs: Record<CalibrationInputName, HTMLInputElement>;

  public constructor(
    private readonly toggle: HTMLButtonElement,
    private readonly panel: HTMLElement,
    private readonly calibration: InteractionCalibrationController,
  ) {
    this.values = requireDescendant(panel, '[data-diagnostics-values]', HTMLElement);
    this.form = requireDescendant(panel, 'form', HTMLFormElement);
    this.message = requireDescendant(panel, '[data-calibration-message]', HTMLElement);
    this.inputs = {
      activationRatio: requireInput(panel, 'activationRatio'),
      releaseRatio: requireInput(panel, 'releaseRatio'),
      activationDurationMilliseconds: requireInput(panel, 'activationDurationMilliseconds'),
      releaseDurationMilliseconds: requireInput(panel, 'releaseDurationMilliseconds'),
      creationHoldDurationMilliseconds: requireInput(panel, 'creationHoldDurationMilliseconds'),
    };
    this.writeCalibrationValues();
    this.toggle.addEventListener('click', this.handleToggle);
    this.form.addEventListener('submit', this.handleSubmit);
  }

  public render(state: AppState): void {
    const interaction = state.interaction;
    const tracking = state.tracking;
    this.values.textContent = [
      `tracking ${tracking.status}`,
      `pinch ${interaction.gestureState}`,
      `interaction ${interaction.state}`,
      `input ${interaction.activeSource ?? 'none'}`,
      `tool ${interaction.activeTool}`,
      `fields ${interaction.fieldCount}`,
      `pinch ratio ${interaction.pinchDistanceRatio?.toFixed(3) ?? '—'}`,
      `tracking ${tracking.updatesPerSecond.toFixed(1)} Hz`,
      `render ${state.runtime.renderingFramesPerSecond.toFixed(1)} FPS`,
      `inference ${tracking.averageInferenceMilliseconds.toFixed(1)} ms`,
    ].join('\n');

    const disabled = !this.calibration.canCalibrate;
    for (const input of Object.values(this.inputs)) {
      input.disabled = disabled;
    }
    const submit = this.form.querySelector('button[type="submit"]');
    if (submit instanceof HTMLButtonElement) {
      submit.disabled = disabled;
    }
    if (disabled) {
      this.message.textContent = 'Calibration is locked until the active gesture finishes.';
    } else if (this.message.dataset.result !== 'true') {
      this.message.textContent = 'Settings remain in memory for this session only.';
    }
  }

  public destroy(): void {
    this.toggle.removeEventListener('click', this.handleToggle);
    this.form.removeEventListener('submit', this.handleSubmit);
  }

  private readonly handleToggle = (): void => {
    this.panel.hidden = !this.panel.hidden;
    this.toggle.setAttribute('aria-expanded', String(!this.panel.hidden));
  };

  private readonly handleSubmit = (event: SubmitEvent): void => {
    event.preventDefault();
    const result = this.calibration.apply({
      activationRatio: this.inputs.activationRatio.valueAsNumber,
      releaseRatio: this.inputs.releaseRatio.valueAsNumber,
      activationDurationMilliseconds: this.inputs.activationDurationMilliseconds.valueAsNumber,
      releaseDurationMilliseconds: this.inputs.releaseDurationMilliseconds.valueAsNumber,
      creationHoldDurationMilliseconds: this.inputs.creationHoldDurationMilliseconds.valueAsNumber,
    });
    this.message.dataset.result = 'true';
    this.message.textContent = result.message;
    if (result.applied) {
      this.writeCalibrationValues();
    }
  };

  private writeCalibrationValues(): void {
    const values = this.calibration.values;
    for (const name of Object.keys(this.inputs) as CalibrationInputName[]) {
      this.inputs[name].value = String(values[name]);
    }
  }
}

function requireInput(container: Element, name: CalibrationInputName): HTMLInputElement {
  return requireDescendant(container, `input[name="${name}"]`, HTMLInputElement);
}

function requireDescendant<T extends Element>(
  container: Element,
  selector: string,
  constructor: new () => T,
): T {
  const element = container.querySelector(selector);
  if (!(element instanceof constructor)) {
    throw new Error(`Required diagnostics element not found: ${selector}`);
  }
  return element;
}
