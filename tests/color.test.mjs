import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseColor,
  getRelativeLuminance,
  getContrastRatio,
  compositeOver,
  rgbToHsl,
  hslToRgb,
  boostContrastForDarkBg,
  isSaturatedColor,
  hasLightGradient,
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

  it('parses #rgba and #rrggbbaa hex colors', () => {
    assert.deepEqual(parseColor('#282a36ff'), { r: 40, g: 42, b: 54, a: 1 });
    assert.equal(parseColor('#0000'), null);
    assert.equal(parseColor('#ffffff00'), null);
  });

  it('parses space-separated rgb() and hsl() colors', () => {
    assert.deepEqual(parseColor('rgb(40 42 54)'), { r: 40, g: 42, b: 54, a: 1 });
    assert.deepEqual(parseColor('rgb(255 255 255 / 0.5)'), { r: 255, g: 255, b: 255, a: 0.5 });
    assert.deepEqual(parseColor('rgb(255 0 0 / 50%)'), { r: 255, g: 0, b: 0, a: 0.5 });
    assert.deepEqual(parseColor('hsl(120, 100%, 50%)'), { r: 0, g: 255, b: 0, a: 1 });
    assert.deepEqual(parseColor('hsl(240deg 100% 50% / 0.25)'), { r: 0, g: 0, b: 255, a: 0.25 });
  });

  it('parses oklch() and oklab() CSS Color 4 strings', () => {
    assert.deepEqual(parseColor('oklch(1 0 0)'), { r: 255, g: 255, b: 255, a: 1 });
    assert.deepEqual(parseColor('oklch(0 0 0)'), { r: 0, g: 0, b: 0, a: 1 });
    const red = parseColor('oklch(0.627955 0.257683 29.233885)');
    assert.ok(red !== null && red.r >= 250 && red.g <= 5 && red.b <= 5 && red.a === 1);
    const translucent = parseColor('oklch(0.7 0.15 200 / 40%)');
    assert.ok(translucent !== null && Math.abs(translucent.a - 0.4) < 0.001);
    assert.deepEqual(parseColor('oklab(100% 0 0)'), { r: 255, g: 255, b: 255, a: 1 });
    assert.equal(parseColor('oklch(0.5 0.1 120 / 0)'), null);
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

  it('guarantees composited contrast >= minRatio for translucent foreground colors', () => {
    const bgHex = '#1e1f29';
    const bg = parseColor(bgHex);

    // At alpha 0.3, even white composited over #1e1f29 is below 4.5:1 -> must fall back to opaque rgb()
    const veryLowAlphaBoost = boostContrastForDarkBg('rgba(0, 0, 0, 0.3)', bgHex, 4.5);
    assert.ok(veryLowAlphaBoost && veryLowAlphaBoost.startsWith('rgb('));
    assert.ok(getContrastRatio(compositeOver(parseColor(veryLowAlphaBoost), bg), bg) >= 4.5);

    // At alpha 0.5, composited lightness can meet 4.5:1 while preserving alpha
    const halfAlphaBoost = boostContrastForDarkBg('rgba(0, 0, 0, 0.5)', bgHex, 4.5);
    assert.ok(halfAlphaBoost && halfAlphaBoost.startsWith('rgba('));
    const parsedHalf = parseColor(halfAlphaBoost);
    assert.equal(parsedHalf.a, 0.5);
    assert.ok(getContrastRatio(compositeOver(parsedHalf, bg), bg) >= 4.5);
  });
});

describe('isSaturatedColor and hasLightGradient', () => {
  it('distinguishes colored status text from dark slate grays', () => {
    assert.equal(isSaturatedColor(parseColor('#dc2626')), true);
    assert.equal(isSaturatedColor(parseColor('#16a34a')), true);
    assert.equal(isSaturatedColor(parseColor('#0f172a')), false);
    assert.equal(isSaturatedColor(parseColor('#64748b')), false);
  });

  it('detects light CSS gradients while ignoring url() images, text-clipped, and dark gradients', () => {
    assert.equal(hasLightGradient('linear-gradient(to bottom, #ffffff, #f1f5f9)'), true);
    assert.equal(hasLightGradient('linear-gradient(to bottom, rgb(255 255 255), oklch(0.95 0 0))'), true);
    assert.equal(hasLightGradient('linear-gradient(to bottom, #ffffff, #f1f5f9)', { backgroundClip: 'text' }), false);
    assert.equal(hasLightGradient('linear-gradient(to bottom, #ffffff, #000000)'), false);
    assert.equal(hasLightGradient('linear-gradient(rgba(0,0,0,0.4), rgba(0,0,0,0.7)), url(hero.jpg)'), false);
    assert.equal(hasLightGradient('linear-gradient(135deg, #1e1b4b, #312e81)'), false);
  });
});
