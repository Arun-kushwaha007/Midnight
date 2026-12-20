import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getTheme } from '../src/themes.js';
import { syncAnimeBuddy, removeAnimeBuddy } from '../src/content/companion.js';

describe('Popup Accessibility & Companion Lifecycle Fixes', () => {
  it('popup.html labels #toggle-companion and inline SVGs, and popup.css styles its :focus-visible ring', () => {
    const html = fs.readFileSync('src/popup/popup.html', 'utf8');
    const css = fs.readFileSync('src/popup/popup.css', 'utf8');
    assert.match(html, /<input[^>]*id="toggle-companion"[^>]*aria-label="[^"]+"/);
    assert.match(html, /class="mascot-svg"\s+aria-hidden="true"/);
    assert.match(css, /\.compact-switch\s+input:focus-visible\s*\+\s*\.compact-track/);
  });

  it('resets dismissed state on toggle/change, preserves position on resize, falls back to SVG on error, and handles click/repeat', () => {
    const byId = new Map();
    let mountCount = 0;
    let speechCount = 0;

    const makeNode = (tag) => {
      const listeners = new Map();
      const children = [];
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        dataset: {},
        children,
        classList: { add() {}, remove() {}, toggle() {} },
        style: {
          _props: {},
          setProperty(k, v) { this[k] = v; this._props[k] = v; },
        },
        setAttribute() {},
        appendChild: (c) => { children.push(c); return c; },
        replaceChildren: () => { children.length = 0; },
        replaceWith: (replacement) => {
          node._replacedWith = replacement;
        },
        addEventListener: (ev, fn) => listeners.set(ev, fn),
        _trigger: (ev, arg = {}) => listeners.get(ev)?.(arg),
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 100, top: 100, right: 168, bottom: 168, width: 68, height: 68 }),
        remove: () => byId.delete(node.id),
      };
      return node;
    };

    const shadowRoot = makeNode('shadow');
    let createdImg = null;
    let createdHost = null;
    let createdBtn = null;
    let createdClose = null;

    globalThis.window = { innerWidth: 800, innerHeight: 600, addEventListener() {}, removeEventListener() {} };
    globalThis.top = globalThis.window;
    globalThis.DOMParser = class {
      parseFromString() { return { documentElement: makeNode('svg') }; }
    };
    globalThis.document = {
      body: { appendChild: (n) => { if (n.id) byId.set(n.id, n); mountCount += 1; } },
      getElementById: (id) => byId.get(id) ?? null,
      importNode: (n) => n,
      createElement: (tag) => {
        const n = makeNode(tag);
        if (tag === 'div' && !createdHost) {
          createdHost = n;
          n.attachShadow = () => shadowRoot;
        } else if (tag === 'img') {
          createdImg = n;
        } else if (tag === 'button') {
          if (!createdBtn) createdBtn = n;
          else if (!createdClose) createdClose = n;
        }
        return n;
      },
    };
    globalThis.speechSynthesis = { getVoices: () => [], cancel() {}, speak() { speechCount += 1; } };
    globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };

    const theme = getTheme('dracula');
    syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'demonslayer', companionSize: 68 });
    assert.equal(mountCount, 1);

    createdHost.style.left = '200px';
    createdHost.style.top = '150px';
    syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'demonslayer', companionSize: 84 });
    assert.equal(mountCount, 1);
    assert.equal(createdHost.style['--midnight-buddy-size'], '84px');
    assert.equal(createdHost.style.left, '200px');

    createdImg._trigger('error');
    assert.equal(createdImg._replacedWith?.tagName, 'SVG');

    createdBtn._trigger('keydown', { key: 'Enter', repeat: true, preventDefault() {} });
    assert.equal(speechCount, 0);
    createdBtn._trigger('click', { target: createdBtn });
    assert.equal(speechCount, 1);
    createdBtn._trigger('pointerdown', { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 });
    createdBtn._trigger('pointerup', {});
    createdBtn._trigger('click', { target: createdBtn });
    assert.equal(speechCount, 2);

    createdClose._trigger('click', { stopPropagation() {} });
    assert.equal(byId.get('midnight-anime-buddy'), undefined);
    syncAnimeBuddy(true, theme, { companionEnabled: false, companionId: 'demonslayer' });
    createdHost = null; createdBtn = null; createdClose = null;
    syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'demonslayer' });
    assert.ok(byId.get('midnight-anime-buddy'));

    removeAnimeBuddy();
    delete globalThis.DOMParser;
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.document;
    delete globalThis.window;
    delete globalThis.top;
  });
});
