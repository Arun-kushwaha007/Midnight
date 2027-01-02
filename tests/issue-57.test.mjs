import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getTheme } from '../src/themes.js';
import { parseColor, hasLightGradient } from '../src/utils/color.js';
import { resolveSiteSettings } from '../src/utils/settings-rules.js';
import { detectAlreadyDark, classifyElement } from '../src/content/dom-helpers.js';

describe('Issue #57: Core edge cases, CSS print, options UX', () => {
  it('resolveSiteSettings falls back from IPv6 host:port to bracketed IPv6 host', () => {
    const settings = { themeId: 'dracula', siteRules: { '[::1]': { themeId: 'nord' } } };
    assert.equal(resolveSiteSettings(settings, 'http://[::1]:3000/app').themeId, 'nord');
  });

  it('rejects invalid 4-token space-separated colors and multi-layer dark gradients', () => {
    assert.equal(parseColor('rgb(255 255 255 0.5)'), null);
    assert.equal(parseColor('hsl(180 100% 50% 0.5)'), null);
    assert.equal(hasLightGradient('linear-gradient(to right, #fff, #eee), #000'), false);
    assert.equal(hasLightGradient('linear-gradient(to right, #fff, #eee), rgba(0, 0, 0, 0.9)'), false);
  });

  it('detectAlreadyDark checks all #app/#root/main shells and marks visible light borders on <pre>', () => {
    const prevDoc = globalThis.document;
    const prevGcs = globalThis.getComputedStyle;
    try {
      const app = { _computed: { backgroundColor: 'rgba(0, 0, 0, 0)' } };
      const main = { _computed: { backgroundColor: 'rgb(18, 18, 18)' } };
      globalThis.document = {
        documentElement: { _computed: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'normal' } },
        body: { _computed: { backgroundColor: 'transparent', colorScheme: '' } },
        defaultView: { getComputedStyle: (el) => el._computed },
        getElementById: () => null,
        querySelectorAll: (sel) => (sel === '#app, #root, main' ? [app, main] : []),
      };
      assert.equal(detectAlreadyDark(), true);

      const attrs = new Map();
      const pre = {
        nodeType: 1, tagName: 'PRE', id: '', namespaceURI: null, parentElement: null,
        style: { getPropertyValue: () => '', getPropertyPriority: () => '', setProperty() {}, removeProperty() {} },
        _computed: {
          backgroundColor: 'rgb(245, 245, 245)', backgroundImage: 'none', color: 'rgb(30, 30, 30)',
          borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgb(220, 220, 220)',
        },
        getAttribute: (k) => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        hasAttribute: (k) => attrs.has(k),
        removeAttribute: (k) => attrs.delete(k),
        closest: (sel) => (sel.includes('pre') ? pre : null),
        getRootNode: () => null,
      };
      globalThis.getComputedStyle = (el) => el._computed;
      classifyElement(pre, getTheme('dracula'), { mediaDim: 90 });
      assert.equal(pre.getAttribute('data-midnight-border'), '1');
    } finally {
      globalThis.document = prevDoc;
      globalThis.getComputedStyle = prevGcs;
    }
  });

  it('styles.css resets boosted colors, borders, links, and form controls for @media print', () => {
    const css = fs.readFileSync('src/content/styles.css', 'utf8');
    const printBlock = css.slice(css.indexOf('@media print'));
    assert.match(printBlock, /\[data-midnight-code-fg\]/);
    assert.match(printBlock, /\[data-midnight-fg-boosted\]/);
    assert.match(printBlock, /\[data-midnight-border="1"\]/);
    assert.match(printBlock, /input/);
  });

  it('options files hide schedule initially, style checkbox-label, normalize URL hosts, and popup catches persist errors', () => {
    const html = fs.readFileSync('src/options/options.html', 'utf8');
    const css = fs.readFileSync('src/options/options.css', 'utf8');
    const js = fs.readFileSync('src/options/options.js', 'utf8');
    const popupJs = fs.readFileSync('src/popup/popup.js', 'utf8');
    assert.match(html, /id="schedule-fields"[^>]*hidden/);
    assert.match(css, /\.checkbox-label/);
    assert.match(js, /normalizeDomain/);
    assert.match(popupJs, /const persistSettings = async \(partial\) => \{\s*try \{/);
  });
});
