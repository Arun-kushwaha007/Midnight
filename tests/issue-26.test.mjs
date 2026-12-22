import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { getTheme } from '../src/themes.js';
import { parseColor, getContrastRatio } from '../src/utils/color.js';
import { classifyElement, collectMutationRoots } from '../src/content/dom-helpers.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeStyle(onChange) {
  const values = new Map();
  const priorities = new Map();
  return {
    getPropertyValue: (p) => values.get(p) ?? '',
    getPropertyPriority: (p) => priorities.get(p) ?? '',
    setProperty: (p, v, pr = '') => { values.set(p, v); priorities.set(p, pr); onChange?.(); },
    removeProperty: (p) => { values.delete(p); priorities.delete(p); onChange?.(); },
  };
}

/** Minimal element tree. tag is kept as given so SVG can use lowercase names. */
function makeEl(tag, { computed = {}, parent = null, ns = null, attrs = {} } = {}) {
  const attrMap = new Map(Object.entries(attrs));
  const el = {
    nodeType: 1,
    tagName: tag,
    namespaceURI: ns,
    id: '',
    parentElement: parent,
    children: [],
    _computed: computed,
    _attrs: attrMap,
    getAttribute: (n) => (attrMap.has(n) ? attrMap.get(n) : null),
    setAttribute: (n, v) => attrMap.set(n, String(v)),
    hasAttribute: (n) => attrMap.has(n),
    removeAttribute: (n) => attrMap.delete(n),
    getRootNode: () => null,
    closest(sel) {
      const parts = sel.split(',').map((s) => s.trim());
      for (let n = el; n; n = n.parentElement) {
        for (const p of parts) {
          if (p.startsWith('[') && n.hasAttribute(p.slice(1, -1))) return n;
          if (!p.startsWith('[') && n.tagName.toUpperCase() === p.toUpperCase()) return n;
        }
      }
      return null;
    },
  };
  el.style = makeEngineStyle();
  if (parent) parent.children.push(el);
  return el;
}

const tagsOf = (el) => [...el._attrs.keys()];

// Works with the old WeakSet and the new WeakMap of write counts.
function makeSelfTargets() {
  const counts = new Map();
  return {
    add: (el) => counts.set(el, (counts.get(el) ?? 0) + 1),
    set: (el, n) => counts.set(el, n),
    get: (el) => counts.get(el),
    has: (el) => counts.has(el),
    delete: (el) => counts.delete(el),
  };
}

describe('Issue #26 DOM helper bugs', () => {
  const theme = getTheme('dracula');
  beforeEach(() => {
    globalThis.getComputedStyle = (el) => el._computed;
    delete globalThis.document;
  });

  it('bug 1: skips Midnight style writes even when their records arrive late, and keeps page changes',
    async () => {
      const self = makeSelfTargets();
      const el = makeEl('SPAN', { computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#991b1b' } });
      // The mock keeps the style attribute in sync like a real element does.
      const getAttr = el.getAttribute;
      el.getAttribute = (n) => (n === 'style' ? (el.style.getPropertyValue('color') ? 'color: ' + el.style.getPropertyValue('color') + ' !important;' : '') + (el.style.getPropertyValue('margin') ? ' margin: 2px;' : '') : getAttr(n));
      classifyElement(el, theme, {}, self);
      await sleep(0);
      // Reclassifying a boosted element restores then re-applies its color: two style records.
      classifyElement(el, theme, {}, self);
      const boosted = el.getAttribute('data-midnight-boosted-color');
      assert.ok(boosted);
      // In Chrome these records can be delivered after the microtask checkpoint.
      await sleep(0);
      const rec = (oldValue) => ({ type: 'attributes', attributeName: 'style', target: el, oldValue });
      let out = new Set();
      assert.equal(collectMutationRoots([rec(''), rec('')], out, self), false);
      assert.equal(out.size, 0);

      // The page changes another inline property and leaves the boosted color: still a page change.
      el.style.setProperty('margin', '2px');
      out = new Set();
      assert.equal(collectMutationRoots([rec('color: ' + boosted + ' !important;')], out, self), true);
      el.style.removeProperty('margin');

      // The page replaces the inline color itself: a page change.
      el.style.setProperty('color', 'rgb(1, 2, 3)');
      out = new Set();
      assert.equal(collectMutationRoots([rec('')], out, self), true);
    });

  it('bug 2: skips inline <svg> and its SVG children but not HTML inside <foreignObject>', () => {
    const dark = { backgroundColor: 'transparent', backgroundImage: 'none', color: '#991b1b' };
    const svg = makeEl('svg', { computed: dark, ns: SVG_NS });
    const path = makeEl('path', { computed: { ...dark, color: '#111111' }, ns: SVG_NS, parent: svg });
    const fo = makeEl('foreignObject', { computed: dark, ns: SVG_NS, parent: svg });
    const inner = makeEl('SPAN', { computed: { ...dark, color: '#111111' }, parent: fo });
    for (const e of [svg, path, fo, inner]) classifyElement(e, theme, {});
    assert.deepEqual(tagsOf(svg), []);
    assert.equal(svg.style.getPropertyValue('color'), '');
    assert.deepEqual(tagsOf(path), []);
    assert.equal(inner.getAttribute('data-midnight-text'), 'primary');
  });

  it('bug 3: class/style changes on <html> and <body> are page-level, not roots to re-walk', () => {
    const html = makeEl('HTML');
    const body = makeEl('BODY', { parent: html });
    const div = makeEl('DIV', { parent: body });
    globalThis.document = { documentElement: html, body };
    for (const [target, name] of [[html, 'class'], [html, 'style'], [body, 'class'], [body, 'style']]) {
      const out = new Set();
      const pageChange = { changed: false };
      if (target === html) html.getAttribute = (n) => (n === 'style' ? 'background: #111;' : null);
      const mutation = { type: 'attributes', attributeName: name, target, oldValue: '' };
      assert.equal(collectMutationRoots([mutation], out, new WeakMap(), pageChange), true);
      assert.equal(out.size, 0);
      assert.equal(pageChange.changed, true);
    }
    // Midnight writing its own --midnight-* variables on <html> is not a page change.
    html.getAttribute = (n) => (n === 'style' ? '--midnight-bg: #282a36;' : null);
    const pageChange = { changed: false };
    const own = { type: 'attributes', attributeName: 'style', target: html, oldValue: '' };
    assert.equal(collectMutationRoots([own], new Set(), new WeakMap(), pageChange), false);
    assert.equal(pageChange.changed, false);
    // Other elements still become roots.
    const out = new Set();
    assert.equal(collectMutationRoots([{ type: 'attributes', attributeName: 'class', target: div }], out, new WeakMap(), { changed: false }), true);
    assert.equal(out.has(div), true);
  });

  it('bug 7: boosts saturated text against the light ancestor surface even before it is marked', () => {
    const card = makeEl('DIV', { computed: { backgroundColor: 'rgb(255, 255, 255)', backgroundImage: 'none', color: '#111111' } });
    const text = makeEl('SPAN', { computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#991b1b' }, parent: card });
    classifyElement(text, theme, {});
    const boosted = parseColor(text.style.getPropertyValue('color'));
    assert.ok(getContrastRatio(boosted, parseColor(theme.surface)) >= 4.5);

    const outer = makeEl('DIV', { computed: { backgroundColor: 'rgb(255, 255, 255)', backgroundImage: 'none', color: '#111111' } });
    const innerCard = makeEl('DIV', { computed: { backgroundColor: 'rgb(245, 245, 245)', backgroundImage: 'none', color: '#111111' }, parent: outer });
    const nested = makeEl('SPAN', { computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#991b1b' }, parent: innerCard });
    classifyElement(nested, theme, {});
    assert.ok(getContrastRatio(parseColor(nested.style.getPropertyValue('color')), parseColor(theme.surfaceAlt)) >= 4.5);
  });

  it('bug 8: leaves links and badge text inside <pre> to normal handling', () => {
    const pre = makeEl('PRE', { computed: { backgroundColor: 'rgb(30, 30, 40)', backgroundImage: 'none', color: '#dddddd' } });
    const link = makeEl('A', { computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#0000ee' }, parent: pre });
    classifyElement(link, theme, {});
    assert.equal(link.hasAttribute('data-midnight-code-fg'), false);
    assert.equal(link.style.getPropertyValue('color'), '');
    assert.equal(link.getAttribute('data-midnight-text'), 'primary');

    const badge = makeEl('SPAN', { computed: { backgroundColor: 'rgb(255, 240, 150)', backgroundImage: 'none', color: '#333333' }, parent: pre });
    const inner = makeEl('SPAN', { computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#333333' }, parent: badge });
    classifyElement(badge, theme, {});
    classifyElement(inner, theme, {});
    assert.equal(inner.hasAttribute('data-midnight-code-fg'), false);
    assert.equal(inner.getAttribute('data-midnight-text'), 'primary');

    // Plain code tokens keep the code boost.
    const token = makeEl('SPAN', { computed: { backgroundColor: 'transparent', backgroundImage: 'none', color: '#222288' }, parent: pre });
    classifyElement(token, theme, {});
    assert.equal(token.getAttribute('data-midnight-code-fg'), '1');
  });
});

// Engine-level checks with a small fake DOM and a manual MutationObserver.
function makeEngineStyle() {
  const values = new Map();
  const priorities = new Map();
  return {
    getPropertyValue: (p) => values.get(p) ?? '',
    getPropertyPriority: (p) => priorities.get(p) ?? '',
    setProperty: (p, v, pr = '') => { values.set(p, v); priorities.set(p, pr); },
    removeProperty: (p) => { values.delete(p); priorities.delete(p); },
    [Symbol.iterator]: () => values.keys(),
  };
}

function setupDom() {
  const observers = [];
  globalThis.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.targets = []; this.active = true; observers.push(this); }
    observe(t) { this.targets.push(t); }
    disconnect() { this.active = false; }
  };
  const byId = new Map();
  function makeEl(tag, computed = {}) {
    const attrs = new Map();
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), id: '', children: [], parentElement: null,
      shadowRoot: null, isConnected: true, _computed: computed, _attrs: attrs, queries: [],
      getAttribute: (n) => (attrs.has(n) ? attrs.get(n) : null),
      setAttribute: (n, v) => attrs.set(n, String(v)),
      hasAttribute: (n) => attrs.has(n),
      removeAttribute: (n) => attrs.delete(n),
      closest: () => null,
      getRootNode: () => null,
      descendants() { const out = []; const walk = (n) => { for (const c of n.children) { out.push(c); walk(c); } }; walk(el); return out; },
      querySelectorAll(sel) { el.queries.push(sel); return el.descendants(); },
      querySelector: () => null,
      appendChild(n) { n.parentElement = el; el.children.push(n); if (n.id) byId.set(n.id, n); return n; },
      remove() { byId.delete(el.id); },
    };
    el.style = makeEngineStyle();
    return el;
  }
  const light = { backgroundColor: 'rgb(255, 255, 255)', colorScheme: 'light', backgroundImage: 'none', color: 'rgb(17, 17, 17)' };
  const html = makeEl('html', { ...light });
  const body = makeEl('body', { ...light, backgroundColor: 'rgba(0, 0, 0, 0)' });
  html.appendChild(body);
  const doc = {
    documentElement: html, body,
    head: { appendChild: (n) => { if (n.id) byId.set(n.id, n); } },
    defaultView: { getComputedStyle: (el) => el._computed },
    getElementById: (id) => byId.get(id) ?? null,
    createElement: (tag) => makeEl(tag),
    querySelectorAll: (sel) => { doc.queries.push(sel); return [body, ...body.descendants()]; },
    queries: [],
  };
  globalThis.window = globalThis;
  globalThis.top = globalThis;
  globalThis.location = { protocol: 'https:', hostname: 'example.com' };
  globalThis.document = doc;
  globalThis.getComputedStyle = (el) => el._computed;
  let handler = null;
  const settings = { enabled: true, themeId: 'dracula', companionEnabled: false };
  globalThis.chrome = {
    runtime: { onMessage: { addListener: (fn) => { handler = fn; } } },
    storage: { local: { get: async (d) => ({ ...d, ...settings }) } },
  };
  const mainObserver = () => observers.find((o) => o.active && o.targets.includes(html));
  return {
    doc, html, body, makeEl, observers, mainObserver,
    send: (s) => handler({ type: 'SETTINGS_UPDATED', settings: s }, {}, () => {}),
    engineStyle: () => byId.get('midnight-engine-style') ?? null,
  };
}

async function startEngine(dom) {
  await import(`../src/content/engine.js?i26=${Math.random()}`);
  await sleep(80);
}

describe('Issue #26 engine bugs', () => {
  beforeEach(() => {
    for (const k of ['chrome', 'browser', 'document', 'window', 'top', 'location', '__midnightEngineOwned', '__midnightEngineDocs', '__midnightDarkSkippedDocs', 'MutationObserver']) delete globalThis[k];
  });

  it('bug 3: a <body> class change re-checks marked elements instead of walking the whole DOM', async () => {
    const dom = setupDom();
    const child = dom.makeEl('div', { backgroundColor: 'transparent', backgroundImage: 'none', color: 'rgb(17, 17, 17)' });
    dom.body.appendChild(child);
    await startEngine(dom);
    dom.doc.queries.length = 0;
    dom.body.queries.length = 0;
    dom.html.queries.length = 0;
    dom.mainObserver().cb([{ type: 'attributes', attributeName: 'class', target: dom.body }]);
    await sleep(250);
    const all = [...dom.doc.queries, ...dom.body.queries, ...dom.html.queries];
    assert.equal(all.includes('*'), false);
    assert.equal(dom.doc.queries.some((s) => s.includes('[data-midnight-text]')), true);
    dom.send({ enabled: false });
  });

  it('bug 4: already-tracked shadow roots are not walked again, but removed and re-added ones are', async () => {
    const dom = setupDom();
    const host = dom.makeEl('div');
    dom.body.appendChild(host);
    const inner = dom.makeEl('span', { backgroundColor: 'transparent', backgroundImage: 'none', color: 'rgb(17, 17, 17)' });
    const sr = {
      host, children: [inner], styleEl: null,
      descendants() { return [inner]; },
      queries: [],
      querySelectorAll(sel) { sr.queries.push(sel); return [inner]; },
      querySelector: () => null,
      getElementById: () => sr.styleEl,
      appendChild(n) { if (n.id === 'midnight-engine-style') sr.styleEl = n; },
    };
    inner.parentElement = null;
    host.shadowRoot = sr;
    await startEngine(dom);
    const obs = dom.mainObserver();
    const walk = async () => {
      obs.cb([{ type: 'attributes', attributeName: 'class', target: host }]);
      await sleep(250);
    };
    sr.queries.length = 0;
    await walk();
    assert.equal(sr.queries.length, 0);

    // Host removed and added again: the shadow tree must be walked once more.
    obs.cb([{ type: 'childList', target: dom.body, addedNodes: [], removedNodes: [host] }]);
    obs.cb([{ type: 'childList', target: dom.body, addedNodes: [host], removedNodes: [] }]);
    await sleep(250);
    assert.ok(sr.queries.includes('*'));
    dom.send({ enabled: false });
  });

  it('bug 5: a busy page still gets new content processed within the max wait, and turning off clears it', async () => {
    const dom = setupDom();
    await startEngine(dom);
    const obs = dom.mainObserver();
    const late = dom.makeEl('p', { backgroundColor: 'transparent', backgroundImage: 'none', color: 'rgb(17, 17, 17)' });
    let n = 0;
    const busy = setInterval(() => {
      const added = n++ === 0 ? [late] : [];
      if (n === 1) dom.body.appendChild(late);
      obs.cb([{ type: 'childList', target: dom.body, addedNodes: added.length ? added : [dom.makeEl('i')], removedNodes: [] }]);
    }, 50);
    await sleep(800);
    const processedWhileBusy = late.hasAttribute('data-midnight-text');
    clearInterval(busy);
    assert.equal(processedWhileBusy, true);

    // Turning off must cancel pending timers so nothing is classified afterwards.
    const after = dom.makeEl('p', { backgroundColor: 'transparent', backgroundImage: 'none', color: 'rgb(17, 17, 17)' });
    dom.body.appendChild(after);
    obs.cb([{ type: 'childList', target: dom.body, addedNodes: [after], removedNodes: [] }]);
    dom.send({ enabled: false });
    await sleep(600);
    assert.equal(after.hasAttribute('data-midnight-text'), false);
  });

  it('bug 6: native dark mode toggled while Midnight is on is picked up, and forced sites stay forced', async () => {
    const dom = setupDom();
    await startEngine(dom);
    assert.ok(dom.engineStyle());
    const obs = dom.mainObserver();

    dom.html._computed.backgroundColor = 'rgb(13, 17, 23)';
    obs.cb([{ type: 'attributes', attributeName: 'class', target: dom.html, oldValue: '' }]);
    await sleep(250);
    assert.equal(dom.engineStyle(), null);

    // Back to the page's light mode: Midnight comes back without a reload.
    dom.html._computed.backgroundColor = 'rgb(255, 255, 255)';
    const watch = dom.observers.find((o) => o.active && o.targets.includes(dom.html));
    assert.ok(watch);
    watch.cb([{ type: 'attributes', attributeName: 'class', target: dom.html, oldValue: 'dark' }]);
    await sleep(60);
    assert.ok(dom.engineStyle());

    // Forced site: stays on even if the page is dark.
    dom.send({ enabled: true, themeId: 'dracula', companionEnabled: false, forcedSites: ['example.com'] });
    await sleep(30);
    dom.html._computed.backgroundColor = 'rgb(13, 17, 23)';
    dom.mainObserver().cb([{ type: 'attributes', attributeName: 'class', target: dom.html, oldValue: '' }]);
    await sleep(250);
    assert.ok(dom.engineStyle());
    dom.send({ enabled: false });
  });
});
