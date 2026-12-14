import { cameraPointToDisplay, type Point2, type Size } from './displayMetrics';
import type {
  HandTrackingSnapshot,
  TrackedHand,
  TrackingLandmark,
} from '../vision/HandTrackingTypes';

export interface HandTrackingRenderStyle {
  readonly color: string;
  readonly indexMarkerRadius: number;
  readonly thumbMarkerRadius: number;
  readonly debugLandmarkRadius: number;
}

const HAND_CONNECTIONS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
];

export function renderHandTracking(
  context: CanvasRenderingContext2D,
  snapshot: HandTrackingSnapshot,
  displaySize: Size,
  style: HandTrackingRenderStyle,
): void {
  renderStatus(context, snapshot, displaySize.width);

  const hand = snapshot.hands[0];
  const videoSize = snapshot.videoSize;
  if (hand === undefined || videoSize === null) {
    return;
  }

  if (snapshot.debugVisible) {
    renderDebugHand(context, hand, videoSize, displaySize, style);
  }

  const indexPoint = mapLandmark(hand.keyPoints.indexTip.smoothed, videoSize, displaySize);
  const thumbPoint = mapLandmark(hand.keyPoints.thumbTip.smoothed, videoSize, displaySize);
  renderMarker(context, indexPoint, style.indexMarkerRadius, style.color, 1);
  renderMarker(context, thumbPoint, style.thumbMarkerRadius, style.color, 0.62);
}

function renderDebugHand(
  context: CanvasRenderingContext2D,
  hand: TrackedHand,
  videoSize: Size,
  displaySize: Size,
  style: HandTrackingRenderStyle,
): void {
  const displayLandmarks = hand.rawLandmarks.map((landmark) =>
    mapLandmark(landmark, videoSize, displaySize),
  );

  context.save();
  context.beginPath();
  for (const [fromIndex, toIndex] of HAND_CONNECTIONS) {
    const from = displayLandmarks[fromIndex];
    const to = displayLandmarks[toIndex];
    if (from === undefined || to === undefined) {
      continue;
    }
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
  }
  context.strokeStyle = 'rgb(20 30 28 / 58%)';
  context.lineWidth = 2;
  context.stroke();
  context.strokeStyle = withAlpha(style.color, 0.72);
  context.lineWidth = 0.75;
  context.stroke();

  context.font = '500 8px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.textBaseline = 'middle';
  for (let index = 0; index < displayLandmarks.length; index += 1) {
    const point = displayLandmarks[index];
    if (point === undefined) {
      continue;
    }
    context.beginPath();
    context.arc(point.x, point.y, style.debugLandmarkRadius, 0, Math.PI * 2);
    context.fillStyle = style.color;
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = 'rgb(18 24 22 / 70%)';
    context.strokeText(String(index), point.x + 4, point.y - 4);
    context.fillStyle = '#ffffff';
    context.fillText(String(index), point.x + 4, point.y - 4);
  }

  const rawIndex = mapLandmark(hand.keyPoints.indexTip.raw, videoSize, displaySize);
  const smoothedIndex = mapLandmark(hand.keyPoints.indexTip.smoothed, videoSize, displaySize);
  context.beginPath();
  context.moveTo(rawIndex.x - 4, rawIndex.y);
  context.lineTo(rawIndex.x + 4, rawIndex.y);
  context.moveTo(rawIndex.x, rawIndex.y - 4);
  context.lineTo(rawIndex.x, rawIndex.y + 4);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 1;
  context.stroke();
  context.beginPath();
  context.moveTo(rawIndex.x, rawIndex.y);
  context.lineTo(smoothedIndex.x, smoothedIndex.y);
  context.strokeStyle = withAlpha(style.color, 0.8);
  context.setLineDash([2, 2]);
  context.stroke();
  context.restore();
}

function renderMarker(
  context: CanvasRenderingContext2D,
  point: Point2,
  radius: number,
  color: string,
  opacity: number,
): void {
  context.save();
  context.globalAlpha = opacity;
  context.beginPath();
  context.arc(point.x, point.y, radius + 1, 0, Math.PI * 2);
  context.fillStyle = 'rgb(20 26 24 / 72%)';
  context.fill();
  context.beginPath();
  context.arc(point.x, point.y, radius, 0, Math.PI * 2);
  context.fillStyle = '#ffffff';
  context.fill();
  context.strokeStyle = color;
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function renderStatus(
  context: CanvasRenderingContext2D,
  snapshot: HandTrackingSnapshot,
  viewportWidth: number,
): void {
  const metrics = snapshot.debugVisible
    ? ` · ${snapshot.metrics.updatesPerSecond.toFixed(1)} Hz · ${snapshot.metrics.averageInferenceMilliseconds.toFixed(1)} ms`
    : '';
  const label = `hand: ${statusLabel(snapshot.status)}${metrics}`;

  context.save();
  context.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.textAlign = 'right';
  context.textBaseline = 'top';
  context.lineWidth = 3;
  context.strokeStyle = 'rgb(20 24 22 / 72%)';
  context.fillStyle = snapshot.status === 'detected' ? '#dffbf6' : '#ffffff';
  context.strokeText(label, viewportWidth - 16, 34);
  context.fillText(label, viewportWidth - 16, 34);
  context.restore();
}

function mapLandmark(landmark: TrackingLandmark, videoSize: Size, displaySize: Size): Point2 {
  return cameraPointToDisplay(landmark, videoSize, displaySize);
}

function statusLabel(status: HandTrackingSnapshot['status']): string {
  switch (status) {
    case 'initialization-failed':
      return 'model error';
    case 'inference-failed':
      return 'inference error';
    case 'temporarily-missing':
      return 'not detected';
    default:
      return status;
  }
}

function withAlpha(hexColor: string, alpha: number): string {
  const red = Number.parseInt(hexColor.slice(1, 3), 16);
  const green = Number.parseInt(hexColor.slice(3, 5), 16);
  const blue = Number.parseInt(hexColor.slice(5, 7), 16);
  return `rgb(${red} ${green} ${blue} / ${alpha})`;
}
