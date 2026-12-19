import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getTheme } from '../src/themes.js';
import {
  FILTER_OVERLAY_ID,
  detectAlreadyDark,
  isTransparentChildFrame,
  isSiteInList,
  syncFilterOverlay,
  classifyElement,
  restoreElementOrigColor,
  cleanupRoot,
} from '../src/content/dom-helpers.js';

function createMockStyle(initial = {}) {
  const values = new Map();
  const priorities = new Map();
  for (const [k, v] of Object.entries(initial)) {
    values.set(k, v);
  }
  return {
    getPropertyValue: (prop) => values.get(prop) ?? '',
    getPropertyPriority: (prop) => priorities.get(prop) ?? '',
    setProperty: (prop, val, priority = '') => {
      values.set(prop, val);
      priorities.set(prop, priority);
    },
    removeProperty: (prop) => {
      values.delete(prop);
      priorities.delete(prop);
    },
  };
}

function createMockElement(tagName, { computed = {}, inlineStyle = {}, attrs = {}, id = '', closestMatch = null } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const style = createMockStyle(inlineStyle);
  const el = {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id,
    style,
    _computed: computed,
    _removed: false,
    parentElement: null,
    getAttribute: (name) => (attrMap.has(name) ? attrMap.get(name) : null),
    setAttribute: (name, val) => attrMap.set(name, String(val)),
    hasAttribute: (name) => attrMap.has(name),
    removeAttribute: (name) => attrMap.delete(name),
    closest: (selector) => {
      if (typeof closestMatch === 'function') return closestMatch(selector);
      return null;
    },
    getRootNode: () => null,
    remove: () => {
      el._removed = true;
    },
  };
  return el;
}

describe('dom-helpers fixes for Issues #5, #6, #8', () => {
  const theme = getTheme('dracula');

  beforeEach(() => {
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.top;
    delete globalThis.__midnightEngineOwned;
  });

  it('skips translucent light overlays (alpha < 0.25) and invisible text (alpha < 0.1)', () => {
    const div = createMockElement('div', {
      computed: { backgroundColor: 'rgba(255, 255, 255, 0.08)', color: 'rgba(0, 0, 0, 0.01)', backgroundImage: 'none' },
    });
    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(div, theme, { mediaDim: 90 });
    assert.equal(div.getAttribute('data-midnight-bg'), null);
    assert.equal(div.getAttribute('data-midnight-text'), null);
  });

  it('converts oklch() light backgrounds and preserves CTA button white links', () => {
    const card = createMockElement('div', {
      computed: { backgroundColor: 'oklch(0.98 0 0)', color: 'rgb(17 17 17)', backgroundImage: 'none' },
    });
    const ctaLink = createMockElement('a', {
      computed: { backgroundColor: 'rgb(37 99 235)', color: 'rgb(255, 255, 255)', backgroundImage: 'none' },
    });
    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(card, theme, { mediaDim: 90 });
    classifyElement(ctaLink, theme, { mediaDim: 90 });
    assert.equal(card.getAttribute('data-midnight-bg'), 'surface');
    assert.equal(card.getAttribute('data-midnight-text'), 'primary');
    assert.equal(ctaLink.getAttribute('data-midnight-text'), null);
  });

  it('boosts saturated body text and code tokens to 4.5:1 while preserving !important on restore', () => {
    const errText = createMockElement('span', {
      computed: { backgroundColor: 'transparent', color: '#991b1b', backgroundImage: 'none' },
      inlineStyle: { color: '#991b1b' },
    });
    errText.style.setProperty('color', '#991b1b', 'important');

    const codeToken = createMockElement('span', {
      computed: { backgroundColor: 'transparent', color: '#444444', backgroundImage: 'none' },
      closestMatch: (sel) => (sel.includes('pre') ? {} : null),
    });

    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(errText, theme, { mediaDim: 90 });
    classifyElement(codeToken, theme, { mediaDim: 90 });

    assert.equal(errText.getAttribute('data-midnight-fg-boosted'), '1');
    assert.equal(errText.getAttribute('data-midnight-text'), null);
    assert.equal(codeToken.getAttribute('data-midnight-code-fg'), '1');

    restoreElementOrigColor(errText);
    assert.equal(errText.style.getPropertyValue('color'), '#991b1b');
    assert.equal(errText.style.getPropertyPriority('color'), 'important');
    assert.equal(errText.hasAttribute('data-midnight-orig-color'), false);
  });

  it('preserves existing blur filters on media and flags light linear-gradients', () => {
    const blurredImg = createMockElement('img', {
      computed: { filter: 'blur(12px)' },
    });
    const cleanImg = createMockElement('img', {
      computed: { filter: 'none' },
    });
    const gradBanner = createMockElement('section', {
      computed: {
        backgroundColor: 'rgba(0, 0, 0, 0)',
        backgroundImage: 'linear-gradient(to bottom, #ffffff, #f1f5f9)',
        color: '#111111',
      },
    });

    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(blurredImg, theme, { mediaDim: 90 });
    classifyElement(cleanImg, theme, { mediaDim: 90 });
    classifyElement(gradBanner, theme, { mediaDim: 90 });

    assert.equal(blurredImg.getAttribute('data-midnight-media'), null);
    assert.equal(cleanImg.getAttribute('data-midnight-media'), 'dim');
    assert.equal(gradBanner.getAttribute('data-midnight-bg'), 'surface');
    assert.equal(gradBanner.getAttribute('data-midnight-gradient'), '1');
  });

  it('creates filter overlay only when brightness/contrast/sepia are non-neutral', () => {
    const children = [];
    const byId = new Map();
    const doc = {
      documentElement: {
        appendChild: (node) => {
          children.push(node);
          if (node.id) byId.set(node.id, node);
        },
      },
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const node = createMockElement(tag);
        node.remove = () => {
          node._removed = true;
          byId.delete(node.id);
        };
        return node;
      },
    };
    globalThis.document = doc;
    globalThis.window = globalThis;
    globalThis.top = globalThis;

    syncFilterOverlay({ brightness: 100, contrast: 100, sepia: 0 }, true);
    assert.equal(byId.get(FILTER_OVERLAY_ID), undefined);

    syncFilterOverlay({ brightness: 92, contrast: 100, sepia: 15 }, true);
    assert.ok(byId.get(FILTER_OVERLAY_ID));

    syncFilterOverlay({ brightness: 100, contrast: 100, sepia: 0 }, true);
    assert.equal(byId.get(FILTER_OVERLAY_ID), undefined);
  });

  it('detects already-dark pages while ignoring Midnight early style', () => {
    const earlyStyle = { disabled: false };
    const html = { _computed: { backgroundColor: 'rgb(13, 17, 23)', colorScheme: 'dark' } };
    const body = { _computed: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark' } };
    globalThis.document = {
      documentElement: html,
      body,
      defaultView: { getComputedStyle: (el) => el._computed },
      getElementById: (id) => (id === 'midnight-early-style' ? earlyStyle : null),
    };

    assert.equal(detectAlreadyDark(), true);
    assert.equal(earlyStyle.disabled, false);

    html._computed.backgroundColor = 'rgb(255, 255, 255)';
    html._computed.colorScheme = 'light';
    body._computed.colorScheme = 'light';
    assert.equal(detectAlreadyDark(), false);
  });

  it('removes data-midnight-media when a site later applies a filter on already-dimmed media', () => {
    const img = createMockElement('img', {
      computed: { filter: 'none' },
    });
    let siteFilter = 'none';
    globalThis.getComputedStyle = (el) => ({
      filter: el.hasAttribute('data-midnight-media') && siteFilter === 'none'
        ? 'brightness(0.9)'
        : siteFilter,
    });

    classifyElement(img, theme, { mediaDim: 90 });
    assert.equal(img.getAttribute('data-midnight-media'), 'dim');

    // Site later applies spoiler blur while Midnight brightness rule was active
    siteFilter = 'blur(12px)';
    classifyElement(img, theme, { mediaDim: 90 });
    assert.equal(img.getAttribute('data-midnight-media'), null);
  });

  it('clears stale bg/gradient/text attributes and restores inline colors when a site changes styles dynamically', () => {
    let classColor = '#991b1b';
    let bg = 'rgb(255, 255, 255)';
    let bgImage = 'linear-gradient(to bottom, #ffffff, #f1f5f9)';

    const el = createMockElement('div');
    globalThis.getComputedStyle = () => ({
      backgroundColor: bg,
      backgroundImage: bgImage,
      color: el.style.getPropertyValue('color') || classColor,
    });

    classifyElement(el, theme, { mediaDim: 90 });
    assert.equal(el.getAttribute('data-midnight-bg'), 'surface');
    assert.equal(el.getAttribute('data-midnight-gradient'), '1');
    assert.equal(el.getAttribute('data-midnight-fg-boosted'), '1');

    // Site switches to dark background, removes gradient, and changes class color to white
    bg = 'rgb(15, 23, 42)';
    bgImage = 'none';
    classColor = 'rgb(255, 255, 255)';

    classifyElement(el, theme, { mediaDim: 90 });
    assert.equal(el.getAttribute('data-midnight-bg'), null);
    assert.equal(el.getAttribute('data-midnight-gradient'), null);
    assert.equal(el.getAttribute('data-midnight-fg-boosted'), null);
    assert.equal(el.style.getPropertyValue('color'), '');

    // Also verify if the site directly sets a new inline color, Midnight does not overwrite it with stale origColor
    el.style.setProperty('color', '#991b1b');
    classifyElement(el, theme, { mediaDim: 90 });
    assert.equal(el.getAttribute('data-midnight-fg-boosted'), '1');
    el.style.setProperty('color', 'rgb(255, 255, 255)');
    classifyElement(el, theme, { mediaDim: 90 });
    assert.equal(el.style.getPropertyValue('color'), 'rgb(255, 255, 255)');
  });

  it('cleans up ShadowRoot styles and attributes via cleanupRoot', () => {
    const shadowStyle = createMockElement('style', { id: 'midnight-engine-style' });
    const shadowCard = createMockElement('div', { attrs: { 'data-midnight-bg': 'surface' } });
    const shadowRoot = {
      getElementById: (id) => (id === 'midnight-engine-style' ? shadowStyle : null),
      querySelectorAll: (sel) => (sel === '[data-midnight-bg]' ? [shadowCard] : []),
    };

    cleanupRoot(shadowRoot);
    assert.equal(shadowStyle._removed, true);
    assert.equal(shadowCard.hasAttribute('data-midnight-bg'), false);
  });

  it('tears down engine when host is removed from forcedSites on an already-dark page', async () => {
    let messageHandler = null;
    const removedIds = [];
    const byId = new Map();
    const html = createMockElement('html', {
      computed: { backgroundColor: 'rgb(13, 17, 23)', colorScheme: 'dark', backgroundImage: 'none', color: 'rgb(240, 246, 252)' },
    });
    html.querySelectorAll = () => [];
    const body = createMockElement('body', {
      computed: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark', backgroundImage: 'none', color: 'rgb(240, 246, 252)' },
    });
    const head = { appendChild: (node) => { if (node.id) byId.set(node.id, node); } };

    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.location = { hostname: 'github.com' };
    globalThis.document = {
      documentElement: html,
      body,
      head,
      defaultView: { getComputedStyle: (el) => el._computed },
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const node = createMockElement(tag);
        node.remove = () => {
          removedIds.push(node.id);
          byId.delete(node.id);
        };
        return node;
      },
      querySelectorAll: () => [],
    };
    globalThis.chrome = {
      runtime: {
        onMessage: { addListener: (fn) => { messageHandler = fn; } },
      },
      storage: {
        local: { get: async (d) => ({ ...d, enabled: false }) },
      },
    };

    await import(`../src/content/engine.js?t=${Date.now()}`);
    assert.ok(typeof messageHandler === 'function');

    // Force Midnight ON on a natively dark site
    messageHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', forcedSites: ['github.com'], companionEnabled: false } });
    assert.ok(byId.get('midnight-engine-style'));

    // Remove host from forcedSites (Auto-Skip): engine must tear down
    messageHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', forcedSites: [], companionEnabled: false } });
    assert.equal(byId.get('midnight-engine-style'), undefined);
    assert.ok(removedIds.includes('midnight-engine-style'));

    delete globalThis.chrome;
    delete globalThis.location;
  });

  it('skips descendants of #midnight-anime-buddy during classifyElement', () => {
    const buddyImg = createMockElement('img', {
      computed: { filter: 'none' },
      closestMatch: (sel) => (sel === '#midnight-anime-buddy' ? {} : null),
    });
    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(buddyImg, theme, { mediaDim: 90 });
    assert.equal(buddyImg.getAttribute('data-midnight-media'), null);
  });

  it('prevents early.js from re-injecting onto already-dark pages once engine.js owns the page', async () => {
    let earlyMsgHandler = null;
    const byId = new Map();
    const html = createMockElement('html');
    html.appendChild = (node) => { if (node.id) byId.set(node.id, node); };

    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.location = { hostname: 'github.com' };
    globalThis.document = {
      documentElement: html,
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const node = createMockElement(tag);
        node.remove = () => byId.delete(node.id);
        return node;
      },
    };
    globalThis.chrome = {
      runtime: {
        onMessage: { addListener: (fn) => { earlyMsgHandler = fn; } },
      },
      storage: {
        local: { get: async (d) => ({ ...d, enabled: false }) },
      },
    };

    globalThis.__midnightEngineOwned = true;
    await import(`../src/content/early.js?t=${Date.now()}`);
    assert.ok(typeof earlyMsgHandler === 'function');

    earlyMsgHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', disabledSites: [] } });
    assert.equal(byId.get('midnight-early-style'), undefined);

    delete globalThis.chrome;
    delete globalThis.location;
  });

  it('normalizes www. and file:// in isSiteInList and detects transparent child iframes', async () => {
    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.location = { protocol: 'https:', hostname: 'www.example.com' };
    assert.equal(isSiteInList(['example.com']), true);

    globalThis.location = { protocol: 'file:', hostname: '' };
    assert.equal(isSiteInList(['file://']), true);

    const frameWin = {};
    globalThis.window = frameWin;
    globalThis.location = { protocol: 'https:', hostname: 'embed.example.com' };
    const earlyStyle = { disabled: false };
    globalThis.document = {
      documentElement: { _computed: { backgroundColor: 'rgba(0, 0, 0, 0)', backgroundImage: 'none' } },
      body: { _computed: { backgroundColor: 'transparent', backgroundImage: 'none' } },
      defaultView: { getComputedStyle: (el) => el._computed },
      getElementById: (id) => (id === 'midnight-early-style' ? earlyStyle : null),
    };
    assert.equal(isTransparentChildFrame(), true);
    assert.equal(earlyStyle.disabled, false);

    globalThis.document.body._computed.backgroundColor = 'rgb(255, 255, 255)';
    assert.equal(isTransparentChildFrame(), false);

    // Opaque child iframes still receive early anti-flash style.
    const iframeById = new Map();
    const iframeHtml = createMockElement('html');
    iframeHtml.appendChild = (node) => { if (node.id) iframeById.set(node.id, node); };
    let iframeMsgHandler = null;
    globalThis.document = {
      documentElement: iframeHtml,
      getElementById: (id) => iframeById.get(id) ?? null,
      createElement: (tag) => createMockElement(tag),
    };
    globalThis.chrome = {
      runtime: { onMessage: { addListener: (fn) => { iframeMsgHandler = fn; } } },
      storage: { local: { get: async (d) => ({ ...d, enabled: false }) } },
    };
    await import(`../src/content/early.js?iframe=${Date.now()}`);
    iframeMsgHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', disabledSites: [] } });
    assert.ok(iframeById.get('midnight-early-style'));

    delete globalThis.chrome;
    delete globalThis.location;
  });

  it('prevents early.js from re-injecting styles on an already-dark skipped page', async () => {
    let storageListener = null;
    const byId = new Map();
    const html = createMockElement('html', {
      computed: { backgroundColor: 'rgb(13, 17, 23)', colorScheme: 'dark', backgroundImage: 'none', color: 'rgb(240, 246, 252)' },
    });
    html.appendChild = (node) => { if (node.id) byId.set(node.id, node); };
    html.querySelectorAll = () => [];
    const body = createMockElement('body', {
      computed: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark', backgroundImage: 'none', color: 'rgb(240, 246, 252)' },
    });
    const doc = {
      documentElement: html,
      body,
      head: { appendChild: (node) => { if (node.id) byId.set(node.id, node); } },
      defaultView: { getComputedStyle: (el) => el._computed },
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const node = createMockElement(tag);
        node.remove = () => byId.delete(node.id);
        return node;
      },
      querySelectorAll: () => [],
    };
    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.location = { protocol: 'https:', hostname: 'github.com' };
    globalThis.document = doc;
    globalThis.chrome = {
      runtime: { onMessage: { addListener: () => {} } },
      storage: {
        onChanged: { addListener: (fn) => { storageListener = fn; } },
        local: { get: async (d) => ({ ...d, enabled: true, themeId: 'dracula', companionEnabled: false }) },
      },
    };

    await import(`../src/content/engine.js?earlyskip=${Date.now()}`);
    await import(`../src/content/early.js?earlyskip=${Date.now()}`);
    assert.ok(typeof storageListener === 'function');

    await storageListener();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(byId.get('midnight-early-style'), undefined);

    delete globalThis.chrome;
    delete globalThis.location;
  });
});
