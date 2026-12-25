import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getTheme } from '../src/themes.js';
import { classifyElement, cleanupRoot, syncFilterOverlay, FILTER_OVERLAY_ID } from '../src/content/dom-helpers.js';

function createMockStyle(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getPropertyValue: (p) => values.get(p) ?? '',
    getPropertyPriority: () => '',
    setProperty: (p, v) => values.set(p, String(v)),
    removeProperty: (p) => values.delete(p),
  };
}

function createMockEl(tagName, { computed = {}, attrs = {}, classList = [] } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const classes = new Set(classList);
  return {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id: '',
    style: createMockStyle(),
    _computed: computed,
    parentElement: null,
    classList: { contains: (c) => classes.has(c) },
    getAttribute: (n) => (attrMap.has(n) ? attrMap.get(n) : null),
    setAttribute: (n, v) => attrMap.set(n, String(v)),
    hasAttribute: (n) => attrMap.has(n),
    removeAttribute: (n) => attrMap.delete(n),
    closest: () => null,
    matches: (sel) => sel.split(',').some((s) => s.trim().startsWith('.') && classes.has(s.trim().slice(1))),
    getRootNode: () => null,
    remove() {},
  };
}

describe('Issue #28 styles.css fixes', () => {
  const css = fs.readFileSync('src/content/styles.css', 'utf8');

  it('excludes submit, button, reset, color, file, and image from input override and styles autofill/disabled/option', () => {
    for (const type of ['checkbox', 'radio', 'range', 'submit', 'button', 'reset', 'color', 'file', 'image']) {
      assert.ok(css.includes(`:not([type="${type}"])`), `missing :not([type="${type}"])`);
    }
    assert.match(css, /autofill/);
    assert.match(css, /:disabled/);
    assert.match(css, /readonly/);
    assert.match(css, /select\s+option/);
  });

  it('uses data-midnight-border instead of global border-color overrides and non-destructive hover overlay', () => {
    assert.match(css, /\[data-midnight-border="1"\]\s*\{[^}]*border-color:\s*var\(--midnight-border\)\s*!important/);
    assert.doesNotMatch(css, /\[data-midnight-bg="surface"\][^}]*border-color:/);
    assert.doesNotMatch(css, /\[data-midnight-bg="surfaceAlt"\][^}]*border-color:/);
    assert.doesNotMatch(css, /box-shadow:\s*inset\s+0\s+0\s+0\s+100vmax/);
    assert.match(css, /background-image:\s*linear-gradient\(rgba\(255,\s*255,\s*255,\s*0\.06\)/);
  });

  it('scopes .highlight to code blocks, guards button/badge links, and adds pre/code color fallback', () => {
    assert.doesNotMatch(css, /(^|\n)\.highlight\s*,/);
    assert.match(css, /\.highlight:has\(>\s*pre,\s*>\s*code\)/);
    assert.match(css, /a\[data-midnight-text\]:not\(\[role="button"\]\):not\(\.btn\)/);
    assert.match(css, /pre,\s*\r?\ncode\s*\{[^}]*color:\s*var\(--midnight-text\);/);
  });

  it('includes @media print reset, @media (forced-colors: active), and compensated media-dim variable', () => {
    assert.match(css, /@media\s+print\s*\{/);
    assert.match(css, /color-scheme:\s*light\s*!important/);
    assert.match(css, /@media\s*\(forced-colors:\s*active\)\s*\{/);
    assert.match(css, /var\(--midnight-media-dim-compensated,\s*var\(--midnight-media-dim,\s*0\.9\)\)/);
  });
});

describe('Issue #28 dom-helpers fixes', () => {
  const theme = getTheme('dracula');

  it('marks data-midnight-border only on visible light borders and cleans it up', () => {
    const lightBorder = createMockEl('div', {
      computed: {
        backgroundColor: '#ffffff', backgroundImage: 'none', color: '#111111',
        borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: '#e2e8f0',
      },
    });
    const transparentBorder = createMockEl('div', {
      computed: {
        backgroundColor: '#ffffff', backgroundImage: 'none', color: '#111111',
        borderTopWidth: '1px', borderTopStyle: 'solid', borderTopColor: 'rgba(0, 0, 0, 0)',
      },
    });
    const darkBorder = createMockEl('div', {
      computed: {
        backgroundColor: '#ffffff', backgroundImage: 'none', color: '#111111',
        borderTopWidth: '2px', borderTopStyle: 'solid', borderTopColor: '#1e293b',
      },
    });

    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(lightBorder, theme, { mediaDim: 90 });
    classifyElement(transparentBorder, theme, { mediaDim: 90 });
    classifyElement(darkBorder, theme, { mediaDim: 90 });

    assert.equal(lightBorder.getAttribute('data-midnight-border'), '1');
    assert.equal(transparentBorder.getAttribute('data-midnight-border'), null);
    assert.equal(darkBorder.getAttribute('data-midnight-border'), null);

    const root = {
      getElementById: () => null,
      querySelectorAll: (sel) => (sel === '[data-midnight-border]' ? [lightBorder] : []),
    };
    cleanupRoot(root);
    assert.equal(lightBorder.hasAttribute('data-midnight-border'), false);
  });

  it('does not flatten <mark> or GitHub diff lines to neutral --midnight-surface', () => {
    const markEl = createMockEl('mark', {
      computed: { backgroundColor: '#fef08a', backgroundImage: 'none', color: '#111111' },
    });
    const diffAdd = createMockEl('td', {
      classList: ['blob-code-addition'],
      computed: { backgroundColor: '#e6ffec', backgroundImage: 'none', color: '#111111' },
    });
    const diffDel = createMockEl('td', {
      classList: ['blob-code-deletion'],
      computed: { backgroundColor: '#ffebe9', backgroundImage: 'none', color: '#111111' },
    });

    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(markEl, theme, { mediaDim: 90 });
    classifyElement(diffAdd, theme, { mediaDim: 90 });
    classifyElement(diffDel, theme, { mediaDim: 90 });

    assert.equal(markEl.getAttribute('data-midnight-bg'), null);
    assert.equal(markEl.getAttribute('data-midnight-text'), null);
    assert.equal(diffAdd.getAttribute('data-midnight-bg'), null);
    assert.equal(diffAdd.getAttribute('data-midnight-text'), null);
    assert.equal(diffDel.getAttribute('data-midnight-bg'), null);
    assert.equal(diffDel.getAttribute('data-midnight-text'), null);
  });

  it('sets --midnight-media-dim-compensated on root when filter overlay is active and removes it when neutral', () => {
    const byId = new Map();
    const rootEl = createMockEl('html');
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const prevTop = globalThis.top;
    try {
      globalThis.window = globalThis;
      globalThis.top = globalThis;
      globalThis.document = {
        documentElement: rootEl,
        getElementById: (id) => byId.get(id) ?? null,
        createElement: (tag) => {
          const el = createMockEl(tag);
          el.remove = () => byId.delete(el.id);
          return el;
        },
      };
      rootEl.appendChild = (el) => { byId.set(el.id, el); };

      // Cozy preset: brightness 92%, mediaDim 80% -> 0.80 / 0.92 ≈ 0.870
      syncFilterOverlay({ brightness: 92, contrast: 95, sepia: 15, mediaDim: 80 }, true);
      assert.ok(byId.has(FILTER_OVERLAY_ID));
      assert.equal(rootEl.style.getPropertyValue('--midnight-media-dim-compensated'), '0.87');

      syncFilterOverlay({ brightness: 100, contrast: 100, sepia: 0, mediaDim: 90 }, true);
      assert.equal(byId.has(FILTER_OVERLAY_ID), false);
      assert.equal(rootEl.style.getPropertyValue('--midnight-media-dim-compensated'), '');
    } finally {
      globalThis.document = prevDoc;
      globalThis.window = prevWin;
      globalThis.top = prevTop;
    }
  });
});
