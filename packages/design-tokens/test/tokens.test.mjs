import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { designTokens, tonePalettes } from '../dist/index.js';

describe('@bell2bite/design-tokens', () => {
  it('exposes complete platform-neutral design token groups', () => {
    assert.ok(designTokens.colors.brandPrimary.startsWith('#'));
    assert.ok(designTokens.spacing.md > 0);
    assert.ok(designTokens.radii.pill > 100);
    assert.equal(designTokens.typography.body.fontSize, 15);
    assert.equal(Object.keys(tonePalettes).length, 6);
  });
});
