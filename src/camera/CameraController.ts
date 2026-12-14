export type CameraErrorCode =
  | 'permission-denied'
  | 'device-not-found'
  | 'device-busy'
  | 'constraints-unavailable'
  | 'insecure-context'
  | 'unsupported'
  | 'unknown';

export class CameraAccessError extends Error {
  public constructor(
    public readonly code: CameraErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'CameraAccessError';
  }
}

export function normalizeCameraError(error: unknown): CameraAccessError {
  if (error instanceof CameraAccessError) {
    return error;
  }

  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'SecurityError':
        return new CameraAccessError(
          'permission-denied',
          'Camera access was denied. Allow camera access in your browser settings, then retry.',
          { cause: error },
        );
      case 'NotFoundError':
        return new CameraAccessError(
          'device-not-found',
          'No camera was found. Connect a camera and retry.',
          { cause: error },
        );
      case 'NotReadableError':
      case 'AbortError':
        return new CameraAccessError(
          'device-busy',
          'The camera could not be opened. Close other apps using it, then retry.',
          { cause: error },
        );
      case 'OverconstrainedError':
        return new CameraAccessError(
          'constraints-unavailable',
          'The camera does not support the requested video settings.',
          { cause: error },
        );
    }
  }

  return new CameraAccessError('unknown', 'The camera could not be started. Please retry.', {
    cause: error,
  });
}

export class CameraController {
  private stream: MediaStream | null = null;
  private destroyed = false;

  public constructor(
    private readonly videoElement: HTMLVideoElement,
    private readonly constraints: MediaTrackConstraints,
  ) {}

  public async start(): Promise<void> {
    if (this.destroyed) {
      throw new CameraAccessError('unknown', 'The camera controller is no longer available.');
    }

    if (this.stream !== null) {
      return;
    }

    if (!window.isSecureContext) {
      throw new CameraAccessError(
        'insecure-context',
        'Camera access requires HTTPS or a localhost development address.',
      );
    }

    if (navigator.mediaDevices?.getUserMedia === undefined) {
      throw new CameraAccessError(
        'unsupported',
        'This browser does not support camera access. Try a current desktop browser.',
      );
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: this.constraints,
      });

      if (this.destroyed) {
        stopStream(stream);
        return;
      }

      this.stream = stream;
      this.videoElement.srcObject = stream;
      await this.videoElement.play();
    } catch (error: unknown) {
      this.stop();
      throw normalizeCameraError(error);
    }
  }

  public stop(): void {
    if (this.stream !== null) {
      stopStream(this.stream);
      this.stream = null;
    }

    this.videoElement.pause();
    this.videoElement.srcObject = null;
  }

  public destroy(): void {
    this.destroyed = true;
    this.stop();
  }
}

function stopStream(stream: MediaStream): void {
  for (const track of stream.getTracks()) {
    track.stop();
  }
}
