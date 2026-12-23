import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { detectAlreadyDark } from '../src/content/dom-helpers.js';

function createDoc({ htmlStyle = {}, bodyStyle = {}, shell = null, byId = {} } = {}) {
  const html = { _computed: htmlStyle };
  const body = bodyStyle ? { _computed: bodyStyle } : null;
  return {
    documentElement: html,
    body,
    defaultView: { getComputedStyle: (el) => el._computed },
    getElementById: (id) => byId[id] ?? null,
    querySelector: (selector) => (selector === '#app, #root, main' ? shell : null),
  };
}

describe('detectAlreadyDark (#27)', () => {
  beforeEach(() => {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.top;
    delete globalThis.parent;
  });

  it('does not let body color-scheme: normal shadow html color-scheme: dark', () => {
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'normal' },
    });
    assert.equal(detectAlreadyDark(), true);
  });

  it('returns true for only dark and false for light dark / dark light without dark background', () => {
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'only dark' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), true);

    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'light dark' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), false);

    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark light' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), false);
  });

  it('composites semi-transparent body background over html background', () => {
    // Dark scrim rgba(0,0,0,0.5) over white #fff -> rgb(128,128,128), lum ~0.216 >= 0.18 -> false
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgb(255, 255, 255)', colorScheme: 'light' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0.5)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), false);

    // Light scrim rgba(255,255,255,0.5) over dark #0d1117 -> light gray -> false
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgb(13, 17, 23)', colorScheme: 'dark' },
      bodyStyle: { backgroundColor: 'rgba(255, 255, 255, 0.5)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), false);

    // Heavy dark scrim rgba(0,0,0,0.8) over white -> rgb(51,51,51), lum ~0.033 -> true
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgb(255, 255, 255)', colorScheme: 'light' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0.8)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), true);
  });

  it('skips parent dark check when parent has midnight-early-style injected', () => {
    const childWin = {};
    const parentDoc = createDoc({
      htmlStyle: { backgroundColor: 'rgb(13, 17, 23)', colorScheme: 'dark' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' },
      byId: { 'midnight-early-style': { id: 'midnight-early-style' } },
    });
    globalThis.window = childWin;
    globalThis.top = {};
    globalThis.parent = { document: parentDoc };
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' },
      bodyStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: '' },
    });
    assert.equal(detectAlreadyDark(), false);

    delete parentDoc.getElementById;
    parentDoc.getElementById = () => null;
    assert.equal(detectAlreadyDark(), true);
  });

  it('detects SPA dark shell background on #app, #root, or main when html/body are transparent', () => {
    const darkShell = { _computed: { backgroundColor: 'rgb(18, 18, 18)' } };
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'normal' },
      bodyStyle: { backgroundColor: 'transparent', colorScheme: '' },
      shell: darkShell,
    });
    assert.equal(detectAlreadyDark(), true);

    const lightShell = { _computed: { backgroundColor: 'rgb(248, 249, 250)' } };
    globalThis.document = createDoc({
      htmlStyle: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'normal' },
      bodyStyle: { backgroundColor: 'transparent', colorScheme: '' },
      shell: lightShell,
    });
    assert.equal(detectAlreadyDark(), false);
  });
});
