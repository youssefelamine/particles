export interface CanvasDimensions {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly devicePixelRatio: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface CoverTransform {
  readonly scale: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export interface Point2 {
  readonly x: number;
  readonly y: number;
}

export function calculateCanvasDimensions(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
  maximumDevicePixelRatio: number,
): CanvasDimensions {
  const safeWidth = Math.max(1, cssWidth);
  const safeHeight = Math.max(1, cssHeight);
  const safeRatio = Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1;
  const ratio = Math.min(Math.max(1, safeRatio), Math.max(1, maximumDevicePixelRatio));

  return {
    cssWidth: safeWidth,
    cssHeight: safeHeight,
    pixelWidth: Math.round(safeWidth * ratio),
    pixelHeight: Math.round(safeHeight * ratio),
    devicePixelRatio: ratio,
  };
}

export function calculateCoverTransform(sourceSize: Size, displaySize: Size): CoverTransform {
  if (
    sourceSize.width <= 0 ||
    sourceSize.height <= 0 ||
    displaySize.width <= 0 ||
    displaySize.height <= 0
  ) {
    throw new RangeError('Source and display dimensions must be positive.');
  }

  const scale = Math.max(
    displaySize.width / sourceSize.width,
    displaySize.height / sourceSize.height,
  );
  const renderedWidth = sourceSize.width * scale;
  const renderedHeight = sourceSize.height * scale;

  return {
    scale,
    offsetX: (displaySize.width - renderedWidth) / 2,
    offsetY: (displaySize.height - renderedHeight) / 2,
  };
}

/**
 * Converts normalized, unmirrored camera coordinates into the same mirrored,
 * cover-cropped CSS pixel space used by the displayed video and simulation.
 */
export function cameraPointToDisplay(point: Point2, sourceSize: Size, displaySize: Size): Point2 {
  return videoPointToDisplay(
    normalizedCameraPointToVideo(point, sourceSize),
    sourceSize,
    displaySize,
    true,
  );
}

export function normalizedCameraPointToVideo(point: Point2, videoSize: Size): Point2 {
  if (videoSize.width <= 0 || videoSize.height <= 0) {
    throw new RangeError('Video dimensions must be positive.');
  }

  return {
    x: point.x * videoSize.width,
    y: point.y * videoSize.height,
  };
}

export function videoPointToDisplay(
  point: Point2,
  sourceSize: Size,
  displaySize: Size,
  mirrored: boolean,
): Point2 {
  const transform = calculateCoverTransform(sourceSize, displaySize);
  const sourceX = mirrored ? sourceSize.width - point.x : point.x;

  return {
    x: transform.offsetX + sourceX * transform.scale,
    y: transform.offsetY + point.y * transform.scale,
  };
}
