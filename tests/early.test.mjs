import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

function createMockElement(tagName) {
  const attrs = new Map();
  return {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id: '',
    textContent: '',
    style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
    getAttribute: (k) => attrs.get(k) ?? null,
    setAttribute: (k, v) => attrs.set(k, String(v)),
    hasAttribute: (k) => attrs.has(k),
    removeAttribute: (k) => attrs.delete(k),
    appendChild() {},
    remove() {},
    querySelectorAll: () => [],
  };
}

describe('early.js anti-flash injection', () => {
  beforeEach(() => {
    delete globalThis.chrome;
    delete globalThis.browser;
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.top;
    delete globalThis.location;
    delete globalThis.__midnightEngineOwned;
    delete globalThis.__midnightEngineDocs;
    delete globalThis.__midnightDarkSkippedDocs;
  });

  it('skips child about:blank iframes', async () => {
    let earlyMsgHandler = null;
    const byId = new Map();
    const html = createMockElement('html');
    html.appendChild = (node) => { if (node.id) byId.set(node.id, node); };

    globalThis.window = { id: 'child' };
    globalThis.top = { id: 'top' };
    globalThis.location = { protocol: 'about:', hostname: '' };
    globalThis.document = {
      documentElement: html,
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => createMockElement(tag),
    };
    globalThis.chrome = {
      runtime: { onMessage: { addListener: (fn) => { earlyMsgHandler = fn; } } },
      storage: { local: { get: async (d) => ({ ...d, enabled: false }) } },
    };

    await import(`../src/content/early.js?blank=${Date.now()}`);
    earlyMsgHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', disabledSites: [] } });
    assert.equal(byId.get('midnight-early-style'), undefined);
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
      runtime: { onMessage: { addListener: (fn) => { earlyMsgHandler = fn; } } },
      storage: { local: { get: async (d) => ({ ...d, enabled: false }) } },
    };

    globalThis.__midnightEngineOwned = true;
    await import(`../src/content/early.js?owned=${Date.now()}`);
    earlyMsgHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', disabledSites: [] } });
    assert.equal(byId.get('midnight-early-style'), undefined);
  });

  it('prevents early.js from re-injecting styles on an already-dark skipped page', async () => {
    let storageListener = null;
    const byId = new Map();
    const html = createMockElement('html');
    html._computed = { backgroundColor: 'rgb(13, 17, 23)', colorScheme: 'dark', backgroundImage: 'none', color: 'rgb(240, 246, 252)' };
    html.appendChild = (node) => { if (node.id) byId.set(node.id, node); };
    const body = createMockElement('body');
    body._computed = { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'dark', backgroundImage: 'none', color: 'rgb(240, 246, 252)' };

    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.location = { protocol: 'https:', hostname: 'github.com' };
    globalThis.document = {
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
    globalThis.chrome = {
      runtime: { onMessage: { addListener: () => {} } },
      storage: {
        onChanged: { addListener: (fn) => { storageListener = fn; } },
        local: { get: async (d) => ({ ...d, enabled: true, themeId: 'dracula', companionEnabled: false }) },
      },
    };

    await import(`../src/content/engine.js?earlyskip=${Date.now()}`);
    await import(`../src/content/early.js?earlyskip=${Date.now()}`);
    await storageListener();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(byId.get('midnight-early-style'), undefined);
  });
});
