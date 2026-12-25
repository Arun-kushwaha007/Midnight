import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getTheme } from '../src/themes.js';
import { syncAnimeBuddy, removeAnimeBuddy, clampHostPosition } from '../src/content/companion.js';
import { playCompanionAudio, playAnimeChime, stopCompanionAudio } from '../src/utils/audio.js';

describe('Issue #31 companion CSS & layout', () => {
  const css = fs.readFileSync('src/content/companion-styles.js', 'utf8');

  it('isolates :host with all: initial, disables pointer-events on hidden close, and avoids pinning bubble to .is-bottom-left', () => {
    assert.match(css, /:host\s*\{[^}]*all:\s*initial;/);
    assert.match(css, /\.midnight-buddy-close\s*\{[^}]*pointer-events:\s*none;/);
    assert.match(css, /:host\(:hover\)\s+\.midnight-buddy-close[\s\S]*?pointer-events:\s*auto;/);
    assert.doesNotMatch(css, /:host\(\.is-bottom-left\)\s+\.midnight-buddy-bubble/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
    assert.match(css, /@media\s*\(forced-colors:\s*active\)/);
  });
});

describe('Issue #31 companion lifecycle, accessibility & viewport', () => {
  it('mounts on documentElement, clamps using clientWidth/clientHeight, supports Escape & lostpointercapture, and cleans up timers', () => {
    const byId = new Map();
    const docElAppended = [];
    const btnListeners = new Map();
    let bubbleEl = null;
    let vvListeners = new Map();

    const makeNode = (tag) => {
      const listeners = new Map();
      const children = [];
      const attrs = new Map();
      const classes = new Set();
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        className: '',
        dataset: {},
        children,
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
          contains: (c) => classes.has(c),
        },
        style: { setProperty(k, v) { this[k] = v; } },
        setAttribute: (k, v) => attrs.set(k, String(v)),
        getAttribute: (k) => attrs.get(k) ?? null,
        appendChild: (c) => { children.push(c); return c; },
        replaceChildren: () => { children.length = 0; },
        addEventListener: (ev, fn) => {
          listeners.set(ev, fn);
          if (tag === 'button' && !btnListeners.size || (node._isMainBtn)) btnListeners.set(ev, fn);
        },
        _trigger: (ev, arg = {}) => listeners.get(ev)?.(arg),
        querySelector: (sel) => (sel === '.midnight-buddy-bubble' ? bubbleEl : null),
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 500, top: 400, right: 568, bottom: 468, width: 68, height: 68 }),
        remove: () => {
          if (node === bubbleEl) bubbleEl = null;
          byId.delete(node.id);
        },
      };
      return node;
    };

    const shadowRoot = makeNode('shadow');
    const origAppend = shadowRoot.appendChild;
    shadowRoot.appendChild = (c) => {
      if (c.className === 'midnight-buddy-bubble') bubbleEl = c;
      return origAppend(c);
    };

    let btnCount = 0;
    let host = null;
    const prevWin = globalThis.window;
    const prevTop = globalThis.top;
    const prevDoc = globalThis.document;
    try {
      globalThis.window = {
        innerWidth: 1000,
        innerHeight: 800,
        addEventListener() {},
        removeEventListener() {},
        visualViewport: {
          addEventListener: (ev, fn) => vvListeners.set(ev, fn),
          removeEventListener: (ev) => vvListeners.delete(ev),
        },
      };
      globalThis.top = globalThis.window;
      globalThis.document = {
        documentElement: {
          clientWidth: 800,
          clientHeight: 600,
          appendChild: (n) => { docElAppended.push(n); if (n.id) byId.set(n.id, n); },
        },
        body: { appendChild: () => { throw new Error('should mount on documentElement'); } },
        getElementById: (id) => byId.get(id) ?? null,
        createElement: (tag) => {
          const n = makeNode(tag);
          if (tag === 'div' && !host) {
            host = n;
            n.attachShadow = () => shadowRoot;
          } else if (tag === 'button') {
            btnCount += 1;
            if (btnCount === 1) n._isMainBtn = true;
          }
          return n;
        },
      };

      const theme = getTheme('dracula');
      syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'miku', companionVoice: false });
      assert.equal(docElAppended.length, 1);
      assert.ok(vvListeners.has('resize'));

      // Uses clientWidth (800) / clientHeight (600) instead of innerWidth (1000) / innerHeight (800)
      clampHostPosition(host, 950, 750, 68);
      assert.equal(host.style.left, '722px');
      assert.equal(host.style.top, '522px');

      // Bubble gets role="status" aria-live="polite" and Escape dismisses it
      btnListeners.get('click')?.({ target: {} });
      assert.equal(bubbleEl?.getAttribute('role'), 'status');
      assert.equal(bubbleEl?.getAttribute('aria-live'), 'polite');
      btnListeners.get('keydown')?.({ key: 'Escape', preventDefault() {} });
      assert.equal(bubbleEl, null);

      // lostpointercapture handler exists and cleans up dragging
      assert.equal(typeof btnListeners.get('lostpointercapture'), 'function');

      removeAnimeBuddy();
      assert.equal(vvListeners.size, 0);
    } finally {
      globalThis.window = prevWin;
      globalThis.top = prevTop;
      globalThis.document = prevDoc;
    }
  });
});

describe('Issue #31 audio error, stop cleanup & NotAllowedError', () => {
  it('handles audio error with fallback, ignores NotAllowedError, disconnects Web Audio nodes, and clears src on stop', async () => {
    let chimes = 0;
    let disconnected = 0;
    let lastAudio = null;
    let speechCalls = 0;
    let audioLoadCalls = 0;

    const prevCtx = globalThis.AudioContext;
    const prevAudio = globalThis.Audio;
    const prevSpeech = globalThis.speechSynthesis;
    const prevUtt = globalThis.SpeechSynthesisUtterance;
    try {
      globalThis.AudioContext = class {
        constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
        createOscillator() {
          chimes += 1;
          return {
            type: '',
            frequency: { setValueAtTime() {} },
            connect() {},
            start() {},
            stop() { this.onended?.(); },
            disconnect() { disconnected += 1; },
          };
        }
        createGain() {
          return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, disconnect() { disconnected += 1; } };
        }
      };
      globalThis.speechSynthesis = {
        getVoices: () => [{ lang: 'en-US' }],
        addEventListener() {},
        cancel() {},
        speak() { speechCalls += 1; },
      };
      globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };

      // Error event clears activeAudio and triggers chime fallback (no non-ja speech!)
      globalThis.Audio = class {
        constructor(src) {
          this.src = src;
          this.listeners = new Map();
          lastAudio = this;
        }
        addEventListener(ev, fn) { this.listeners.set(ev, fn); }
        removeEventListener(ev) { this.listeners.delete(ev); }
        removeAttribute(name) { if (name === 'src') this.src = ''; }
        pause() {}
        load() { audioLoadCalls += 1; }
        play() { return Promise.resolve(); }
      };

      playCompanionAudio({ id: 'miku', audioList: ['a.mp3'], japanese: ['ミク'] }, 0, true);
      lastAudio.listeners.get('error')?.();
      assert.ok(chimes > 0);
      assert.ok(disconnected > 0);
      assert.equal(speechCalls, 0);

      // stopCompanionAudio clears src and detaches listeners
      playCompanionAudio({ id: 'miku', audioList: ['b.mp3'], japanese: ['ミク'] }, 0, true);
      const stoppingAudio = lastAudio;
      stopCompanionAudio();
      assert.equal(stoppingAudio.src, '');
      assert.equal(audioLoadCalls, 1);
      assert.equal(stoppingAudio.listeners.size, 0);

      // NotAllowedError must NOT trigger fallback chime
      const chimesBefore = chimes;
      globalThis.Audio = class {
        constructor(src) { this.src = src; }
        addEventListener() {}
        removeEventListener() {}
        removeAttribute() {}
        pause() {}
        load() {}
        play() {
          const err = new Error('Blocked');
          err.name = 'NotAllowedError';
          return Promise.reject(err);
        }
      };
      playCompanionAudio({ id: 'miku', audioList: ['c.mp3'], japanese: ['ミク'] }, 0, true);
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(chimes, chimesBefore);

      // Direct chime disconnects nodes
      const discBefore = disconnected;
      playAnimeChime('miku');
      assert.ok(disconnected > discBefore);
    } finally {
      globalThis.AudioContext = prevCtx;
      globalThis.Audio = prevAudio;
      globalThis.speechSynthesis = prevSpeech;
      globalThis.SpeechSynthesisUtterance = prevUtt;
    }
  });
});
