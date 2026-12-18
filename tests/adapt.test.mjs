import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsPageFilter, isLightGradient } from '../src/content/adapt.js';

test('needsPageFilter is false only for neutral values', () => {
  assert.equal(needsPageFilter({ brightness: 100, contrast: 100, sepia: 0 }), false);
  assert.equal(needsPageFilter({}), false);
  assert.equal(needsPageFilter({ brightness: 90 }), true);
  assert.equal(needsPageFilter({ sepia: 10 }), true);
});

test('isLightGradient matches light linear gradients only', () => {
  const check = (backgroundImage, backgroundClip = 'border-box') =>
    isLightGradient({ backgroundImage, backgroundClip });
  const white = 'linear-gradient(rgb(255, 255, 255), rgba(255, 255, 255, 0))';
  assert.equal(check(white), true);
  assert.equal(check('linear-gradient(rgb(0, 0, 0), rgb(255, 255, 255))'), false);
  assert.equal(check(`${white}, url("a.png")`), false);
  assert.equal(check(white, 'text'), false);
  assert.equal(check('none'), false);
});
