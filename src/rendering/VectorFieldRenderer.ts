import {
  directionAngleDegrees,
  normalizeDirection,
  type DirectionalField,
} from '../vector-field/DirectionalField';
import type {
  InteractiveFieldObject,
  InteractiveRadialField,
  InteractiveVector,
  VectorPreview,
} from '../interaction/VectorScene';

export interface VectorFieldRenderStyle {
  readonly arrowLength: number;
  readonly arrowheadLength: number;
  readonly color: string;
  readonly vortexColor?: string;
  readonly attractorColor?: string;
  readonly repulsorColor?: string;
}

export interface InteractiveVectorRenderOptions {
  readonly selected: boolean;
}

export function renderDirectionalField(
  context: CanvasRenderingContext2D,
  field: DirectionalField,
  style: VectorFieldRenderStyle,
): void {
  const direction = normalizeDirection(field.direction);
  const hasDirection = direction.x !== 0 || direction.y !== 0;

  context.save();
  renderInfluenceRadius(context, field, style.color);
  renderOrigin(context, field, style.color);

  if (hasDirection) {
    renderArrow(context, field, direction, style);
    renderLabel(context, field, direction, style);
  } else {
    renderDegenerateLabel(context, field, style.color);
  }
  context.restore();
}

export function renderInteractiveVector(
  context: CanvasRenderingContext2D,
  vector: InteractiveVector,
  style: VectorFieldRenderStyle,
  options: InteractiveVectorRenderOptions,
): void {
  const arrowLength = Math.hypot(
    vector.endpoint.x - vector.origin.x,
    vector.endpoint.y - vector.origin.y,
  );
  const geometryStyle = { ...style, arrowLength };
  const direction = normalizeDirection(vector.field.direction);

  context.save();
  if (options.selected) {
    renderInfluenceRadius(context, vector.field, style.color);
  }
  renderOrigin(context, vector.field, style.color);
  if (direction.x !== 0 || direction.y !== 0) {
    renderArrow(context, vector.field, direction, geometryStyle);
    if (options.selected) {
      renderLabel(context, vector.field, direction, geometryStyle);
    }
  }
  if (options.selected) {
    renderSelectionHandle(context, vector.endpoint.x, vector.endpoint.y, style.color);
  }
  context.restore();
}

export function renderFieldObject(
  context: CanvasRenderingContext2D,
  object: InteractiveFieldObject,
  style: VectorFieldRenderStyle,
  options: InteractiveVectorRenderOptions,
): void {
  if (object.type === 'directional') {
    renderInteractiveVector(context, object, style, options);
    return;
  }
  renderRadialField(context, object, style, options.selected);
}

export function renderVectorPreview(
  context: CanvasRenderingContext2D,
  preview: VectorPreview,
  style: VectorFieldRenderStyle,
): void {
  const deltaX = preview.endpoint.x - preview.origin.x;
  const deltaY = preview.endpoint.y - preview.origin.y;
  const length = Math.hypot(deltaX, deltaY);
  if (preview.type !== 'directional') {
    renderRadialPreview(context, preview, style, length);
    return;
  }
  context.save();
  context.strokeStyle = withAlpha(style.color, 0.72);
  context.fillStyle = withAlpha(style.color, 0.72);
  context.lineWidth = 1.1;
  context.setLineDash([5, 4]);
  context.beginPath();
  context.moveTo(preview.origin.x, preview.origin.y);
  context.lineTo(preview.endpoint.x, preview.endpoint.y);
  if (length > 1) {
    const directionX = deltaX / length;
    const directionY = deltaY / length;
    const perpendicularX = -directionY;
    const perpendicularY = directionX;
    const baseX = preview.endpoint.x - directionX * style.arrowheadLength;
    const baseY = preview.endpoint.y - directionY * style.arrowheadLength;
    const halfWidth = style.arrowheadLength * 0.45;
    context.moveTo(preview.endpoint.x, preview.endpoint.y);
    context.lineTo(baseX + perpendicularX * halfWidth, baseY + perpendicularY * halfWidth);
    context.moveTo(preview.endpoint.x, preview.endpoint.y);
    context.lineTo(baseX - perpendicularX * halfWidth, baseY - perpendicularY * halfWidth);
  }
  context.stroke();
  context.setLineDash([]);
  context.beginPath();
  context.arc(preview.origin.x, preview.origin.y, 3, 0, Math.PI * 2);
  context.fill();
  if (length > 1) {
    const angle = directionAngleDegrees({ x: deltaX, y: deltaY }) ?? 0;
    context.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.fillText(
      `A ${preview.magnitude.toFixed(0)} px/s² · θ ${angle.toFixed(0)}°`,
      preview.endpoint.x + 8,
      preview.endpoint.y + 8,
    );
  }
  context.restore();
}

function renderRadialField(
  context: CanvasRenderingContext2D,
  object: InteractiveRadialField,
  style: VectorFieldRenderStyle,
  selected: boolean,
): void {
  const radius = object.field.influenceRadius;
  const color = colorForType(object.type, style);
  context.save();
  context.strokeStyle = withAlpha(color, selected ? 0.82 : 0.58);
  context.fillStyle = color;
  context.lineWidth = selected ? 1.3 : 0.9;
  context.setLineDash([4, 6]);
  context.beginPath();
  context.arc(object.center.x, object.center.y, radius, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  renderCenterMark(context, object.center.x, object.center.y, color);
  renderDirectionIndicators(context, object, color);
  if (selected) {
    renderSelectionHandle(context, object.radiusHandle.x, object.radiusHandle.y, color);
    const rotation = object.type === 'vortex' ? ` · ${object.field.rotation}` : '';
    context.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    context.lineWidth = 3;
    context.strokeStyle = 'rgb(20 24 22 / 76%)';
    context.fillStyle = '#e4fffa';
    const label = `${object.type} · A ${object.field.strength.toFixed(0)} px/s² · R ${radius.toFixed(0)} px${rotation}`;
    context.strokeText(label, object.radiusHandle.x + 10, object.radiusHandle.y + 10);
    context.fillText(label, object.radiusHandle.x + 10, object.radiusHandle.y + 10);
  }
  context.restore();
}

function renderDirectionIndicators(
  context: CanvasRenderingContext2D,
  object: InteractiveRadialField,
  color: string,
): void {
  const indicatorRadius = object.field.influenceRadius * 0.62;
  const arrowLength = Math.min(12, object.field.influenceRadius * 0.12);
  context.strokeStyle = withAlpha(color, 0.86);
  context.lineWidth = 1.1;
  for (let index = 0; index < 4; index += 1) {
    const angle = (index * Math.PI) / 2;
    const radialX = Math.cos(angle);
    const radialY = Math.sin(angle);
    let directionX = radialX;
    let directionY = radialY;
    if (object.type === 'attractor') {
      directionX *= -1;
      directionY *= -1;
    } else if (object.type === 'vortex') {
      const sign = object.field.rotation === 'counterclockwise' ? 1 : -1;
      directionX = sign * radialY;
      directionY = -sign * radialX;
    }
    const startX = object.center.x + radialX * indicatorRadius;
    const startY = object.center.y + radialY * indicatorRadius;
    drawSmallArrow(context, startX, startY, directionX, directionY, arrowLength);
  }
}

function drawSmallArrow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  directionX: number,
  directionY: number,
  length: number,
): void {
  const endX = x + directionX * length;
  const endY = y + directionY * length;
  const perpendicularX = -directionY;
  const perpendicularY = directionX;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(endX, endY);
  context.lineTo(
    endX - directionX * 4 + perpendicularX * 2,
    endY - directionY * 4 + perpendicularY * 2,
  );
  context.moveTo(endX, endY);
  context.lineTo(
    endX - directionX * 4 - perpendicularX * 2,
    endY - directionY * 4 - perpendicularY * 2,
  );
  context.stroke();
}

function renderCenterMark(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  context.beginPath();
  context.arc(x, y, 4, 0, Math.PI * 2);
  context.fillStyle = 'rgb(18 27 25 / 72%)';
  context.fill();
  context.beginPath();
  context.arc(x, y, 2.5, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

function renderRadialPreview(
  context: CanvasRenderingContext2D,
  preview: VectorPreview,
  style: VectorFieldRenderStyle,
  radius: number,
): void {
  const color = colorForType(preview.type, style);
  context.save();
  context.strokeStyle = withAlpha(color, 0.68);
  context.fillStyle = withAlpha(color, 0.78);
  context.setLineDash([5, 4]);
  context.lineWidth = 1;
  context.beginPath();
  context.arc(preview.origin.x, preview.origin.y, radius, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);
  renderCenterMark(context, preview.origin.x, preview.origin.y, color);
  context.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillText(
    `${preview.type} · A ${preview.magnitude.toFixed(0)} px/s² · R ${radius.toFixed(0)} px`,
    preview.endpoint.x + 8,
    preview.endpoint.y + 8,
  );
  context.restore();
}

function colorForType(type: VectorPreview['type'], style: VectorFieldRenderStyle): string {
  switch (type) {
    case 'vortex':
      return style.vortexColor ?? style.color;
    case 'attractor':
      return style.attractorColor ?? style.color;
    case 'repulsor':
      return style.repulsorColor ?? style.color;
    case 'directional':
      return style.color;
  }
}

function renderInfluenceRadius(
  context: CanvasRenderingContext2D,
  field: DirectionalField,
  color: string,
): void {
  if (!Number.isFinite(field.influenceRadius) || field.influenceRadius <= 0) {
    return;
  }

  context.beginPath();
  context.arc(field.origin.x, field.origin.y, field.influenceRadius, 0, Math.PI * 2);
  context.setLineDash([4, 6]);
  context.strokeStyle = 'rgb(19 35 33 / 34%)';
  context.lineWidth = 2.4;
  context.stroke();
  context.strokeStyle = withAlpha(color, 0.52);
  context.lineWidth = 0.8;
  context.stroke();
  context.setLineDash([]);
}

function renderOrigin(
  context: CanvasRenderingContext2D,
  field: DirectionalField,
  color: string,
): void {
  context.beginPath();
  context.arc(field.origin.x, field.origin.y, 4, 0, Math.PI * 2);
  context.fillStyle = 'rgb(18 27 25 / 72%)';
  context.fill();
  context.beginPath();
  context.arc(field.origin.x, field.origin.y, 2.5, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

function renderSelectionHandle(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
): void {
  context.beginPath();
  context.arc(x, y, 5, 0, Math.PI * 2);
  context.fillStyle = 'rgb(18 27 25 / 72%)';
  context.fill();
  context.beginPath();
  context.arc(x, y, 3, 0, Math.PI * 2);
  context.fillStyle = color;
  context.fill();
}

function renderArrow(
  context: CanvasRenderingContext2D,
  field: DirectionalField,
  direction: Readonly<{ x: number; y: number }>,
  style: VectorFieldRenderStyle,
): void {
  const endX = field.origin.x + direction.x * style.arrowLength;
  const endY = field.origin.y + direction.y * style.arrowLength;
  const perpendicularX = -direction.y;
  const perpendicularY = direction.x;
  const headBaseX = endX - direction.x * style.arrowheadLength;
  const headBaseY = endY - direction.y * style.arrowheadLength;
  const halfHeadWidth = style.arrowheadLength * 0.45;

  context.beginPath();
  context.moveTo(field.origin.x, field.origin.y);
  context.lineTo(endX, endY);
  context.moveTo(endX, endY);
  context.lineTo(
    headBaseX + perpendicularX * halfHeadWidth,
    headBaseY + perpendicularY * halfHeadWidth,
  );
  context.moveTo(endX, endY);
  context.lineTo(
    headBaseX - perpendicularX * halfHeadWidth,
    headBaseY - perpendicularY * halfHeadWidth,
  );
  context.strokeStyle = 'rgb(18 27 25 / 70%)';
  context.lineWidth = 3.2;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke();
  context.strokeStyle = style.color;
  context.lineWidth = 1.4;
  context.stroke();
}

function renderLabel(
  context: CanvasRenderingContext2D,
  field: DirectionalField,
  direction: Readonly<{ x: number; y: number }>,
  style: VectorFieldRenderStyle,
): void {
  const angle = directionAngleDegrees(field.direction) ?? 0;
  const accelerationX = direction.x * field.magnitude;
  const accelerationY = direction.y * field.magnitude;
  const labelX = field.origin.x + direction.x * (style.arrowLength + 14);
  const labelY = field.origin.y + direction.y * (style.arrowLength + 14);
  const lines = [
    `A = ${field.magnitude.toFixed(0)} px/s²`,
    `θ = ${angle.toFixed(0)}°`,
    `(${accelerationX.toFixed(0)}, ${accelerationY.toFixed(0)}) px/s²`,
  ];

  context.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.textBaseline = 'top';
  context.textAlign = direction.x < -0.25 ? 'right' : 'left';
  context.lineWidth = 3;
  context.strokeStyle = 'rgb(20 24 22 / 76%)';
  context.fillStyle = '#e4fffa';

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line === undefined) {
      continue;
    }
    const y = labelY + index * 14;
    context.strokeText(line, labelX, y);
    context.fillText(line, labelX, y);
  }
}

function renderDegenerateLabel(
  context: CanvasRenderingContext2D,
  field: DirectionalField,
  color: string,
): void {
  context.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  context.fillStyle = color;
  context.fillText('undefined direction', field.origin.x + 10, field.origin.y + 10);
}

function withAlpha(hexColor: string, alpha: number): string {
  const red = Number.parseInt(hexColor.slice(1, 3), 16);
  const green = Number.parseInt(hexColor.slice(3, 5), 16);
  const blue = Number.parseInt(hexColor.slice(5, 7), 16);
  return `rgb(${red} ${green} ${blue} / ${alpha})`;
}
