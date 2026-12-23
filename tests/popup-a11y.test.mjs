import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THEMES } from '../src/themes.js';
import { getContrastRatio, parseColor } from '../src/utils/color.js';
import { applyPopupTheme, notifyActiveTab } from '../src/popup/popup-helpers.js';

const readText = (path) => fs.readFileSync(path, 'utf8');
const countLines = (path) => readText(path).split(/\r?\n/).length;

describe('Popup A11y, Contrast, Overflow & Race Fixes (#29)', () => {
  it('popup.css handles [hidden], dark color-scheme, overflow, contrast, reduced-motion, and forced-colors', () => {
    const css = readText('src/popup/popup.css');

    assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
    assert.match(css, /:root\s*\{[^}]*color-scheme:\s*dark;/);
    assert.match(css, /\.brand-row\s*\{[^}]*min-width:\s*0;/);
    assert.match(css, /\.btn-site-toggle\s*\{[^}]*flex-shrink:\s*0;/);
    assert.match(css, /\.btn-site-toggle\s*\{[^}]*white-space:\s*nowrap;/);

    // No opacity washout that drops contrast below WCAG AA
    const voiceMutedRule = css.match(/\.btn-voice-toggle\.is-muted\s*\{[^}]*\}/)?.[0] ?? '';
    assert.ok(voiceMutedRule, '.btn-voice-toggle.is-muted rule missing');
    assert.doesNotMatch(voiceMutedRule, /opacity\s*:/);

    const previewCopyRule = css.match(/\.preview-copy\s*\{[^}]*\}/)?.[0] ?? '';
    assert.ok(previewCopyRule, '.preview-copy rule missing');
    assert.doesNotMatch(previewCopyRule, /opacity\s*:/);

    // OFF sky-switch thumb keeps a crisp contrasting border
    const skyThumbRule = css.match(/\.sky-thumb\s*\{[^}]*\}/)?.[0] ?? '';
    assert.ok(skyThumbRule, '.sky-thumb rule missing');
    assert.match(skyThumbRule, /border\s*:/);

    // Disabled state dims Companion sub-controls (including voice toggle) when OFF
    assert.match(css, /#companion-section\.is-disabled/);
    assert.match(css, /#companion-section\.is-disabled\s+\.btn-voice-toggle[^{]*\{[^}]*opacity:\s*0\.5;/);

    // Accessibility media queries
    assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
    assert.match(css, /@media\s*\(\s*forced-colors:\s*active\s*\)/);
  });

  it('popup.html uses neutral companion label, aria-pressed states, and aria-hidden decorative emojis', () => {
    const html = readText('src/popup/popup.html');

    assert.match(html, /aria-label="Select companion"/);
    assert.doesNotMatch(html, /Select waifu companion/i);

    const moodButtons = html.match(/<button[^>]*class="mood-pill"[^>]*>/g) ?? [];
    assert.equal(moodButtons.length, 3);
    for (const tag of moodButtons) {
      assert.match(tag, /aria-pressed="false"/);
    }

    assert.match(html, /<button[^>]*data-pos="bottom-right"[^>]*aria-pressed="true"/);
    assert.match(html, /<button[^>]*data-pos="bottom-left"[^>]*aria-pressed="false"/);

    assert.match(html, /id="btn-toggle-voice"[^>]*>\s*<span aria-hidden="true">🔊<\/span>\s*Voice: ON/);
    assert.match(html, /data-pos="bottom-right"[^>]*>\s*<span aria-hidden="true">↘<\/span>\s*Right/);
    assert.match(html, /data-pos="bottom-left"[^>]*>\s*<span aria-hidden="true">↙<\/span>\s*Left/);
    assert.match(html, /id="btn-reset"[^>]*>\s*<span aria-hidden="true">↺<\/span>\s*Reset/);
  });

  it('applyPopupTheme boosts --ui-text-muted to >= 4.5:1 on both surface and surfaceAlt for all 32 themes', () => {
    const prevDocument = globalThis.document;
    const props = {};
    globalThis.document = {
      documentElement: {
        style: {
          setProperty(k, v) { props[k] = v; },
        },
      },
    };

    try {
      const themes = Object.values(THEMES);
      assert.equal(themes.length, 32);
      for (const theme of themes) {
        applyPopupTheme(theme);
        const muted = parseColor(props['--ui-text-muted']);
        const surface = parseColor(theme.surface);
        const surfaceAlt = parseColor(theme.surfaceAlt);
        assert.ok(muted, `${theme.id}: invalid --ui-text-muted`);
        const ratioSurface = getContrastRatio(muted, surface);
        const ratioAlt = getContrastRatio(muted, surfaceAlt);
        assert.ok(
          ratioSurface >= 4.5,
          `${theme.id}: muted vs surface contrast ${ratioSurface.toFixed(2)} < 4.5`
        );
        assert.ok(
          ratioAlt >= 4.5,
          `${theme.id}: muted vs surfaceAlt contrast ${ratioAlt.toFixed(2)} < 4.5`
        );
      }
    } finally {
      globalThis.document = prevDocument;
    }
  });

  it('notifyActiveTab skips tabs.query when tab is provided and falls back when omitted', async () => {
    const prevChrome = globalThis.chrome;
    const prevBrowser = globalThis.browser;
    let queryCalls = 0;
    const sent = [];

    delete globalThis.browser;
    globalThis.chrome = {
      tabs: {
        query: async () => {
          queryCalls += 1;
          return [{ id: 99, url: 'https://example.com' }];
        },
        sendMessage: async (tabId, msg) => {
          sent.push({ tabId, msg });
        },
      },
    };

    try {
      await notifyActiveTab({ enabled: true }, { tab: { id: 42, url: 'https://example.com' } });
      assert.equal(queryCalls, 0);
      assert.equal(sent[0].tabId, 42);

      await notifyActiveTab({ enabled: false });
      assert.equal(queryCalls, 1);
      assert.equal(sent[1].tabId, 99);
    } finally {
      globalThis.chrome = prevChrome;
      globalThis.browser = prevBrowser;
    }
  });

  it('popup.js prevents initial flash, flushes slider queue before persist, caches tab, disables companion controls, and avoids innerHTML', () => {
    const js = readText('src/popup/popup.js');

    assert.match(js, /Promise\.all\(\[\s*getActiveTab\(\)\s*,\s*getSettings\(\)\s*\]\)/);
    assert.match(js, /const persistSettings = async \(partial\) =>[\s\S]*?sliderSaveQueue\.flush\(\)[\s\S]*?persistAndNotify/);
    assert.match(js, /tab:\s*activeTab/);
    assert.match(js, /companionSection\.classList\.toggle\('is-disabled',\s*!enabled\)/);
    assert.match(js, /setAttribute\('aria-pressed',\s*String\(Boolean\(matches\)\)\)/);
    assert.match(js, /setAttribute\('aria-pressed',\s*String\(btn\.dataset\.pos === pos\)\)/);
    assert.doesNotMatch(js, /\.innerHTML\b/);
  });

  it('keeps all modified popup files strictly under 500 total lines', () => {
    for (const file of [
      'src/popup/popup.css',
      'src/popup/popup.html',
      'src/popup/popup.js',
      'src/popup/popup-helpers.js',
      'tests/popup-a11y.test.mjs',
      'tests/popup-persistence.test.mjs',
    ]) {
      const lines = countLines(file);
      assert.ok(lines < 500, `${file} has ${lines} lines (must be < 500)`);
    }
  });
});
