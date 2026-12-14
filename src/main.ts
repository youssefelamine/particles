import './styles.css';

import { Application } from './Application';
import { CameraController } from './camera/CameraController';
import { APP_CONFIG } from './config';
import { PinchGestureRecognizer } from './gestures/PinchGestureRecognizer';
import { HandInteractionAdapter } from './interaction/HandInteractionAdapter';
import { InteractionCalibrationController } from './interaction/InteractionCalibration';
import { PointerInteractionAdapter } from './interaction/PointerInteractionAdapter';
import { VectorInteractionController } from './interaction/VectorInteractionController';
import { VectorScene } from './interaction/VectorScene';
import { ParticleSystem } from './particles/ParticleSystem';
import { SimulationController } from './particles/SimulationController';
import { CanvasRenderer } from './rendering/CanvasRenderer';
import { FieldVisualization } from './rendering/FieldVisualization';
import { AppStore } from './state/AppStore';
import { SimulationControls } from './ui/SimulationControls';
import { StatusPanel } from './ui/StatusPanel';
import { InteractionDiagnostics } from './ui/InteractionDiagnostics';
import { BrowserTrackingVideoSource, HandTracker } from './vision/HandTracker';
import { MediaPipeHandLandmarkerFactory } from './vision/MediaPipeHandLandmarkerFactory';
import {
  directionFromAngleDegrees,
  type DirectionalField,
  VectorFieldEngine,
} from './vector-field/DirectionalField';

function requireElement<T extends Element>(selector: string, constructor: new () => T): T {
  const element = document.querySelector(selector);
  if (!(element instanceof constructor)) {
    throw new Error(`Required element not found: ${selector}`);
  }

  return element;
}

const videoElement = requireElement('#camera-feed', HTMLVideoElement);
const canvasElement = requireElement('#simulation-canvas', HTMLCanvasElement);
const statusElement = requireElement('#camera-status', HTMLElement);
const controlElement = requireElement('#camera-control', HTMLButtonElement);
const simulationControlsElement = requireElement('#simulation-controls', HTMLElement);
const diagnosticsToggleElement = requireElement(
  '#interaction-diagnostics-toggle',
  HTMLButtonElement,
);
const diagnosticsElement = requireElement('#interaction-diagnostics', HTMLElement);

const camera = new CameraController(videoElement, {
  width: { ideal: APP_CONFIG.camera.idealWidth },
  height: { ideal: APP_CONFIG.camera.idealHeight },
  facingMode: APP_CONFIG.camera.facingMode,
});
const handTracker = new HandTracker(
  new BrowserTrackingVideoSource(videoElement),
  new MediaPipeHandLandmarkerFactory(),
  APP_CONFIG.handTracking,
);

const initialDirection = directionFromAngleDegrees(APP_CONFIG.vectorField.initialAngleDegrees);
const primaryField: DirectionalField = {
  id: APP_CONFIG.vectorField.id,
  type: 'directional',
  origin: { x: 0, y: 0 },
  direction: { ...initialDirection },
  magnitude: APP_CONFIG.vectorField.initialMagnitude,
  influenceRadius: APP_CONFIG.vectorField.influenceRadius,
};
const fieldEngine = new VectorFieldEngine([]);
const fieldVisualization = new FieldVisualization(fieldEngine, {
  initialGridSpacing: APP_CONFIG.rendering.fieldVisualizationGridSpacing,
  minimumGridSpacing: APP_CONFIG.rendering.fieldVisualizationMinimumGridSpacing,
  maximumGridSpacing: APP_CONFIG.rendering.fieldVisualizationMaximumGridSpacing,
  gridSpacingStep: APP_CONFIG.rendering.fieldVisualizationGridSpacingStep,
  initialMagnitudeScale: APP_CONFIG.rendering.fieldVisualizationMagnitudeScale,
  minimumMagnitudeScale: APP_CONFIG.rendering.fieldVisualizationMinimumMagnitudeScale,
  maximumMagnitudeScale: APP_CONFIG.rendering.fieldVisualizationMaximumMagnitudeScale,
  magnitudeScaleStep: APP_CONFIG.rendering.fieldVisualizationMagnitudeScaleStep,
  maximumArrowLength: APP_CONFIG.rendering.fieldVisualizationMaximumArrowLength,
  minimumVisibleMagnitude: APP_CONFIG.rendering.fieldVisualizationMinimumMagnitude,
  color: APP_CONFIG.rendering.fieldVisualizationColor,
});
const vectorScene = new VectorScene(fieldEngine, {
  minimumVectorLength: APP_CONFIG.interaction.minimumVectorLength,
  maximumVectorLength: APP_CONFIG.interaction.maximumVectorLength,
  strengthPerPixel: APP_CONFIG.interaction.strengthPerPixel,
  maximumFieldStrength: APP_CONFIG.interaction.maximumFieldStrength,
  influenceRadius: APP_CONFIG.interaction.influenceRadius,
  maximumVectorCount: APP_CONFIG.interaction.maximumVectorCount,
  minimumRadialRadius: APP_CONFIG.interaction.minimumRadialRadius,
  maximumRadialRadius: APP_CONFIG.interaction.maximumRadialRadius,
  radialInitialStrength: APP_CONFIG.interaction.radialInitialStrength,
  radialMaximumStrength: APP_CONFIG.interaction.radialMaximumStrength,
  radialRegularizationRadius: APP_CONFIG.interaction.radialRegularizationRadius,
});
const interaction = new VectorInteractionController(vectorScene, {
  creationHoldDurationMilliseconds: APP_CONFIG.interaction.creationHoldDurationMilliseconds,
  endpointRadius: APP_CONFIG.interaction.endpointHitRadius,
  originRadius: APP_CONFIG.interaction.originHitRadius,
  shaftTolerance: APP_CONFIG.interaction.shaftHitTolerance,
  handDragSmoothing: APP_CONFIG.interaction.handDragSmoothing,
});
const pinchRecognizer = new PinchGestureRecognizer({
  minimumLandmarkConfidence: APP_CONFIG.interaction.minimumLandmarkConfidence,
  activationRatio: APP_CONFIG.interaction.pinchActivationRatio,
  releaseRatio: APP_CONFIG.interaction.pinchReleaseRatio,
  activationDurationMilliseconds: APP_CONFIG.interaction.pinchActivationDurationMilliseconds,
  releaseDurationMilliseconds: APP_CONFIG.interaction.pinchReleaseDurationMilliseconds,
  trackingLossTimeoutMilliseconds: APP_CONFIG.interaction.trackingLossTimeoutMilliseconds,
});
const handInteraction = new HandInteractionAdapter(pinchRecognizer, interaction);
const calibration = new InteractionCalibrationController(pinchRecognizer, interaction);
const pointerInteraction = new PointerInteractionAdapter(canvasElement, interaction);
const particleSystem = new ParticleSystem(
  {
    count: APP_CONFIG.simulation.targetParticleCount,
    randomSeed: APP_CONFIG.simulation.randomSeed,
    velocityDampingPerSecond: APP_CONFIG.simulation.velocityDampingPerSecond,
    maximumSpeed: APP_CONFIG.simulation.maximumSpeed,
    initialSpeed: APP_CONFIG.simulation.initialSpeed,
    minimumLifetimeSeconds: APP_CONFIG.simulation.minimumLifetimeSeconds,
    maximumLifetimeSeconds: APP_CONFIG.simulation.maximumLifetimeSeconds,
  },
  { width: 1, height: 1 },
);
const simulation = new SimulationController(
  particleSystem,
  fieldEngine,
  primaryField,
  {
    fixedTimeStepSeconds: APP_CONFIG.simulation.fixedTimeStepSeconds,
    maximumFrameDeltaSeconds: APP_CONFIG.simulation.maximumFrameDeltaSeconds,
    maximumStepsPerFrame: APP_CONFIG.simulation.maximumStepsPerFrame,
    initialOriginXRatio: APP_CONFIG.vectorField.initialOriginXRatio,
    initialOriginYRatio: APP_CONFIG.vectorField.initialOriginYRatio,
    directionStepDegrees: APP_CONFIG.vectorField.directionStepDegrees,
    magnitudeStep: APP_CONFIG.vectorField.magnitudeStep,
    minimumMagnitude: APP_CONFIG.vectorField.minimumMagnitude,
    maximumMagnitude: APP_CONFIG.vectorField.maximumMagnitude,
  },
  false,
);
const store = new AppStore(
  simulation.viewState,
  handTracker.viewState,
  interaction.viewState,
  fieldVisualization.viewState,
);
const renderer = new CanvasRenderer(
  canvasElement,
  simulation,
  interaction,
  handTracker,
  fieldVisualization,
  {
    maximumDevicePixelRatio: APP_CONFIG.rendering.maximumDevicePixelRatio,
    particles: {
      diameter: APP_CONFIG.rendering.particleDiameter,
      trailWidth: APP_CONFIG.rendering.trailWidth,
    },
    vector: {
      arrowLength: APP_CONFIG.rendering.vectorArrowLength,
      arrowheadLength: APP_CONFIG.rendering.vectorArrowheadLength,
      color: APP_CONFIG.rendering.vectorColor,
      vortexColor: APP_CONFIG.rendering.vortexColor,
      attractorColor: APP_CONFIG.rendering.attractorColor,
      repulsorColor: APP_CONFIG.rendering.repulsorColor,
    },
    tracking: {
      color: APP_CONFIG.rendering.handTrackingColor,
      indexMarkerRadius: APP_CONFIG.rendering.indexMarkerRadius,
      thumbMarkerRadius: APP_CONFIG.rendering.thumbMarkerRadius,
      debugLandmarkRadius: APP_CONFIG.rendering.debugLandmarkRadius,
    },
  },
);

let application: Application;
const statusPanel = new StatusPanel(statusElement, controlElement, () => {
  void application.requestCamera();
});
const simulationControls = new SimulationControls(simulationControlsElement, {
  run: (action) => application.runControlAction(action),
});
const diagnostics = new InteractionDiagnostics(
  diagnosticsToggleElement,
  diagnosticsElement,
  calibration,
);

application = new Application(
  camera,
  renderer,
  simulation,
  handTracker,
  store,
  [statusPanel, simulationControls, diagnostics],
  undefined,
  {
    controller: interaction,
    trackingInput: handInteraction,
    pointerInput: pointerInteraction,
    directionStepDegrees: APP_CONFIG.vectorField.directionStepDegrees,
    magnitudeStep: APP_CONFIG.vectorField.magnitudeStep,
    demo: {
      originXRatio: APP_CONFIG.vectorField.initialOriginXRatio,
      originYRatio: APP_CONFIG.vectorField.initialOriginYRatio,
      angleDegrees: APP_CONFIG.vectorField.initialAngleDegrees,
      magnitude: APP_CONFIG.vectorField.initialMagnitude,
    },
  },
  fieldVisualization,
);
application.start();
