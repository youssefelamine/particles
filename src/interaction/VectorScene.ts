import {
  directionAngleDegrees,
  directionFromAngleDegrees,
  type DirectionalField,
  type MathematicalField,
  type MutableVector2,
  type RadialField,
  type RotationDirection,
  type Vector2,
  VectorFieldEngine,
  type VortexField,
} from '../vector-field/DirectionalField';

export type FieldObjectType = 'directional' | 'vortex' | 'attractor' | 'repulsor';

interface BaseFieldObject {
  readonly id: string;
  readonly type: FieldObjectType;
  readonly field: MathematicalField;
}

export interface InteractiveVector extends BaseFieldObject {
  readonly type: 'directional';
  readonly origin: MutableVector2;
  readonly endpoint: MutableVector2;
  readonly field: DirectionalField;
}

interface BaseInteractiveRadialField extends BaseFieldObject {
  readonly center: MutableVector2;
  readonly radiusHandle: MutableVector2;
}

export interface InteractiveVortexField extends BaseInteractiveRadialField {
  readonly type: 'vortex';
  readonly field: VortexField;
}

export interface InteractiveSignedRadialField extends BaseInteractiveRadialField {
  readonly type: 'attractor' | 'repulsor';
  readonly field: RadialField;
}

export type InteractiveRadialField = InteractiveVortexField | InteractiveSignedRadialField;

export type InteractiveFieldObject = InteractiveVector | InteractiveRadialField;

export interface FieldPreview {
  readonly type: FieldObjectType;
  readonly origin: Vector2;
  readonly endpoint: Vector2;
  readonly magnitude: number;
}

export type VectorPreview = FieldPreview;

export interface VectorSceneConfiguration {
  readonly minimumVectorLength: number;
  readonly maximumVectorLength: number;
  readonly strengthPerPixel: number;
  readonly maximumFieldStrength: number;
  readonly influenceRadius: number;
  readonly maximumVectorCount: number;
  readonly minimumRadialRadius?: number;
  readonly maximumRadialRadius?: number;
  readonly radialInitialStrength?: number;
  readonly radialMaximumStrength?: number;
  readonly radialRegularizationRadius?: number;
}

export interface VectorSceneViewState {
  readonly vectorCount: number;
  readonly fieldCount: number;
  readonly selectedVectorId: string | null;
  readonly selectedType: FieldObjectType | null;
  readonly selectedMagnitude: number | null;
  readonly selectedAngleDegrees: number | null;
  readonly selectedRadius: number | null;
  readonly selectedRotation: RotationDirection | null;
}

/** Authoritative editable geometry synchronized with the mathematical engine. */
export class VectorScene {
  private readonly objectList: InteractiveFieldObject[] = [];
  private readonly vectorList: InteractiveVector[] = [];
  private readonly objectsById = new Map<string, InteractiveFieldObject>();
  private nextIdentifier = 1;
  private selectedId: string | null = null;
  private currentPreview: FieldPreview | null = null;
  private viewportWidth = 1;
  private viewportHeight = 1;
  private hasViewport = false;
  private revisionValue = 0;

  public constructor(
    private readonly fieldEngine: VectorFieldEngine,
    private readonly config: VectorSceneConfiguration,
  ) {}

  public get objects(): readonly InteractiveFieldObject[] {
    return this.objectList;
  }

  public get revision(): number {
    return this.revisionValue;
  }

  public get vectors(): readonly InteractiveVector[] {
    return this.vectorList;
  }

  public get preview(): FieldPreview | null {
    return this.currentPreview;
  }

  public get selectedVectorId(): string | null {
    return this.selectedId;
  }

  public get selectedObject(): InteractiveFieldObject | null {
    return this.selectedId === null ? null : (this.objectsById.get(this.selectedId) ?? null);
  }

  public get selectedVector(): InteractiveVector | null {
    const selected = this.selectedObject;
    return selected?.type === 'directional' ? selected : null;
  }

  public get viewState(): VectorSceneViewState {
    const selected = this.selectedObject;
    return {
      vectorCount: this.vectorList.length,
      fieldCount: this.objectList.length,
      selectedVectorId: this.selectedId,
      selectedType: selected?.type ?? null,
      selectedMagnitude: selected === null ? null : fieldStrength(selected.field),
      selectedAngleDegrees:
        selected?.type === 'directional' ? directionAngleDegrees(selected.field.direction) : null,
      selectedRadius:
        selected === null || selected.type === 'directional' ? null : radiusOf(selected),
      selectedRotation: selected?.type === 'vortex' ? selected.field.rotation : null,
    };
  }

  public getVector(id: string): InteractiveVector | undefined {
    const object = this.objectsById.get(id);
    return object?.type === 'directional' ? object : undefined;
  }

  public getObject(id: string): InteractiveFieldObject | undefined {
    return this.objectsById.get(id);
  }

  public select(id: string | null): void {
    this.selectedId = id !== null && this.objectsById.has(id) ? id : null;
  }

  public setPreview(
    origin: Vector2,
    endpoint: Vector2,
    type: FieldObjectType = 'directional',
  ): void {
    if (!isFinitePoint(origin) || !isFinitePoint(endpoint)) {
      return;
    }
    const maximum = type === 'directional' ? this.config.maximumVectorLength : this.maximumRadius;
    const geometry = constrainedGeometry(origin, endpoint, 0, maximum);
    this.currentPreview = {
      type,
      origin: geometry.origin,
      endpoint: geometry.endpoint,
      magnitude:
        type === 'directional'
          ? this.strengthFromLength(geometry.length)
          : this.initialRadialStrength,
    };
  }

  public clearPreview(): void {
    this.currentPreview = null;
  }

  public create(origin: Vector2, endpoint: Vector2): InteractiveVector | null {
    const object = this.createObject('directional', origin, endpoint);
    return object?.type === 'directional' ? object : null;
  }

  public createObject(
    type: FieldObjectType,
    origin: Vector2,
    endpoint: Vector2,
  ): InteractiveFieldObject | null {
    if (
      this.objectList.length >= this.config.maximumVectorCount ||
      !isFinitePoint(origin) ||
      !isFinitePoint(endpoint)
    ) {
      return null;
    }
    return type === 'directional'
      ? this.createDirectional(origin, endpoint)
      : this.createRadial(type, origin, endpoint);
  }

  public remove(id: string): boolean {
    const object = this.objectsById.get(id);
    if (object === undefined) {
      return false;
    }
    this.objectsById.delete(id);
    this.fieldEngine.removeField(id);
    removeFromArray(this.objectList, object);
    if (object.type === 'directional') {
      removeFromArray(this.vectorList, object);
    }
    if (this.selectedId === id) {
      this.selectedId = null;
    }
    this.markChanged();
    return true;
  }

  public deleteSelected(): boolean {
    return this.selectedId !== null && this.remove(this.selectedId);
  }

  public clear(): void {
    const hadObjects = this.objectList.length > 0;
    for (const object of this.objectList) {
      this.fieldEngine.removeField(object.id);
    }
    this.objectList.length = 0;
    this.vectorList.length = 0;
    this.objectsById.clear();
    this.selectedId = null;
    this.currentPreview = null;
    if (hadObjects) {
      this.markChanged();
    }
  }

  public updateEndpoint(id: string, endpoint: Vector2): void {
    this.updateHandle(id, endpoint);
  }

  public updateHandle(id: string, endpoint: Vector2): void {
    const object = this.objectsById.get(id);
    if (object === undefined || !isFinitePoint(endpoint)) {
      return;
    }
    if (object.type === 'directional') {
      const geometry = constrainedGeometry(
        object.origin,
        endpoint,
        this.config.minimumVectorLength,
        this.config.maximumVectorLength,
        object.field.direction,
      );
      copyPoint(object.endpoint, geometry.endpoint);
      copyPoint(object.field.direction, geometry.direction);
      object.field.magnitude = this.strengthFromLength(geometry.length);
      this.markChanged();
      return;
    }
    const geometry = constrainedGeometry(
      object.center,
      endpoint,
      this.minimumRadius,
      this.maximumRadius,
      { x: 1, y: 0 },
    );
    copyPoint(object.radiusHandle, geometry.endpoint);
    object.field.influenceRadius = geometry.length;
    this.markChanged();
  }

  public moveOrigin(id: string, origin: Vector2): void {
    this.moveObject(id, origin);
  }

  public moveObject(id: string, position: Vector2): void {
    const object = this.objectsById.get(id);
    if (object === undefined || !isFinitePoint(position)) {
      return;
    }
    const current = object.type === 'directional' ? object.origin : object.center;
    const handle = object.type === 'directional' ? object.endpoint : object.radiusHandle;
    const deltaX = position.x - current.x;
    const deltaY = position.y - current.y;
    copyPoint(current, position);
    handle.x += deltaX;
    handle.y += deltaY;
    this.markChanged();
  }

  public rotateSelected(deltaDegrees: number): void {
    const object = this.selectedObject;
    if (object?.type === 'directional') {
      const angle = (directionAngleDegrees(object.field.direction) ?? 0) + deltaDegrees;
      const direction = directionFromAngleDegrees(angle);
      const length = this.lengthForStrength(object.field.magnitude);
      this.updateHandle(object.id, {
        x: object.origin.x + direction.x * length,
        y: object.origin.y + direction.y * length,
      });
    } else if (object?.type === 'vortex') {
      object.field.rotation = deltaDegrees >= 0 ? 'counterclockwise' : 'clockwise';
      this.markChanged();
    }
  }

  public toggleSelectedVortexRotation(): void {
    const object = this.selectedObject;
    if (object?.type === 'vortex') {
      object.field.rotation =
        object.field.rotation === 'clockwise' ? 'counterclockwise' : 'clockwise';
      this.markChanged();
    }
  }

  public adjustSelectedMagnitude(deltaStrength: number): void {
    const object = this.selectedObject;
    if (object === null) {
      return;
    }
    if (object.type === 'directional') {
      const direction = directionFromAngleDegrees(
        directionAngleDegrees(object.field.direction) ?? 0,
      );
      const strength = clamp(
        object.field.magnitude + deltaStrength,
        this.config.minimumVectorLength * this.config.strengthPerPixel,
        this.config.maximumFieldStrength,
      );
      const length = clamp(
        this.lengthForStrength(strength),
        this.config.minimumVectorLength,
        this.config.maximumVectorLength,
      );
      this.updateHandle(object.id, {
        x: object.origin.x + direction.x * length,
        y: object.origin.y + direction.y * length,
      });
    } else {
      object.field.strength = clamp(
        object.field.strength + deltaStrength,
        0,
        this.maximumRadialStrength,
      );
      this.markChanged();
    }
  }

  public loadDemo(
    originRatioX: number,
    originRatioY: number,
    angleDegrees: number,
    magnitude: number,
  ): void {
    const direction = directionFromAngleDegrees(angleDegrees);
    const length = clamp(
      this.lengthForStrength(magnitude),
      this.config.minimumVectorLength,
      this.config.maximumVectorLength,
    );
    const origin = {
      x: this.viewportWidth * originRatioX,
      y: this.viewportHeight * originRatioY,
    };
    this.create(origin, {
      x: origin.x + direction.x * length,
      y: origin.y + direction.y * length,
    });
  }

  public setViewport(width: number, height: number): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return;
    }
    if (this.hasViewport) {
      const scaleX = width / this.viewportWidth;
      const scaleY = height / this.viewportHeight;
      if (this.currentPreview !== null) {
        this.setPreview(
          scalePoint(this.currentPreview.origin, scaleX, scaleY),
          scalePoint(this.currentPreview.endpoint, scaleX, scaleY),
          this.currentPreview.type,
        );
      }
      for (const object of this.objectList) {
        const origin = object.type === 'directional' ? object.origin : object.center;
        const handle = object.type === 'directional' ? object.endpoint : object.radiusHandle;
        copyPoint(origin, scalePoint(origin, scaleX, scaleY));
        copyPoint(handle, scalePoint(handle, scaleX, scaleY));
        this.updateHandle(object.id, handle);
      }
    }
    this.viewportWidth = width;
    this.viewportHeight = height;
    this.hasViewport = true;
  }

  private createDirectional(origin: Vector2, endpoint: Vector2): InteractiveVector | null {
    const geometry = constrainedGeometry(origin, endpoint, 0, this.config.maximumVectorLength);
    if (geometry.length < this.config.minimumVectorLength) {
      return null;
    }
    const id = this.nextId('vector');
    const field: DirectionalField = {
      id,
      type: 'directional',
      origin: { ...geometry.origin },
      direction: { ...geometry.direction },
      magnitude: this.strengthFromLength(geometry.length),
      influenceRadius: this.config.influenceRadius,
    };
    const object: InteractiveVector = {
      id,
      type: 'directional',
      origin: field.origin,
      endpoint: { ...geometry.endpoint },
      field,
    };
    this.vectorList.push(object);
    this.register(object);
    return object;
  }

  private createRadial(
    type: Exclude<FieldObjectType, 'directional'>,
    center: Vector2,
    radiusPoint: Vector2,
  ): InteractiveRadialField | null {
    const geometry = constrainedGeometry(center, radiusPoint, 0, this.maximumRadius);
    if (geometry.length < this.minimumRadius) {
      return null;
    }
    const id = this.nextId(type);
    const common = {
      id,
      center: { ...geometry.origin },
      strength: this.initialRadialStrength,
      influenceRadius: geometry.length,
      regularizationRadius: this.regularizationRadius,
    };
    const object: InteractiveRadialField =
      type === 'vortex'
        ? {
            id,
            type,
            center: common.center,
            radiusHandle: { ...geometry.endpoint },
            field: { ...common, type, rotation: 'counterclockwise' },
          }
        : {
            id,
            type,
            center: common.center,
            radiusHandle: { ...geometry.endpoint },
            field: { ...common, type },
          };
    this.register(object);
    return object;
  }

  private register(object: InteractiveFieldObject): void {
    this.objectList.push(object);
    this.objectsById.set(object.id, object);
    this.fieldEngine.addField(object.field);
    this.selectedId = object.id;
    this.markChanged();
  }

  private nextId(prefix: string): string {
    const id = `${prefix}-${this.nextIdentifier}`;
    this.nextIdentifier += 1;
    return id;
  }

  private strengthFromLength(length: number): number {
    return clamp(length * this.config.strengthPerPixel, 0, this.config.maximumFieldStrength);
  }

  private lengthForStrength(strength: number): number {
    return this.config.strengthPerPixel > 0 ? strength / this.config.strengthPerPixel : 0;
  }

  private get minimumRadius(): number {
    return this.config.minimumRadialRadius ?? 36;
  }

  private get maximumRadius(): number {
    return this.config.maximumRadialRadius ?? 320;
  }

  private get initialRadialStrength(): number {
    return this.config.radialInitialStrength ?? 120;
  }

  private get maximumRadialStrength(): number {
    return this.config.radialMaximumStrength ?? 260;
  }

  private get regularizationRadius(): number {
    return this.config.radialRegularizationRadius ?? 12;
  }

  private markChanged(): void {
    this.revisionValue += 1;
  }
}

function constrainedGeometry(
  origin: Vector2,
  endpoint: Vector2,
  minimumLength: number,
  maximumLength: number,
  fallbackDirection: Vector2 = { x: 1, y: 0 },
): { origin: Vector2; endpoint: Vector2; direction: Vector2; length: number } {
  let deltaX = endpoint.x - origin.x;
  let deltaY = endpoint.y - origin.y;
  let length = Math.hypot(deltaX, deltaY);
  if (!Number.isFinite(length)) {
    return { origin: { ...origin }, endpoint: { ...origin }, direction: { x: 0, y: 0 }, length: 0 };
  }
  if (length === 0) {
    const fallbackLength = Math.hypot(fallbackDirection.x, fallbackDirection.y) || 1;
    deltaX = fallbackDirection.x / fallbackLength;
    deltaY = fallbackDirection.y / fallbackLength;
  } else {
    deltaX /= length;
    deltaY /= length;
  }
  length = clamp(length, minimumLength, maximumLength);
  const constrainedEndpoint = { x: origin.x + deltaX * length, y: origin.y + deltaY * length };
  return {
    origin: { ...origin },
    endpoint: constrainedEndpoint,
    direction: { x: constrainedEndpoint.x - origin.x, y: constrainedEndpoint.y - origin.y },
    length,
  };
}

function fieldStrength(field: MathematicalField): number {
  return field.type === 'directional' ? field.magnitude : field.strength;
}

function radiusOf(object: InteractiveRadialField): number {
  return Math.hypot(
    object.radiusHandle.x - object.center.x,
    object.radiusHandle.y - object.center.y,
  );
}

function removeFromArray<T>(values: T[], value: T): void {
  const index = values.indexOf(value);
  if (index >= 0) {
    values.splice(index, 1);
  }
}

function copyPoint(target: MutableVector2, source: Vector2): void {
  target.x = source.x;
  target.y = source.y;
}

function scalePoint(point: Vector2, scaleX: number, scaleY: number): Vector2 {
  return { x: point.x * scaleX, y: point.y * scaleY };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function isFinitePoint(point: Vector2): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}
