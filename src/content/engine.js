import { getTheme, themeToCssVars } from '../themes.js';
import { parseColor, getRelativeLuminance, boostContrastForDarkBg } from '../utils/color.js';
import { getSettings } from '../utils/storage.js';
import { resolveCompanion } from '../utils/buddies.js';
import { playCompanionAudio } from '../utils/audio.js';

const ENGINE_CSS = typeof __MIDNIGHT_ENGINE_CSS__ === 'string' ? __MIDNIGHT_ENGINE_CSS__ : '';

const EARLY_STYLE_ID = 'midnight-early-style';
const ENGINE_STYLE_ID = 'midnight-engine-style';
const BUDDY_ID = 'midnight-anime-buddy';
const DEBOUNCE_MS = 150;
const BATCH_BUDGET_MS = 12;

const SKIP_TAGS = new Set(['IMG', 'VIDEO', 'CANVAS', 'SVG', 'IFRAME', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'LINK', 'META']);
const MIDNIGHT_ATTRS = ['data-midnight-bg', 'data-midnight-text', 'data-midnight-code-fg', 'data-midnight-orig-color'];

let isActive = false;
let currentSettings = null;
let currentTheme = getTheme();
let buddyDismissed = false;
let buddyBubbleTimer = null;
let quoteIndex = 0;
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
      if (
        target?.id === EARLY_STYLE_ID ||
        target?.id === ENGINE_STYLE_ID ||
        target?.id === BUDDY_ID ||
        target?.closest?.(`#${BUDDY_ID}`)
      ) {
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
          if (
            node.nodeType === 1 &&
            node.id !== EARLY_STYLE_ID &&
            node.id !== ENGINE_STYLE_ID &&
            node.id !== BUDDY_ID
          ) {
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

function removeAnimeBuddy() {
  if (buddyBubbleTimer !== null) {
    globalThis.clearTimeout(buddyBubbleTimer);
    buddyBubbleTimer = null;
  }
  document.getElementById(BUDDY_ID)?.remove();
}

function triggerBuddyInteraction(container, buddy, theme, settings = currentSettings) {
  let bubble = container.querySelector('.midnight-buddy-bubble');
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'midnight-buddy-bubble';
    container.appendChild(bubble);
  }
  const quotes = buddy.quotes?.length ? buddy.quotes : [buddy.quote ?? `${theme.name} ✨`];
  const jaQuotes = buddy.japanese?.length ? buddy.japanese : [];
  const idx = quoteIndex;
  const quote = quotes[idx % quotes.length];
  const ja = jaQuotes.length ? jaQuotes[idx % jaQuotes.length] : '';

  bubble.replaceChildren();
  if (ja) {
    const jaEl = document.createElement('div');
    jaEl.className = 'midnight-bubble-ja';
    jaEl.textContent = ja;
    bubble.appendChild(jaEl);
  }
  const enEl = document.createElement('div');
  enEl.className = 'midnight-bubble-en';
  enEl.textContent = quote;
  bubble.appendChild(enEl);

  bubble.style.left = '';
  bubble.style.right = '';
  const rect = container.getBoundingClientRect();
  const winW = window.innerWidth;
  container.classList.toggle('bubble-on-left', rect.left + rect.width / 2 < winW / 2);
  container.classList.toggle('bubble-below', rect.top < 120);

  const bRect = bubble.getBoundingClientRect();
  if (bRect.left < 10) {
    bubble.style.left = `${10 - rect.left}px`;
    bubble.style.right = 'auto';
  } else if (bRect.right > winW - 10) {
    bubble.style.right = `${rect.right - (winW - 10)}px`;
    bubble.style.left = 'auto';
  }

  playCompanionAudio(buddy, idx, settings?.companionVoice !== false);
  quoteIndex += 1;

  container.querySelectorAll('.midnight-buddy-heart').forEach((h) => h.remove());
  const heart = document.createElement('span');
  heart.className = 'midnight-buddy-heart';
  const symbols = ['💖', '✨', '⭐', '🌸', '🍭'];
  heart.textContent = symbols[Math.floor(Math.random() * symbols.length)];
  container.appendChild(heart);
  globalThis.setTimeout(() => heart.remove(), 1200);

  if (buddyBubbleTimer !== null) globalThis.clearTimeout(buddyBubbleTimer);
  buddyBubbleTimer = globalThis.setTimeout(() => {
    bubble?.remove();
    buddyBubbleTimer = null;
  }, 3200);
}

function syncAnimeBuddy(theme, settings = currentSettings) {
  if (settings?.companionEnabled === false) {
    removeAnimeBuddy();
    return;
  }
  const buddy = resolveCompanion(settings?.companionId, theme?.id);
  if (!isActive || buddyDismissed || !buddy || !document.body) {
    removeAnimeBuddy();
    return;
  }

  let container = document.getElementById(BUDDY_ID);
  const buddyKey = `${buddy.id}-${settings?.companionPosition}-${settings?.companionSize}`;
  if (container?.dataset.buddyKey === buddyKey) return;
  removeAnimeBuddy();

  container = document.createElement('div');
  container.id = BUDDY_ID;
  container.dataset.buddyKey = buddyKey;
  if (settings?.companionPosition === 'bottom-left') {
    container.classList.add('is-bottom-left');
  }
  if (settings?.companionSize) {
    container.style.setProperty('--midnight-buddy-size', `${settings.companionSize}px`);
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'midnight-buddy-btn';
  btn.setAttribute('aria-label', `${buddy.name} companion`);

  if (buddy.asset) {
    const img = document.createElement('img');
    const assetUrl =
      typeof chrome !== 'undefined' && chrome.runtime?.getURL
        ? chrome.runtime.getURL(buddy.asset)
        : buddy.asset;
    img.src = assetUrl;
    img.alt = buddy.name;
    img.className = 'midnight-buddy-img';
    btn.appendChild(img);
  } else if (buddy.svg) {
    btn.innerHTML = buddy.svg;
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'midnight-buddy-close';
  closeBtn.setAttribute('aria-label', 'Hide anime companion');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    buddyDismissed = true;
    removeAnimeBuddy();
  });

  let isDragging = false;
  let startX = 0, startY = 0, origX = 0, origY = 0, hasMoved = false;

  btn.addEventListener('pointerdown', (e) => {
    if (e.target === closeBtn) return;
    isDragging = true;
    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;
    const rect = container.getBoundingClientRect();
    origX = rect.left;
    origY = rect.top;
    btn.setPointerCapture?.(e.pointerId);
  });

  btn.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMoved = true;
    container.style.left = `${Math.max(10, Math.min(window.innerWidth - 80, origX + dx))}px`;
    container.style.top = `${Math.max(10, Math.min(window.innerHeight - 80, origY + dy))}px`;
    container.style.right = 'auto';
    container.style.bottom = 'auto';
  });

  const endDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    btn.releasePointerCapture?.(e.pointerId);
    if (!hasMoved) {
      triggerBuddyInteraction(container, buddy, theme);
    }
  };

  btn.addEventListener('pointerup', endDrag);
  btn.addEventListener('pointercancel', endDrag);

  const wrapper = document.createElement('div');
  wrapper.className = 'midnight-buddy-wrapper';
  wrapper.appendChild(btn);
  wrapper.appendChild(closeBtn);

  container.appendChild(wrapper);
  document.body.appendChild(container);
}

/**
 * Disconnect observers, remove injected styles/attributes, and restore original inline colors.
 */
export function teardown() {
  isActive = false;
  buddyDismissed = false;
  removeAnimeBuddy();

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
    document.querySelectorAll(`[${attr}]`).forEach((el) => el.removeAttribute(attr));
  }

  const rootStyle = document.documentElement?.style;
  if (rootStyle) {
    const props = Array.from(rootStyle).filter((p) => p.startsWith('--midnight-'));
    for (const p of props) rootStyle.removeProperty(p);
  }
}

function isSiteDisabled(settings) {
  const host = globalThis.location?.hostname;
  return Boolean(host && settings?.disabledSites?.includes(host));
}

/**
 * Activate the engine with the provided settings.
 * @param {object} settings
 */
function activate(settings) {
  currentSettings = settings;
  if (isSiteDisabled(settings)) {
    teardown();
    return;
  }
  const wasActive = isActive;
  isActive = true;
  applyThemeVars(settings);
  syncAnimeBuddy(currentTheme, settings);
  if (!wasActive) {
    enqueueElements(document.documentElement);
    startObserver();
  }
}

function handleSettingsUpdate(settings) {
  if (settings?.enabled) {
    activate(settings);
  } else {
    teardown();
  }
}

const runtimeApi = (globalThis.browser ?? globalThis.chrome)?.runtime;
if (runtimeApi?.onMessage?.addListener) {
  runtimeApi.onMessage.addListener((msg) => {
    if (msg?.type === 'SETTINGS_UPDATED' && msg.settings) handleSettingsUpdate(msg.settings);
  });
}

const storageApi = (globalThis.browser ?? globalThis.chrome)?.storage;
if (storageApi?.onChanged?.addListener) {
  storageApi.onChanged.addListener(() => {
    getSettings().then(handleSettingsUpdate).catch(() => {});
  });
}

if (typeof document !== 'undefined' && document.documentElement) {
  getSettings().then((s) => { if (s?.enabled) activate(s); }).catch(() => {});
}
