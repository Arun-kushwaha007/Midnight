import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getTheme } from '../src/themes.js';
import { classifyElement, cleanupRoot } from '../src/content/dom-helpers.js';
import { notifyActiveTab } from '../src/popup/popup-helpers.js';

function createMockStyle(initial = {}) {
  const values = new Map(Object.entries(initial));
  const priorities = new Map();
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

function createMockEl(tagName, { computed = {}, attrs = {}, id = '', closestMatch = null } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  return {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    id,
    dataset: {},
    style: createMockStyle(),
    _computed: computed,
    parentElement: null,
    getAttribute: (n) => (attrMap.has(n) ? attrMap.get(n) : null),
    setAttribute: (n, v) => attrMap.set(n, String(v)),
    hasAttribute: (n) => attrMap.has(n),
    removeAttribute: (n) => attrMap.delete(n),
    closest: (sel) => (typeof closestMatch === 'function' ? closestMatch(sel) : null),
    getRootNode: () => null,
    remove() {},
  };
}

describe('CSS & DOM Helper Regressions', () => {
  const theme = getTheme('dracula');

  it('styles.css defines [data-midnight-text="primary"] and [data-midnight-text="muted"] rules', () => {
    const css = fs.readFileSync('src/content/styles.css', 'utf8');
    assert.match(css, /\[data-midnight-text="primary"\]\s*\{[^}]*color:\s*var\(--midnight-text\)\s*!important/);
    assert.match(css, /\[data-midnight-text="muted"\]\s*\{[^}]*color:\s*var\(--midnight-text-muted\)\s*!important/);
  });

  it('does not convert background of <div role="img"> and converts light buttons inside <pre>', () => {
    const roleImgDiv = createMockEl('div', {
      attrs: { role: 'img' },
      computed: { backgroundColor: '#ffffff', backgroundImage: 'linear-gradient(#fff, #eee)', color: '#111111', filter: 'none' },
    });
    const preEl = createMockEl('pre', {
      computed: { backgroundColor: 'transparent', backgroundImage: 'linear-gradient(#fff, #f1f5f9)', color: '#111111' },
      closestMatch: (sel) => (sel.includes('pre') ? {} : null),
    });
    const copyBtn = createMockEl('button', {
      computed: { backgroundColor: '#ffffff', backgroundImage: 'none', color: '#111111' },
      closestMatch: (sel) => (sel.includes('pre') ? {} : null),
    });

    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(roleImgDiv, theme, { mediaDim: 90 });
    classifyElement(preEl, theme, { mediaDim: 90 });
    classifyElement(copyBtn, theme, { mediaDim: 90 });

    assert.equal(roleImgDiv.getAttribute('data-midnight-media'), 'dim');
    assert.equal(roleImgDiv.getAttribute('data-midnight-bg'), null);
    assert.equal(roleImgDiv.getAttribute('data-midnight-gradient'), null);

    assert.equal(preEl.getAttribute('data-midnight-gradient'), '1');
    assert.equal(copyBtn.getAttribute('data-midnight-bg'), 'surface');
    assert.equal(copyBtn.getAttribute('data-midnight-text'), 'primary');
  });

  it('marks saturated elements and cleans up data-midnight-saturated on cleanupRoot', () => {
    const satSpan = createMockEl('span', {
      computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#991b1b' },
    });
    globalThis.getComputedStyle = (el) => el._computed;
    classifyElement(satSpan, theme, { mediaDim: 90 });
    assert.equal(satSpan.getAttribute('data-midnight-saturated'), '1');

    const root = {
      getElementById: () => null,
      querySelectorAll: (sel) => (sel === '[data-midnight-saturated]' ? [satSpan] : []),
    };
    cleanupRoot(root);
    assert.equal(satSpan.hasAttribute('data-midnight-saturated'), false);
  });
});

describe('Engine Lifecycle & Popup Injection Regressions', () => {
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

  it('guards against duplicate injection, refreshes pageAlreadyDark when inactive, and prunes disconnected ShadowRoots', async () => {
    let listenerCount = 0;
    let messageHandler = null;
    let obsDisconnects = 0;
    const byId = new Map();

    const html = createMockEl('html', {
      computed: { backgroundColor: 'rgb(255, 255, 255)', colorScheme: 'light', backgroundImage: 'none', color: 'rgb(17, 17, 17)' },
    });
    const shadowHost = { isConnected: true };
    const disconnectedShadow = {
      host: shadowHost,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild() {},
    };
    html.shadowRoot = disconnectedShadow;
    html.querySelectorAll = () => [];

    const body = createMockEl('body', {
      computed: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'light', backgroundImage: 'none', color: 'rgb(17, 17, 17)' },
    });

    const doc = {
      documentElement: html,
      body,
      head: { appendChild: (n) => { if (n.id) byId.set(n.id, n); } },
      defaultView: { getComputedStyle: (el) => el._computed },
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const n = createMockEl(tag);
        n.remove = () => byId.delete(n.id);
        return n;
      },
      querySelectorAll: () => [],
    };

    globalThis.MutationObserver = class {
      observe() {}
      disconnect() { obsDisconnects += 1; }
    };
    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.location = { protocol: 'https:', hostname: 'example.com' };
    globalThis.document = doc;
    globalThis.chrome = {
      runtime: {
        onMessage: {
          addListener: (fn) => {
            listenerCount += 1;
            messageHandler = fn;
          },
        },
      },
      storage: {
        local: { get: async (d) => ({ ...d, enabled: false }) },
      },
    };

    await import(`../src/content/engine.js?reg1=${Date.now()}`);
    await import(`../src/content/engine.js?reg2=${Date.now()}`);
    assert.equal(listenerCount, 1);

    let statusReply = null;
    messageHandler({ type: 'GET_PAGE_STATUS' }, {}, (res) => { statusReply = res; });
    assert.equal(statusReply?.alreadyDark, false);

    html._computed.backgroundColor = 'rgb(13, 17, 23)';
    messageHandler({ type: 'GET_PAGE_STATUS' }, {}, (res) => { statusReply = res; });
    assert.equal(statusReply?.alreadyDark, true);

    html._computed.backgroundColor = 'rgb(255, 255, 255)';
    messageHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'dracula', companionEnabled: false } });
    await new Promise((r) => setTimeout(r, 20));

    shadowHost.isConnected = false;
    messageHandler({ type: 'SETTINGS_UPDATED', settings: { enabled: true, themeId: 'nord', companionEnabled: false } });
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(obsDisconnects >= 1);

    delete globalThis.MutationObserver;
  });

  it('coalesces concurrent scripting.executeScript fallback injections per tab in notifyActiveTab', async () => {
    let executeCount = 0;
    let sendAttempt = 0;
    let injected = false;

    globalThis.chrome = {
      tabs: {
        query: async () => [{ id: 42, url: 'https://example.com' }],
        sendMessage: async () => {
          sendAttempt += 1;
          if (!injected) throw new Error('Receiving end does not exist');
        },
      },
      scripting: {
        executeScript: async () => {
          executeCount += 1;
          await new Promise((r) => setTimeout(r, 25));
          injected = true;
        },
      },
    };

    await Promise.all([
      notifyActiveTab({ contrast: 110 }),
      notifyActiveTab({ contrast: 120 }),
      notifyActiveTab({ contrast: 130 }),
    ]);

    assert.equal(executeCount, 1);
    assert.ok(sendAttempt >= 4);
    delete globalThis.chrome;
  });
});
