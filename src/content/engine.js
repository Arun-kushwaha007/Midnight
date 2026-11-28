import { getTheme, themeToCssVars } from '../themes.js';
import { parseColor, getRelativeLuminance, boostContrastForDarkBg } from '../utils/color.js';
import { getSettings } from '../utils/storage.js';

const ENGINE_CSS = typeof __MIDNIGHT_ENGINE_CSS__ === 'string' ? __MIDNIGHT_ENGINE_CSS__ : '';

const EARLY_STYLE_ID = 'midnight-early-style';
const ENGINE_STYLE_ID = 'midnight-engine-style';
const DEBOUNCE_MS = 150;
const BATCH_BUDGET_MS = 12;

const SKIP_TAGS = new Set([
  'IMG',
  'VIDEO',
  'CANVAS',
  'SVG',
  'IFRAME',
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'LINK',
  'META',
]);

const MIDNIGHT_ATTRS = [
  'data-midnight-bg',
  'data-midnight-text',
  'data-midnight-code-fg',
  'data-midnight-orig-color',
];

let isActive = false;
let currentTheme = getTheme();
let observer = null;
let debounceTimer = null;
let rafId = null;
const pendingElements = new Set();
const pendingMutationRoots = new Set();

/**
 * Schedule a callback for the next animation frame (with setTimeout fallback for tests).
 * @param {() => void} fn
 * @returns {number}
 */
function scheduleFrame(fn) {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(fn);
  }
  return globalThis.setTimeout(fn, 0);
}

/**
 * Cancel a previously scheduled animation frame.
 * @param {number | null} id
 */
function cancelFrame(id) {
  if (id === null) return;
  if (typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(id);
  } else {
    globalThis.clearTimeout(id);
  }
}

/**
 * Set `--midnight-*` CSS custom properties on `document.documentElement.style`
 * and ensure `#midnight-engine-style` is injected.
 * @param {object} settings
 */
export function applyThemeVars(settings) {
  const root = document.documentElement;
  if (!root) return;

  currentTheme = getTheme(settings?.themeId);
  const declarations = themeToCssVars(currentTheme, settings).split('\n');

  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim();
    const val = decl.slice(colonIdx + 1).replace(/;$/, '').trim();
    root.style.setProperty(prop, val);
  }

  if (!document.getElementById(ENGINE_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = ENGINE_STYLE_ID;
    style.textContent = ENGINE_CSS;
    (document.head || root).appendChild(style);
  }
}

/**
 * Classify and annotate a single element for dark-mode background/text or code contrast.
 * @param {Element} el
 * @param {ReturnType<typeof getTheme>} theme
 */
export function processElement(el, theme) {
  if (!el || el.nodeType !== 1 || SKIP_TAGS.has(el.tagName)) return;

  const win = el.ownerDocument?.defaultView ?? globalThis;
  const style = win.getComputedStyle(el);
  if (!style) return;

  if (el.closest?.('pre, code')) {
    if (style.color) {
      const boosted = boostContrastForDarkBg(style.color, theme.codeBg, 3.5);
      if (boosted) {
        if (!el.hasAttribute('data-midnight-orig-color')) {
          el.setAttribute('data-midnight-orig-color', el.style.color || '');
        }
        el.style.setProperty('color', boosted, 'important');
        el.setAttribute('data-midnight-code-fg', '1');
      }
    }
    return;
  }

  const bg = parseColor(style.backgroundColor);
  if (bg && bg.a > 0.05 && getRelativeLuminance(bg) > 0.40) {
    const hasSurfaceAncestor = Boolean(el.parentElement?.closest('[data-midnight-bg="surface"]'));
    el.setAttribute('data-midnight-bg', hasSurfaceAncestor ? 'surfaceAlt' : 'surface');
  }

  const fg = parseColor(style.color);
  if (fg) {
    const lum = getRelativeLuminance(fg);
    if (lum < 0.40) {
      el.setAttribute('data-midnight-text', lum >= 0.25 ? 'muted' : 'primary');
    }
  }
}

/**
 * Flush queued elements in time-budgeted animation frames.
 */
function flushQueue() {
  rafId = null;
  if (!isActive || pendingElements.size === 0) {
    pendingElements.clear();
    return;
  }

  const start = Date.now();
  for (const el of pendingElements) {
    pendingElements.delete(el);
    processElement(el, currentTheme);
    if (Date.now() - start >= BATCH_BUDGET_MS && pendingElements.size > 0) {
      rafId = scheduleFrame(flushQueue);
      return;
    }
  }
}

/**
 * Enqueue `root` and all its descendant elements for rAF-batched processing.
 * @param {Element | Document | null} root
 */
export function enqueueElements(root) {
  if (!root || !isActive) return;

  if (root.nodeType === 1) {
    pendingElements.add(root);
  }
  if (typeof root.querySelectorAll === 'function') {
    const descendants = root.querySelectorAll('*');
    for (const el of descendants) {
      pendingElements.add(el);
    }
  }

  if (pendingElements.size > 0 && rafId === null) {
    rafId = scheduleFrame(flushQueue);
  }
}

/**
 * Start observing DOM mutations and enqueueing changed/added subtrees after a 150ms debounce.
 */
function startObserver() {
  const root = document.documentElement;
  if (!root || observer || typeof MutationObserver !== 'function') return;

  observer = new MutationObserver((mutations) => {
    let hasRelevant = false;
    for (const mutation of mutations) {
      const target = mutation.target;
      if (target?.id === EARLY_STYLE_ID || target?.id === ENGINE_STYLE_ID) {
        continue;
      }
      if (mutation.type === 'attributes') {
        if (mutation.attributeName?.startsWith('data-midnight-')) continue;
        if (target === root && mutation.attributeName === 'style') continue;
        if (target?.nodeType === 1) {
          pendingMutationRoots.add(target);
          hasRelevant = true;
        }
        continue;
      }
      if (mutation.type === 'childList') {
        for (const node of mutation.addedNodes) {
          if (node.nodeType === 1 && node.id !== EARLY_STYLE_ID && node.id !== ENGINE_STYLE_ID) {
            pendingMutationRoots.add(node);
            hasRelevant = true;
          }
        }
      }
    }

    if (!hasRelevant) return;
    if (debounceTimer !== null) {
      globalThis.clearTimeout(debounceTimer);
    }
    debounceTimer = globalThis.setTimeout(() => {
      debounceTimer = null;
      for (const node of pendingMutationRoots) {
        enqueueElements(node);
      }
      pendingMutationRoots.clear();
    }, DEBOUNCE_MS);
  });

  observer.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'style'],
  });
}

/**
 * Disconnect observers, remove injected styles/attributes, and restore original inline colors.
 */
export function teardown() {
  isActive = false;

  if (observer) {
    observer.disconnect();
    observer = null;
  }
  if (debounceTimer !== null) {
    globalThis.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  cancelFrame(rafId);
  rafId = null;
  pendingElements.clear();
  pendingMutationRoots.clear();

  document.getElementById(EARLY_STYLE_ID)?.remove();
  document.getElementById(ENGINE_STYLE_ID)?.remove();

  for (const el of document.querySelectorAll('[data-midnight-code-fg]')) {
    const origColor = el.getAttribute('data-midnight-orig-color');
    if (origColor) {
      el.style.setProperty('color', origColor);
    } else {
      el.style.removeProperty('color');
    }
  }

  for (const attr of MIDNIGHT_ATTRS) {
    for (const el of document.querySelectorAll(`[${attr}]`)) {
      el.removeAttribute(attr);
    }
  }

  const rootStyle = document.documentElement?.style;
  if (rootStyle) {
    const propsToRemove = [];
    for (let i = 0; i < rootStyle.length; i += 1) {
      const prop = rootStyle[i];
      if (prop.startsWith('--midnight-')) {
        propsToRemove.push(prop);
      }
    }
    for (const prop of propsToRemove) {
      rootStyle.removeProperty(prop);
    }
  }
}

/**
 * Activate the engine with the provided settings.
 * @param {object} settings
 */
function activate(settings) {
  const wasActive = isActive;
  isActive = true;
  applyThemeVars(settings);
  if (!wasActive) {
    enqueueElements(document.documentElement);
    startObserver();
  }
}

const runtimeApi = (globalThis.browser ?? globalThis.chrome)?.runtime;
if (runtimeApi?.onMessage?.addListener) {
  runtimeApi.onMessage.addListener((message) => {
    if (message?.type !== 'SETTINGS_UPDATED' || !message.settings) return;
    if (message.settings.enabled) {
      activate(message.settings);
    } else {
      teardown();
    }
  });
}

if (typeof document !== 'undefined' && document.documentElement) {
  getSettings()
    .then((settings) => {
      if (settings.enabled) {
        activate(settings);
      }
    })
    .catch(() => {});
}
