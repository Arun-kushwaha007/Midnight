import { getTheme } from '../themes.js';
import { getSettings } from '../utils/storage.js';
import { resolveCompanion } from '../utils/buddies.js';
import { playCompanionAudio } from '../utils/audio.js';
import { scheduleFrame, cancelFrame } from '../utils/frames.js';
import {
  EARLY_STYLE_ID,
  ENGINE_STYLE_ID,
  BUDDY_ID,
  isTopFrame,
  isSiteInList,
  detectAlreadyDark,
  syncFilterOverlay,
  restoreElementOrigColor,
  ensureShadowStyle,
  cleanupRoot,
  applyCssVarsToRoot,
  classifyElement,
  collectMutationRoots,
} from './dom-helpers.js';

const ENGINE_CSS = typeof __MIDNIGHT_ENGINE_CSS__ === 'string' ? __MIDNIGHT_ENGINE_CSS__ : '';

const DEBOUNCE_MS = 150;
const BATCH_BUDGET_MS = 12;

let isActive = false;
let pageAlreadyDark = null;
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
const trackedShadowRoots = new Set();
const shadowObservers = new Map();
const selfStyleTargets = new WeakSet();

/**
 * Set `--midnight-*` CSS custom properties on `document.documentElement.style`
 * and ensure `#midnight-engine-style` is injected.
 * @param {object} settings
 */
export function applyThemeVars(settings) {
  const root = document.documentElement;
  if (!root) return;

  currentTheme = getTheme(settings?.themeId);
  applyCssVarsToRoot(currentTheme, settings);

  if (!document.getElementById(ENGINE_STYLE_ID)) {
    const style = document.createElement('style');
    style.id = ENGINE_STYLE_ID;
    style.textContent = ENGINE_CSS;
    (document.head || root).appendChild(style);
  }
  for (const sr of trackedShadowRoots) {
    ensureShadowStyle(sr, ENGINE_CSS);
  }
  syncFilterOverlay(settings, isActive);
}

/**
 * Classify and annotate a single element for dark-mode background/text or code contrast.
 * @param {Element} el
 * @param {ReturnType<typeof getTheme>} theme
 */
export function processElement(el, theme) {
  classifyElement(el, theme, currentSettings, selfStyleTargets);
}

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

function attachShadowRoot(shadowRoot) {
  if (!shadowRoot) return;
  trackedShadowRoots.add(shadowRoot);
  ensureShadowStyle(shadowRoot, ENGINE_CSS);
  if (!shadowObservers.has(shadowRoot) && typeof MutationObserver === 'function') {
    const srObs = new MutationObserver(handleMutations);
    srObs.observe(shadowRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    shadowObservers.set(shadowRoot, srObs);
  }
  enqueueElements(shadowRoot);
}

/**
 * Enqueue `root` and all its descendant elements (including open Shadow DOM trees) for rAF-batched processing.
 * @param {Element | Document | ShadowRoot | null} root
 */
export function enqueueElements(root) {
  if (!root || !isActive) return;

  if (root.nodeType === 1) {
    pendingElements.add(root);
    if (root.shadowRoot) attachShadowRoot(root.shadowRoot);
  }
  if (typeof root.querySelectorAll === 'function') {
    for (const el of root.querySelectorAll('*')) {
      pendingElements.add(el);
      if (el.shadowRoot) attachShadowRoot(el.shadowRoot);
    }
  }

  if (pendingElements.size > 0 && rafId === null) {
    rafId = scheduleFrame(flushQueue);
  }
}

function handleMutations(mutations) {
  if (!collectMutationRoots(mutations, pendingMutationRoots, selfStyleTargets)) return;
  if (debounceTimer !== null) globalThis.clearTimeout(debounceTimer);
  debounceTimer = globalThis.setTimeout(() => {
    debounceTimer = null;
    for (const node of pendingMutationRoots) {
      enqueueElements(node);
    }
    pendingMutationRoots.clear();
  }, DEBOUNCE_MS);
}

/**
 * Start observing DOM mutations and enqueueing changed/added subtrees after a 150ms debounce.
 */
function startObserver() {
  const root = document.documentElement;
  if (!root || observer || typeof MutationObserver !== 'function') return;

  observer = new MutationObserver(handleMutations);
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
  if (!isTopFrame() || settings?.companionEnabled === false) {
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
  syncFilterOverlay(null, false);

  if (observer) {
    observer.disconnect();
    observer = null;
  }
  for (const srObs of shadowObservers.values()) {
    srObs.disconnect();
  }
  shadowObservers.clear();

  if (debounceTimer !== null) {
    globalThis.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  cancelFrame(rafId);
  rafId = null;
  pendingElements.clear();
  pendingMutationRoots.clear();

  document.getElementById(EARLY_STYLE_ID)?.remove();
  cleanupRoot(document, selfStyleTargets);
  for (const sr of trackedShadowRoots) {
    cleanupRoot(sr, selfStyleTargets);
  }
  trackedShadowRoots.clear();

  const rootStyle = document.documentElement?.style;
  if (rootStyle) {
    const props = Array.from(rootStyle).filter((p) => p.startsWith('--midnight-'));
    for (const p of props) rootStyle.removeProperty(p);
  }
}

/**
 * Activate the engine with the provided settings.
 * @param {object} settings
 */
function activate(settings) {
  const prevMediaDim = currentSettings?.mediaDim;
  currentSettings = settings;
  if (isSiteInList(settings?.disabledSites)) {
    teardown();
    return;
  }

  const isForced = isSiteInList(settings?.forcedSites);
  if (!isForced) {
    if (pageAlreadyDark === null) {
      pageAlreadyDark = detectAlreadyDark();
    }
    if (pageAlreadyDark) {
      teardown();
      return;
    }
  }

  const prevThemeId = currentTheme?.id;
  const wasActive = isActive;
  isActive = true;
  applyThemeVars(settings);
  syncAnimeBuddy(currentTheme, settings);

  if (!wasActive) {
    enqueueElements(document.documentElement);
    startObserver();
  } else if (prevThemeId !== currentTheme.id) {
    for (const el of document.querySelectorAll('[data-midnight-orig-color]')) {
      restoreElementOrigColor(el, selfStyleTargets);
    }
    for (const sr of trackedShadowRoots) {
      for (const el of sr.querySelectorAll?.('[data-midnight-orig-color]') ?? []) {
        restoreElementOrigColor(el, selfStyleTargets);
      }
    }
    enqueueElements(document.documentElement);
  } else if (prevMediaDim !== settings?.mediaDim) {
    const nextMediaDim = settings?.mediaDim ?? 90;
    if (nextMediaDim >= 100) {
      document.querySelectorAll('[data-midnight-media]').forEach((el) => el.removeAttribute('data-midnight-media'));
      for (const sr of trackedShadowRoots) {
        sr.querySelectorAll?.('[data-midnight-media]')?.forEach((el) => el.removeAttribute('data-midnight-media'));
      }
    } else if ((prevMediaDim ?? 90) >= 100) {
      const mediaSel = 'img, video, [role="img"]';
      document.querySelectorAll(mediaSel).forEach((el) => pendingElements.add(el));
      for (const sr of trackedShadowRoots) {
        sr.querySelectorAll?.(mediaSel)?.forEach((el) => pendingElements.add(el));
      }
      if (pendingElements.size > 0 && rafId === null) {
        rafId = scheduleFrame(flushQueue);
      }
    }
  }
}

function handleSettingsUpdate(settings) {
  if (settings?.enabled) {
    activate(settings);
  } else {
    teardown();
  }
}

// Bumped on every settings event so a slower, older storage read is ignored.
let settingsVersion = 0;

function refreshSettings() {
  const version = ++settingsVersion;
  getSettings()
    .then((s) => { if (version === settingsVersion) handleSettingsUpdate(s); })
    .catch(() => {});
}

const runtimeApi = (globalThis.browser ?? globalThis.chrome)?.runtime;
if (runtimeApi?.onMessage?.addListener) {
  runtimeApi.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'SETTINGS_UPDATED' && msg.settings) {
      settingsVersion += 1;
      handleSettingsUpdate(msg.settings);
      return;
    }
    if (msg?.type === 'GET_PAGE_STATUS' && isTopFrame()) {
      if (pageAlreadyDark === null) {
        pageAlreadyDark = detectAlreadyDark();
      }
      sendResponse({ alreadyDark: pageAlreadyDark, active: isActive });
    }
  });
}

const storageApi = (globalThis.browser ?? globalThis.chrome)?.storage;
storageApi?.onChanged?.addListener(refreshSettings);

if (typeof document !== 'undefined' && document.documentElement) {
  globalThis.__midnightEngineOwned = true;
  refreshSettings();
}
