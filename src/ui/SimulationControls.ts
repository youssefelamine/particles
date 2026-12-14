import type { AppState } from '../state/AppStore';

export type DevelopmentControlAction =
  | 'toggle-pause'
  | 'reset'
  | 'rotate-counter-clockwise'
  | 'rotate-clockwise'
  | 'decrease-magnitude'
  | 'increase-magnitude'
  | 'toggle-vector'
  | 'toggle-fps'
  | 'toggle-hand-debug'
  | 'load-demo-vector'
  | 'clear-vectors'
  | 'delete-selected'
  | 'toggle-vortex-rotation'
  | 'select-tool-directional'
  | 'select-tool-vortex'
  | 'select-tool-attractor'
  | 'select-tool-repulsor'
  | 'toggle-field-visualization'
  | 'increase-field-density'
  | 'decrease-field-density'
  | 'increase-field-scale'
  | 'decrease-field-scale';

export interface SimulationControlHandlers {
  readonly run: (action: DevelopmentControlAction) => void;
}

export class SimulationControls {
  private readonly pauseButton: HTMLButtonElement;
  private readonly vectorButton: HTMLButtonElement;
  private readonly fpsButton: HTMLButtonElement;
  private readonly handDebugButton: HTMLButtonElement;
  private readonly fieldVisualizationButton: HTMLButtonElement;
  private readonly fieldVisualizationReadout: HTMLElement;
  private readonly vectorReadout: HTMLElement;
  private readonly trackingReadout: HTMLElement;
  private readonly toolButtons: readonly HTMLButtonElement[];

  public constructor(
    private readonly container: HTMLElement,
    private readonly handlers: SimulationControlHandlers,
  ) {
    this.pauseButton = requireDescendant(
      container,
      '[data-action="toggle-pause"]',
      HTMLButtonElement,
    );
    this.vectorButton = requireDescendant(
      container,
      '[data-action="toggle-vector"]',
      HTMLButtonElement,
    );
    this.fpsButton = requireDescendant(container, '[data-action="toggle-fps"]', HTMLButtonElement);
    this.handDebugButton = requireDescendant(
      container,
      '[data-action="toggle-hand-debug"]',
      HTMLButtonElement,
    );
    this.fieldVisualizationButton = requireDescendant(
      container,
      '[data-action="toggle-field-visualization"]',
      HTMLButtonElement,
    );
    this.fieldVisualizationReadout = requireDescendant(
      container,
      '[data-field-visualization-readout]',
      HTMLElement,
    );
    this.vectorReadout = requireDescendant(container, '[data-vector-readout]', HTMLElement);
    this.trackingReadout = requireDescendant(container, '[data-tracking-readout]', HTMLElement);
    this.toolButtons = [...container.querySelectorAll<HTMLButtonElement>('[data-field-tool]')];

    this.container.addEventListener('click', this.handleClick);
    document.addEventListener('keydown', this.handleKeyDown);
  }

  public render(state: AppState): void {
    const simulation = state.simulation;
    const interaction = state.interaction;
    const magnitude = interaction.selectedMagnitude;
    if (magnitude === null || interaction.selectedType === null) {
      this.vectorReadout.textContent = `${interaction.fieldCount} fields · ${interaction.activeTool} tool`;
    } else if (interaction.selectedType === 'directional') {
      this.vectorReadout.textContent = `${interaction.fieldCount} fields · vector · A ${magnitude.toFixed(0)} px/s² · θ ${(interaction.selectedAngleDegrees ?? 0).toFixed(0)}°`;
    } else {
      const rotation =
        interaction.selectedRotation === null ? '' : ` · ${interaction.selectedRotation}`;
      this.vectorReadout.textContent = `${interaction.fieldCount} fields · ${interaction.selectedType} · A ${magnitude.toFixed(0)} px/s² · R ${(interaction.selectedRadius ?? 0).toFixed(0)} px${rotation}`;
    }

    this.pauseButton.textContent = simulation.paused ? 'Resume' : 'Pause';
    this.pauseButton.setAttribute('aria-pressed', String(simulation.paused));
    this.vectorButton.setAttribute('aria-pressed', String(simulation.vectorVisible));
    this.fpsButton.setAttribute('aria-pressed', String(simulation.fpsVisible));
    this.handDebugButton.setAttribute('aria-pressed', String(state.tracking.debugVisible));
    this.fieldVisualizationButton.setAttribute(
      'aria-pressed',
      String(state.fieldVisualization.enabled),
    );
    this.fieldVisualizationReadout.textContent = `${state.fieldVisualization.gridSpacing.toFixed(0)} px grid · ${state.fieldVisualization.magnitudeScale.toFixed(3)}× scale`;
    this.trackingReadout.textContent = trackingSummary(state.tracking);
    for (const button of this.toolButtons) {
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.fieldTool === interaction.activeTool),
      );
    }
  }

  public destroy(): void {
    this.container.removeEventListener('click', this.handleClick);
    document.removeEventListener('keydown', this.handleKeyDown);
  }

  private readonly handleClick = (event: Event): void => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const button = target.closest<HTMLButtonElement>('[data-action]');
    const action = button?.dataset.action;
    if (isDevelopmentControlAction(action)) {
      this.handlers.run(action);
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey || event.altKey || isEditableTarget(event.target)) {
      return;
    }

    const action = keyboardAction(event);
    if (action === null) {
      return;
    }

    event.preventDefault();
    this.handlers.run(action);
  };
}

function keyboardAction(event: KeyboardEvent): DevelopmentControlAction | null {
  if (event.code === 'Space' || event.key.toLowerCase() === 'p') {
    return 'toggle-pause';
  }
  if (event.key === 'Delete' || event.key === 'Backspace') {
    return 'delete-selected';
  }

  switch (event.key) {
    case 'ArrowLeft':
      return 'rotate-counter-clockwise';
    case 'ArrowRight':
      return 'rotate-clockwise';
    case '-':
    case '_':
      return 'decrease-magnitude';
    case '+':
    case '=':
      return 'increase-magnitude';
  }

  switch (event.key.toLowerCase()) {
    case 'r':
      return 'reset';
    case 'v':
      return 'toggle-vector';
    case 'f':
      return 'toggle-fps';
    case 'h':
      return 'toggle-hand-debug';
    default:
      return null;
  }
}

function isDevelopmentControlAction(value: string | undefined): value is DevelopmentControlAction {
  return (
    value === 'toggle-pause' ||
    value === 'reset' ||
    value === 'rotate-counter-clockwise' ||
    value === 'rotate-clockwise' ||
    value === 'decrease-magnitude' ||
    value === 'increase-magnitude' ||
    value === 'toggle-vector' ||
    value === 'toggle-fps' ||
    value === 'toggle-hand-debug' ||
    value === 'load-demo-vector' ||
    value === 'clear-vectors' ||
    value === 'delete-selected' ||
    value === 'toggle-vortex-rotation' ||
    value === 'select-tool-directional' ||
    value === 'select-tool-vortex' ||
    value === 'select-tool-attractor' ||
    value === 'select-tool-repulsor' ||
    value === 'toggle-field-visualization' ||
    value === 'increase-field-density' ||
    value === 'decrease-field-density' ||
    value === 'increase-field-scale' ||
    value === 'decrease-field-scale'
  );
}

function trackingSummary(tracking: AppState['tracking']): string {
  if (tracking.debugVisible && tracking.updatesPerSecond > 0) {
    return `${tracking.message} ${tracking.updatesPerSecond.toFixed(1)} Hz · ${tracking.averageInferenceMilliseconds.toFixed(1)} ms`;
  }
  return tracking.message;
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

function requireDescendant<T extends Element>(
  container: Element,
  selector: string,
  constructor: new () => T,
): T {
  const element = container.querySelector(selector);
  if (!(element instanceof constructor)) {
    throw new Error(`Required control not found: ${selector}`);
  }
  return element;
}
