export interface AppConfiguration {
  readonly camera: {
    readonly idealWidth: number;
    readonly idealHeight: number;
    readonly facingMode: 'user';
  };
  readonly rendering: {
    readonly maximumDevicePixelRatio: number;
    readonly particleDiameter: number;
    readonly trailWidth: number;
    readonly vectorArrowLength: number;
    readonly vectorArrowheadLength: number;
    readonly vectorColor: string;
    readonly vortexColor: string;
    readonly attractorColor: string;
    readonly repulsorColor: string;
    readonly handTrackingColor: string;
    readonly indexMarkerRadius: number;
    readonly thumbMarkerRadius: number;
    readonly debugLandmarkRadius: number;
    readonly fieldVisualizationGridSpacing: number;
    readonly fieldVisualizationMinimumGridSpacing: number;
    readonly fieldVisualizationMaximumGridSpacing: number;
    readonly fieldVisualizationGridSpacingStep: number;
    readonly fieldVisualizationMagnitudeScale: number;
    readonly fieldVisualizationMinimumMagnitudeScale: number;
    readonly fieldVisualizationMaximumMagnitudeScale: number;
    readonly fieldVisualizationMagnitudeScaleStep: number;
    readonly fieldVisualizationMaximumArrowLength: number;
    readonly fieldVisualizationMinimumMagnitude: number;
    readonly fieldVisualizationColor: string;
  };
  readonly simulation: {
    readonly targetParticleCount: number;
    readonly randomSeed: number;
    readonly fixedTimeStepSeconds: number;
    readonly maximumFrameDeltaSeconds: number;
    readonly maximumStepsPerFrame: number;
    readonly velocityDampingPerSecond: number;
    readonly maximumSpeed: number;
    readonly initialSpeed: number;
    readonly minimumLifetimeSeconds: number;
    readonly maximumLifetimeSeconds: number;
  };
  readonly vectorField: {
    readonly id: string;
    readonly initialOriginXRatio: number;
    readonly initialOriginYRatio: number;
    readonly initialAngleDegrees: number;
    readonly initialMagnitude: number;
    readonly influenceRadius: number;
    readonly directionStepDegrees: number;
    readonly magnitudeStep: number;
    readonly minimumMagnitude: number;
    readonly maximumMagnitude: number;
  };
  readonly handTracking: {
    readonly wasmRootPath: string;
    readonly modelAssetPath: string;
    readonly delegate: 'CPU' | 'GPU';
    readonly allowCpuFallback: boolean;
    readonly maximumHands: number;
    readonly minimumDetectionConfidence: number;
    readonly minimumPresenceConfidence: number;
    readonly minimumTrackingConfidence: number;
    readonly targetUpdatesPerSecond: number;
    readonly timeConstantMilliseconds: number;
    readonly trackingLossResetMilliseconds: number;
    readonly debugVisualization: boolean;
  };
  readonly interaction: {
    readonly minimumLandmarkConfidence: number;
    readonly pinchActivationRatio: number;
    readonly pinchReleaseRatio: number;
    readonly pinchActivationDurationMilliseconds: number;
    readonly pinchReleaseDurationMilliseconds: number;
    readonly trackingLossTimeoutMilliseconds: number;
    readonly creationHoldDurationMilliseconds: number;
    readonly minimumVectorLength: number;
    readonly maximumVectorLength: number;
    readonly strengthPerPixel: number;
    readonly maximumFieldStrength: number;
    readonly influenceRadius: number;
    readonly endpointHitRadius: number;
    readonly originHitRadius: number;
    readonly shaftHitTolerance: number;
    readonly handDragSmoothing: number;
    readonly maximumVectorCount: number;
    readonly minimumRadialRadius: number;
    readonly maximumRadialRadius: number;
    readonly radialInitialStrength: number;
    readonly radialMaximumStrength: number;
    readonly radialRegularizationRadius: number;
  };
}

/**
 * The single source of tunable runtime values. Physical quantities use CSS
 * pixels and seconds; backing-store pixel scaling remains a renderer concern.
 */
export const APP_CONFIG = {
  camera: {
    idealWidth: 1920,
    idealHeight: 1080,
    facingMode: 'user',
  },
  rendering: {
    maximumDevicePixelRatio: 2,
    particleDiameter: 1.5,
    trailWidth: 0.75,
    vectorArrowLength: 112,
    vectorArrowheadLength: 10,
    vectorColor: '#72b5ab',
    vortexColor: '#7699ad',
    attractorColor: '#6f9c83',
    repulsorColor: '#ad8870',
    handTrackingColor: '#72b5ab',
    indexMarkerRadius: 4,
    thumbMarkerRadius: 2.25,
    debugLandmarkRadius: 1.75,
    fieldVisualizationGridSpacing: 90,
    fieldVisualizationMinimumGridSpacing: 60,
    fieldVisualizationMaximumGridSpacing: 140,
    fieldVisualizationGridSpacingStep: 10,
    fieldVisualizationMagnitudeScale: 0.12,
    fieldVisualizationMinimumMagnitudeScale: 0.05,
    fieldVisualizationMaximumMagnitudeScale: 0.3,
    fieldVisualizationMagnitudeScaleStep: 0.025,
    fieldVisualizationMaximumArrowLength: 24,
    fieldVisualizationMinimumMagnitude: 1.5,
    fieldVisualizationColor: 'rgb(114 181 171 / 48%)',
  },
  simulation: {
    targetParticleCount: 750,
    randomSeed: 0x5eed1234,
    fixedTimeStepSeconds: 1 / 60,
    maximumFrameDeltaSeconds: 0.1,
    maximumStepsPerFrame: 6,
    velocityDampingPerSecond: 0.9,
    maximumSpeed: 220,
    initialSpeed: 0,
    minimumLifetimeSeconds: 18,
    maximumLifetimeSeconds: 32,
  },
  vectorField: {
    id: 'primary-directional-field',
    initialOriginXRatio: 0.55,
    initialOriginYRatio: 0.52,
    initialAngleDegrees: 25,
    initialMagnitude: 110,
    influenceRadius: 300,
    directionStepDegrees: 15,
    magnitudeStep: 20,
    minimumMagnitude: 0,
    maximumMagnitude: 260,
  },
  handTracking: {
    wasmRootPath: '/mediapipe/wasm',
    modelAssetPath: '/mediapipe/models/hand_landmarker.task',
    delegate: 'GPU',
    allowCpuFallback: true,
    maximumHands: 1,
    minimumDetectionConfidence: 0.55,
    minimumPresenceConfidence: 0.55,
    minimumTrackingConfidence: 0.55,
    targetUpdatesPerSecond: 24,
    timeConstantMilliseconds: 55,
    trackingLossResetMilliseconds: 180,
    debugVisualization: false,
  },
  interaction: {
    minimumLandmarkConfidence: 0.5,
    pinchActivationRatio: 0.28,
    pinchReleaseRatio: 0.42,
    pinchActivationDurationMilliseconds: 70,
    pinchReleaseDurationMilliseconds: 70,
    trackingLossTimeoutMilliseconds: 220,
    creationHoldDurationMilliseconds: 110,
    minimumVectorLength: 28,
    maximumVectorLength: 260,
    strengthPerPixel: 1,
    maximumFieldStrength: 260,
    influenceRadius: 300,
    endpointHitRadius: 16,
    originHitRadius: 14,
    shaftHitTolerance: 11,
    handDragSmoothing: 0.65,
    maximumVectorCount: 12,
    minimumRadialRadius: 36,
    maximumRadialRadius: 320,
    radialInitialStrength: 120,
    radialMaximumStrength: 260,
    radialRegularizationRadius: 12,
  },
} as const satisfies AppConfiguration;
