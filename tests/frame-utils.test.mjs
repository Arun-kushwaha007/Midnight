import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDomain, getFrameHostnames } from '../src/utils/frame-utils.js';

describe('frame-utils', () => {
  it('normalizes repeated www. prefixes and trailing dots in normalizeDomain', () => {
    assert.equal(normalizeDomain('www.www.Example.COM.'), 'example.com');
  });

  it('falls back to document.referrer when ancestorOrigins[0] is "null" on sandboxed iframes', () => {
    const keys = ['window', 'top', 'location', 'document'];
    const saved = Object.fromEntries(
      keys.map((k) => [k, { exists: Object.prototype.hasOwnProperty.call(globalThis, k), value: globalThis[k] }]),
    );
    try {
      globalThis.window = { id: 'child' };
      globalThis.top = { id: 'top' };
      globalThis.location = { protocol: 'about:', hostname: '', ancestorOrigins: ['null'] };
      globalThis.document = { referrer: 'https://docs.example.com/page' };

      assert.deepEqual(getFrameHostnames(), ['docs.example.com']);
    } finally {
      for (const k of keys) {
        if (saved[k].exists) {
          globalThis[k] = saved[k].value;
        } else {
          delete globalThis[k];
        }
      }
    }
  });
});
