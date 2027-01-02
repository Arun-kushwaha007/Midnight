import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { THEMES } from '../src/themes.js';
import {
  ANIME_BUDDY_REGISTRY,
  MINIMAL_COMPANION_REGISTRY,
  ANIME_BUDDY_QUOTES,
  COMPANION_OPTIONS,
  resolveCompanion,
  getAnimeBuddy,
  getAnimeBuddySvg,
} from '../src/utils/buddies.js';

describe('Anime Buddies Registry', () => {
  const animeThemes = Object.values(THEMES).filter((t) => t.category === 'anime');

  it('covers all anime themes defined in THEMES', () => {
    for (const theme of animeThemes) {
      assert.ok(
        ANIME_BUDDY_REGISTRY[theme.id],
        `Anime theme ${theme.id} must have a companion in ANIME_BUDDY_REGISTRY`
      );
    }
  });

  it('provides valid metadata for every companion entry', () => {
    for (const [id, buddy] of Object.entries(ANIME_BUDDY_REGISTRY)) {
      assert.ok(typeof buddy.name === 'string' && buddy.name.length > 0, `${id} must have name`);
      assert.ok(typeof buddy.series === 'string' && buddy.series.length > 0, `${id} must have series`);
      assert.ok(typeof buddy.quote === 'string' && buddy.quote.length > 0, `${id} must have quote`);
      assert.ok(Array.isArray(buddy.japanese) && buddy.japanese.length > 0, `${id} must have japanese voice lines`);

      if (buddy.asset) {
        const absPath = path.resolve(buddy.asset);
        assert.ok(
          fs.existsSync(absPath),
          `Asset file for ${id} must exist at ${buddy.asset}`
        );
      }

      if (buddy.audio) {
        const absPath = path.resolve(buddy.audio);
        assert.ok(
          fs.existsSync(absPath),
          `Audio file for ${id} must exist at ${buddy.audio}`
        );
      }

      if (buddy.audioList) {
        for (const audioPath of buddy.audioList) {
          const absPath = path.resolve(audioPath);
          assert.ok(
            fs.existsSync(absPath),
            `Audio file in audioList for ${id} must exist at ${audioPath}`
          );
        }
      }

      assert.equal(typeof buddy.svg, 'string', `${id} must have an inline SVG`);
      assert.match(buddy.svg, /^<svg[\s\S]*<\/svg>$/, `SVG for ${id} must be well-formed root markup`);
      assert.match(buddy.svg, /\bviewBox="[^"]+"/, `SVG for ${id} must have a viewBox`);
    }
  });

  it('exposes ANIME_BUDDY_QUOTES mapping for all registered buddies', () => {
    for (const id of Object.keys(ANIME_BUDDY_REGISTRY)) {
      assert.equal(typeof ANIME_BUDDY_QUOTES[id], 'string');
    }
  });

  it('getAnimeBuddy returns buddy object for anime themes and null for others', () => {
    assert.ok(getAnimeBuddy('demonslayer'));
    assert.ok(getAnimeBuddy('rezero'));
    assert.equal(getAnimeBuddy('dracula'), null);
    assert.equal(getAnimeBuddy('matrix'), null);
  });

  it('getAnimeBuddySvg returns SVG when present or null otherwise', () => {
    assert.ok(getAnimeBuddySvg('spyxfamily'));
    assert.equal(getAnimeBuddy('unknown'), null);
  });

  it('resolveCompanion supports auto matching or explicit companion override', () => {
    // Auto matching: matches anime theme or falls back to Nezuko for non-anime theme
    assert.equal(resolveCompanion('auto', 'demonslayer')?.name, 'Nezuko');
    assert.equal(resolveCompanion('auto', 'rezero')?.name, 'Rem');
    assert.equal(resolveCompanion('auto', 'dracula')?.name, 'Nezuko');

    // Explicit override across any theme
    assert.equal(resolveCompanion('rezero', 'dracula')?.name, 'Rem');
    assert.equal(resolveCompanion('zerotwo', 'matrix')?.name, 'Zero Two');
  });

  it('COMPANION_OPTIONS contains auto option plus all registered companions', () => {
    assert.equal(COMPANION_OPTIONS[0].id, 'auto');
    assert.equal(
      COMPANION_OPTIONS.length,
      Object.keys(ANIME_BUDDY_REGISTRY).length + Object.keys(MINIMAL_COMPANION_REGISTRY).length + 1
    );
  });
});
