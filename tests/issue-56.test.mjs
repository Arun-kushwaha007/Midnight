import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { renderPopupPreview } from '../src/popup/popup-preview.js';

function makeMockEl(tag = 'div') {
  const classes = new Set();
  const children = [];
  return {
    tagName: tag.toUpperCase(),
    textContent: '',
    style: { filter: '', setProperty() {} },
    classList: {
      toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
      contains: (c) => classes.has(c),
    },
    replaceChildren: (...nodes) => { children.length = 0; children.push(...nodes); },
    appendChild: (n) => children.push(n),
    cloneNode() { return makeMockEl(tag); },
  };
}

describe('Issue #56: Engine Auto Mode, dark-watch, storage filter & popup sync', () => {
  beforeEach(() => {
    for (const k of ['chrome', 'browser', 'document', 'window', 'top', 'location', '__midnightEngineOwned', '__midnightEngineDocs', '__midnightDarkSkippedDocs', 'MutationObserver']) {
      delete globalThis[k];
    }
  });

  it('engine.js filters storage.onChanged, respects resolveEffectiveEnabled in watchPageDarkMode, and checks pageAlreadyDark === null', () => {
    const src = fs.readFileSync('src/content/engine.js', 'utf8');
    assert.match(src, /resolveEffectiveEnabled\(currentSettings\)/);
    assert.match(src, /__midnightUseLocal/);
    assert.match(src, /!isActive \|\| pageAlreadyDark === null/);
  });

  it('engine.js attaches/detaches matchMedia listener for autoMode=os and reacts to live OS changes', async () => {
    let mediaChangeListener = null;
    let prefersDark = false;
    let messageHandler = null;
    let storageListener = null;
    let syncGets = 0;
    const byId = new Map();

    const makeStyleEl = (tag) => {
      const attrs = new Map();
      const props = new Map();
      const node = {
        nodeType: 1,
        tagName: tag.toUpperCase(),
        id: '',
        textContent: '',
        style: {
          setProperty: (k, v) => props.set(k, v),
          removeProperty: (k) => props.delete(k),
          getPropertyValue: (k) => props.get(k) ?? '',
          [Symbol.iterator]: () => props.keys(),
        },
        getAttribute: (k) => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        hasAttribute: (k) => attrs.has(k),
        removeAttribute: (k) => attrs.delete(k),
        closest: () => null,
        getRootNode: () => null,
        querySelectorAll: () => [],
        appendChild: (n) => { if (n.id) byId.set(n.id, n); },
        remove: () => byId.delete(node.id),
      };
      return node;
    };

    const html = makeStyleEl('html');
    html._computed = { backgroundColor: 'rgb(255, 255, 255)', colorScheme: 'light', backgroundImage: 'none', color: 'rgb(17, 17, 17)' };
    const body = makeStyleEl('body');
    body._computed = { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'light', backgroundImage: 'none', color: 'rgb(17, 17, 17)' };

    globalThis.window = {
      matchMedia: () => ({
        get matches() { return prefersDark; },
        addEventListener: (ev, fn) => { if (ev === 'change') mediaChangeListener = fn; },
        removeEventListener: (ev, fn) => { if (ev === 'change' && mediaChangeListener === fn) mediaChangeListener = null; },
      }),
    };
    globalThis.top = globalThis.window;
    globalThis.location = { protocol: 'https:', hostname: 'example.com' };
    globalThis.document = {
      documentElement: html,
      body,
      head: { appendChild: (n) => { if (n.id) byId.set(n.id, n); } },
      defaultView: { getComputedStyle: (el) => el._computed },
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => makeStyleEl(tag),
      querySelectorAll: () => [],
    };
    globalThis.MutationObserver = class {
      observe() {}
      disconnect() {}
    };
    globalThis.chrome = {
      runtime: { onMessage: { addListener: (fn) => { messageHandler = fn; } } },
      storage: {
        sync: {
          get: async (d) => {
            syncGets += 1;
            return { ...d, enabled: false, autoMode: 'os', themeId: 'dracula', companionEnabled: false };
          },
        },
        local: { get: async (d) => ({ ...d, __midnightUseLocal: false }) },
        onChanged: { addListener: (fn) => { storageListener = fn; } },
      },
    };

    await import(`../src/content/engine.js?i56=${Date.now()}`);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(typeof mediaChangeListener, 'function');
    assert.equal(byId.has('midnight-engine-style'), false);

    // OS switches to dark -> Midnight turns ON automatically
    prefersDark = true;
    mediaChangeListener();
    assert.equal(byId.has('midnight-engine-style'), true);

    // OS switches back to light -> Midnight tears down cleanly
    prefersDark = false;
    mediaChangeListener();
    assert.equal(byId.has('midnight-engine-style'), false);

    // Storage filtering ignores session & __midnightUseLocal-only noise
    const beforeFilter = syncGets;
    storageListener({ foo: { newValue: 1 } }, 'session');
    storageListener({ __midnightUseLocal: { newValue: true } }, 'local');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(syncGets, beforeFilter);

    // Leaving autoMode=os detaches matchMedia listener
    messageHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: false, autoMode: 'manual', companionEnabled: false } });
    assert.equal(mediaChangeListener, null);
  });

  it('popup-preview uses resolveEffectiveEnabled for autoMode=os and popup.js checks it for already-dark banner', () => {
    const props = new Map();
    const bodyClasses = new Set();
    globalThis.window = { matchMedia: () => ({ matches: true }) };
    globalThis.document = {
      documentElement: { style: { setProperty: (k, v) => props.set(k, v) } },
      body: {
        classList: {
          toggle: (c, force) => (force ? bodyClasses.add(c) : bodyClasses.delete(c)),
        },
      },
    };

    const previewBadge = makeMockEl('span');
    const statusCaption = makeMockEl('span');
    renderPopupPreview({
      settings: { enabled: false, autoMode: 'os', themeId: 'nord', contrast: 100, brightness: 100, mediaDim: 90, sepia: 0, companionEnabled: false, disabledSites: [], forcedSites: [] },
      activeHostname: 'example.com',
      pageStatus: { alreadyDark: false },
      defaultMediaNodes: [],
      els: {
        previewViewport: makeMockEl(),
        previewMedia: makeMockEl(),
        previewThemeName: makeMockEl('span'),
        previewBadge,
        statusCaption,
      },
    });
    assert.equal(previewBadge.textContent, 'ON');
    assert.equal(bodyClasses.has('is-enabled'), true);
    assert.match(statusCaption.textContent, /Nord active/);

    const popupSrc = fs.readFileSync('src/popup/popup.js', 'utf8');
    assert.match(popupSrc, /resolveEffectiveEnabled\(settings\)/);
  });
});
