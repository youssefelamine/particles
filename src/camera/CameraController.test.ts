import { describe, expect, it } from 'vitest';

import { CameraAccessError, normalizeCameraError } from './CameraController';

describe('normalizeCameraError', () => {
  it.each([
    ['NotAllowedError', 'permission-denied'],
    ['SecurityError', 'permission-denied'],
    ['NotFoundError', 'device-not-found'],
    ['NotReadableError', 'device-busy'],
    ['AbortError', 'device-busy'],
    ['OverconstrainedError', 'constraints-unavailable'],
  ] as const)('maps %s to %s', (name, expectedCode) => {
    const result = normalizeCameraError(new DOMException('Browser message', name));

    expect(result.code).toBe(expectedCode);
    expect(result.message).not.toContain('Browser message');
  });

  it('preserves errors already normalized by the camera layer', () => {
    const error = new CameraAccessError('unsupported', 'Unsupported browser.');

    expect(normalizeCameraError(error)).toBe(error);
  });

  it('returns a safe message for unexpected failures', () => {
    const result = normalizeCameraError(new Error('hardware details'));

    expect(result.code).toBe('unknown');
    expect(result.message).toBe('The camera could not be started. Please retry.');
  });
});
