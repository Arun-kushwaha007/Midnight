import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIME_BUDDY_REGISTRY,
  MINIMAL_COMPANION_REGISTRY,
  COMPANION_OPTIONS,
  resolveCompanion,
} from '../src/utils/buddies.js';

describe('Issue #64: Minimal Mascot SVG companion pack', () => {
  it('registers all 4 minimal mascots with valid theme-adaptive inline SVGs and no binary assets', () => {
    const ids = Object.keys(MINIMAL_COMPANION_REGISTRY);
    assert.deepEqual(ids, ['moon', 'cat', 'mug', 'ghost']);

    for (const [id, mascot] of Object.entries(MINIMAL_COMPANION_REGISTRY)) {
      assert.equal(mascot.id, id);
      assert.equal(mascot.style, 'minimal');
      assert.equal(mascot.series, 'Minimal');
      assert.equal(mascot.asset, undefined);
      assert.deepEqual(mascot.audioList, []);
      assert.ok(Array.isArray(mascot.quotes) && mascot.quotes.length > 0);
      assert.match(mascot.svg, /^<svg[\s\S]*<\/svg>$/);
      assert.match(mascot.svg, /\bviewBox="0 0 64 64"/);
      assert.match(mascot.svg, /\baria-hidden="true"/);
      assert.match(mascot.svg, /var\(--midnight-accent/);
    }
  });

  it('resolves minimal companions via resolveCompanion and lists them in COMPANION_OPTIONS', () => {
    for (const id of ['moon', 'cat', 'mug', 'ghost']) {
      const resolved = resolveCompanion(id, 'dracula');
      assert.equal(resolved?.id, id);
      assert.ok(COMPANION_OPTIONS.some((opt) => opt.id === id && opt.series === 'Minimal'));
    }

    assert.equal(resolveCompanion('constructor', 'dracula'), null);
    assert.equal(
      COMPANION_OPTIONS.length,
      1 + Object.keys(MINIMAL_COMPANION_REGISTRY).length + Object.keys(ANIME_BUDDY_REGISTRY).length,
    );
  });
});
