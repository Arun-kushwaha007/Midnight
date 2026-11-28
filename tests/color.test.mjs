import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseColor,
  getRelativeLuminance,
  getContrastRatio,
  rgbToHsl,
  hslToRgb,
  boostContrastForDarkBg,
} from '../src/utils/color.js';

describe('parseColor', () => {
  it('parses 3-digit hex colors', () => {
    assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  });

  it('parses 6-digit hex colors', () => {
    assert.deepEqual(parseColor('#282a36'), { r: 40, g: 42, b: 54, a: 1 });
  });

  it('parses rgb() strings', () => {
    assert.deepEqual(parseColor('rgb(40, 42, 54)'), { r: 40, g: 42, b: 54, a: 1 });
  });

  it('parses rgba() strings', () => {
    assert.deepEqual(parseColor('rgba(255, 255, 255, 0.5)'), {
      r: 255,
      g: 255,
      b: 255,
      a: 0.5,
    });
  });

  it('returns null for transparent, zero-alpha rgba, and invalid strings', () => {
    assert.equal(parseColor('transparent'), null);
    assert.equal(parseColor('rgba(0, 0, 0, 0)'), null);
    assert.equal(parseColor('invalid'), null);
  });
});

describe('getRelativeLuminance', () => {
  it('computes luminance for white and black', () => {
    const whiteLum = getRelativeLuminance({ r: 255, g: 255, b: 255 });
    assert.ok(Math.abs(whiteLum - 1.0) <= 0.001);

    const blackLum = getRelativeLuminance({ r: 0, g: 0, b: 0 });
    assert.equal(blackLum, 0);
  });
});

describe('getContrastRatio', () => {
  it('computes contrast ratio between white and black', () => {
    const ratio = getContrastRatio(
      { r: 255, g: 255, b: 255 },
      { r: 0, g: 0, b: 0 },
    );
    assert.ok(Math.abs(ratio - 21) <= 0.01);
  });
});

describe('rgbToHsl and hslToRgb', () => {
  it('round-trips RGB values through HSL', () => {
    const original = { r: 80, g: 250, b: 123 };
    const hsl = rgbToHsl(original);
    const roundTripped = hslToRgb(hsl);
    assert.deepEqual(roundTripped, original);
  });
});

describe('boostContrastForDarkBg', () => {
  it('boosts low-contrast foreground on dark background to meet target ratio', () => {
    const result = boostContrastForDarkBg('#111111', '#1e1f29', 3.5);
    assert.ok(typeof result === 'string' && result.startsWith('rgb('));
    const fg = parseColor(result);
    const bg = parseColor('#1e1f29');
    assert.ok(fg !== null && bg !== null);
    assert.ok(getContrastRatio(fg, bg) >= 3.5);
  });

  it('returns null when contrast already meets or exceeds target ratio', () => {
    const result = boostContrastForDarkBg('#f8f8f2', '#1e1f29', 3.5);
    assert.equal(result, null);
  });
});
