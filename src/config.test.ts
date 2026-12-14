import { describe, expect, it } from 'vitest';

import { APP_CONFIG } from './config';

describe('interaction strength configuration', () => {
  it('makes the configured maximum strength reachable at maximum vector length', () => {
    expect(
      APP_CONFIG.interaction.maximumVectorLength * APP_CONFIG.interaction.strengthPerPixel,
    ).toBe(APP_CONFIG.interaction.maximumFieldStrength);
  });

  it('maps the minimum committed length to a positive, predictable strength', () => {
    expect(
      APP_CONFIG.interaction.minimumVectorLength * APP_CONFIG.interaction.strengthPerPixel,
    ).toBe(28);
  });

  it('uses valid independent radius, strength, and regularization limits', () => {
    expect(APP_CONFIG.interaction.minimumRadialRadius).toBeGreaterThan(0);
    expect(APP_CONFIG.interaction.maximumRadialRadius).toBeGreaterThan(
      APP_CONFIG.interaction.minimumRadialRadius,
    );
    expect(APP_CONFIG.interaction.radialInitialStrength).toBeLessThanOrEqual(
      APP_CONFIG.interaction.radialMaximumStrength,
    );
    expect(APP_CONFIG.interaction.radialRegularizationRadius).toBeGreaterThan(0);
  });
});
