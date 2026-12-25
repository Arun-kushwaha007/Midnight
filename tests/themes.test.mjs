import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  THEMES,
  THEME_CATEGORIES,
  DEFAULT_THEME_ID,
  getTheme,
  themeToCssVars,
} from '../src/themes.js';
import { parseColor, getContrastRatio } from '../src/utils/color.js';

const EXPECTED_THEME_IDS = [
  'dracula',
  'nord',
  'tokyonight',
  'gruvbox',
  'onedark',
  'catppuccin',
  'solarized',
  'demonslayer',
  'jjk',
  'spyxfamily',
  'chainsawman',
  'ghibli',
  'rezero',
  'zerotwo',
  'megumin',
  'dragonmaid',
  'bunny',
  'miku',
  'eva',
  'sao',
  'killlakill',
  'sakuramilk',
  'matchanight',
  'berrychoco',
  'sleepycloud',
  'matrix',
  'bladerunner',
  'arrakis',
  'gotham',
  'rosepine',
  'omni',
  'everforest',
];

const COLOR_TOKEN_KEYS = [
  'bg',
  'surface',
  'surfaceAlt',
  'text',
  'textMuted',
  'border',
  'accent',
  'link',
  'codeBg',
  'selection',
];

const EXPECTED_KEYS = ['id', 'name', 'category', ...COLOR_TOKEN_KEYS];
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

describe('THEMES', () => {
  it('contains all 32 curated theme IDs across coder, anime, cute, and cinema', () => {
    assert.deepEqual(Object.keys(THEMES), EXPECTED_THEME_IDS);
  });

  it('defines all required keys, valid category, and 6-digit hex color tokens for every theme', () => {
    const validCategories = new Set(THEME_CATEGORIES.map((c) => c.id));

    for (const id of EXPECTED_THEME_IDS) {
      const theme = THEMES[id];
      assert.equal(theme.id, id);
      assert.equal(typeof theme.name, 'string');
      assert.ok(theme.name.length > 0);
      assert.ok(validCategories.has(theme.category), `${id}.category must be valid`);
      assert.deepEqual(Object.keys(theme), EXPECTED_KEYS);

      for (const tokenKey of COLOR_TOKEN_KEYS) {
        assert.match(
          theme[tokenKey],
          HEX_COLOR_RE,
          `${id}.${tokenKey} must be a 6-digit hex color`,
        );
      }
    }
  });
});

describe('THEME_CATEGORIES', () => {
  it('exposes coder, anime, cute, and cinema categories', () => {
    assert.deepEqual(
      THEME_CATEGORIES.map((c) => c.id),
      ['coder', 'anime', 'cute', 'cinema'],
    );
  });
});

describe('DEFAULT_THEME_ID', () => {
  it('defaults to dracula', () => {
    assert.equal(DEFAULT_THEME_ID, 'dracula');
  });
});

describe('getTheme', () => {
  it('returns the requested theme when valid', () => {
    assert.deepEqual(getTheme('nord'), THEMES.nord);
    assert.deepEqual(getTheme('sakuramilk'), THEMES.sakuramilk);
  });

  it('falls back to dracula when themeId does not exist', () => {
    assert.deepEqual(getTheme('nonexistent'), THEMES.dracula);
  });
});

describe('themeToCssVars', () => {
  it('formats theme tokens and slider settings into CSS custom property declarations', () => {
    const cssVars = themeToCssVars(THEMES.dracula, {
      contrast: 110,
      brightness: 95,
      mediaDim: 85,
      sepia: 20,
    });

    assert.ok(cssVars.includes('--midnight-bg: #282a36;'));
    assert.ok(cssVars.includes('--midnight-surface: #343746;'));
    assert.ok(cssVars.includes('--midnight-surface-alt: #44475a;'));
    assert.ok(cssVars.includes('--midnight-text: #f8f8f2;'));
    assert.ok(cssVars.includes('--midnight-text-muted: #adb7d0;'));
    assert.ok(cssVars.includes('--midnight-border: #44475a;'));
    assert.ok(cssVars.includes('--midnight-accent: #caa8fa;'));
    assert.ok(cssVars.includes('--midnight-link: #8be9fd;'));
    assert.ok(cssVars.includes('--midnight-code-bg: #1e1f29;'));
    assert.ok(cssVars.includes('--midnight-selection: #44475a;'));
    assert.ok(cssVars.includes('--midnight-contrast: 110%;'));
    assert.ok(cssVars.includes('--midnight-brightness: 95%;'));
    assert.ok(cssVars.includes('--midnight-media-dim: 0.85;'));
    assert.ok(cssVars.includes('--midnight-sepia: 20%;'));
  });

  it('uses default settings when settings argument is omitted', () => {
    const cssVars = themeToCssVars(THEMES.dracula);

    assert.ok(cssVars.includes('--midnight-contrast: 100%;'));
    assert.ok(cssVars.includes('--midnight-brightness: 100%;'));
    assert.ok(cssVars.includes('--midnight-media-dim: 0.9;'));
    assert.ok(cssVars.includes('--midnight-sepia: 0%;'));
  });
});

describe('WCAG 2.1 AA theme contrast gate (#30)', () => {
  it('ensures text, textMuted, link, and accent meet >= 4.5:1 across bg, surface, surfaceAlt, codeBg, and selection', () => {
    const fgKeys = ['text', 'textMuted', 'link', 'accent'];
    const bgKeys = ['bg', 'surface', 'surfaceAlt', 'codeBg'];
    const failures = [];

    for (const [id, theme] of Object.entries(THEMES)) {
      for (const fgKey of fgKeys) {
        for (const bgKey of bgKeys) {
          const ratio = getContrastRatio(parseColor(theme[fgKey]), parseColor(theme[bgKey]));
          if (ratio < 4.5) {
            failures.push(`${id}: ${fgKey}/${bgKey}=${ratio.toFixed(2)}`);
          }
        }
      }
      const selRatio = getContrastRatio(parseColor(theme.text), parseColor(theme.selection));
      if (selRatio < 4.5) {
        failures.push(`${id}: text/selection=${selRatio.toFixed(2)}`);
      }
      const borderSep = getContrastRatio(parseColor(theme.border), parseColor(theme.surface));
      if (borderSep <= 1.05) {
        failures.push(`${id}: border/surface=${borderSep.toFixed(2)} (indistinct)`);
      }
      const selSep = getContrastRatio(parseColor(theme.selection), parseColor(theme.surface));
      if (selSep <= 1.05) {
        failures.push(`${id}: selection/surface=${selSep.toFixed(2)} (indistinct)`);
      }
    }

    assert.deepEqual(failures, [], `WCAG AA contrast failures:\n${failures.join('\n')}`);
  });
});
