import { getTheme } from '../themes.js';
import { getSettings } from '../utils/storage.js';
import { resolveEffectiveEnabled, resolveSiteSettings } from '../utils/settings-rules.js';
import { scheduleFrame, cancelFrame } from '../utils/frames.js';
import {
  EARLY_STYLE_ID,
  ENGINE_STYLE_ID,
  isTopFrame,
  isSiteInList,
  detectAlreadyDark,
  isTransparentChildFrame,
  syncFilterOverlay,
  restoreElementOrigColor,
  ensureShadowStyle,
  cleanupRoot,
  applyCssVarsToRoot,
  classifyElement,
  collectMutationRoots,
} from './dom-helpers.js';
import {
  syncAnimeBuddy,
  removeAnimeBuddy,
  resetBuddyDismissed,
  showStudyBreakBubble,
} from './companion.js';

const ENGINE_CSS = /* @midnight-css */ '';

const DEBOUNCE_MS = 150;
const MAX_WAIT_MS = 500;
const BATCH_BUDGET_MS = 12;

let isActive = false;
let pageAlreadyDark = null;
let currentSettings = null;
let currentTheme = getTheme();
let observer = null;
let debounceTimer = null;
let maxWaitTimer = null;
let darkWatchObserver = null;
let rafId = null;
const pendingElements = new Set();
const pendingMutationRoots = new Set();
const trackedShadowRoots = new Set();
const shadowObservers = new Map();
const selfStyleTargets = new WeakSet();
const pageChange = { changed: false };
const removedShadowRoots = new WeakSet();

/**
 * Set `--midnight-*` CSS custom properties on `document.documentElement.style`
 * and ensure `#midnight-engine-style` is injected.
 * @param {object} settings
 */
export function applyThemeVars(settings) {
  const root = document.documentElement;
  if (!root) return;

  pruneDisconnectedShadowRoots();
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

function pruneDisconnectedShadowRoots() {
  for (const sr of trackedShadowRoots) {
    if (sr?.host && sr.host.isConnected === false) {
      shadowObservers.get(sr)?.disconnect();
      shadowObservers.delete(sr);
      trackedShadowRoots.delete(sr);
    }
  }
}

function flushQueue() {
  rafId = null;
  pruneDisconnectedShadowRoots();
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
  // Already tracked and still attached: its content is handled by its own observer.
  if (
    trackedShadowRoots.has(shadowRoot) &&
    shadowRoot.host?.isConnected !== false &&
    !removedShadowRoots.has(shadowRoot)
  ) return;
  removedShadowRoots.delete(shadowRoot);
  trackedShadowRoots.add(shadowRoot);
  ensureShadowStyle(shadowRoot, ENGINE_CSS);
  if (!shadowObservers.has(shadowRoot) && typeof MutationObserver === 'function') {
    const srObs = new MutationObserver(handleMutations);
    srObs.observe(shadowRoot, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'], attributeOldValue: true });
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

function flushMutations() {
  if (debounceTimer !== null) globalThis.clearTimeout(debounceTimer);
  if (maxWaitTimer !== null) globalThis.clearTimeout(maxWaitTimer);
  debounceTimer = null;
  maxWaitTimer = null;
  if (pageChange.changed) {
    pageChange.changed = false;
    handlePageLevelChange();
  }
  if (!isActive) {
    pendingMutationRoots.clear();
    return;
  }
  for (const node of pendingMutationRoots) {
    enqueueElements(node);
  }
  pendingMutationRoots.clear();
}

function handleMutations(mutations) {
  if (!collectMutationRoots(mutations, pendingMutationRoots, selfStyleTargets, pageChange, removedShadowRoots)) return;
  if (debounceTimer !== null) globalThis.clearTimeout(debounceTimer);
  debounceTimer = globalThis.setTimeout(flushMutations, DEBOUNCE_MS);
  // Cap the debounce so a page that mutates constantly still gets new content processed.
  if (maxWaitTimer === null) maxWaitTimer = globalThis.setTimeout(flushMutations, MAX_WAIT_MS);
}

const PAGE_ATTRS = '[data-midnight-bg], [data-midnight-text], [data-midnight-saturated], [data-midnight-orig-color], [data-midnight-media]';

/**
 * React to a class/style change on <html> or <body>: re-check the page's own dark mode and
 * re-classify only the elements Midnight already marked, without walking the whole document.
 */
function handlePageLevelChange() {
  if (!isActive) return;
  if (!isSiteInList(currentSettings?.forcedSites) && detectAlreadyDark()) {
    pageAlreadyDark = true;
    setDarkSkipState(true);
    teardown();
    watchPageDarkMode();
    return;
  }
  pageAlreadyDark = false;
  enqueueBySelector(document, PAGE_ATTRS);
  for (const sr of trackedShadowRoots) enqueueBySelector(sr, PAGE_ATTRS);
}

/**
 * While Midnight is paused because the page is already dark, watch <html> and <body> so a
 * switch back to the page's light mode turns Midnight on again without a reload.
 */
function watchPageDarkMode() {
  const root = document.documentElement;
  if (darkWatchObserver || !root || typeof MutationObserver !== 'function') return;
  darkWatchObserver = new MutationObserver(() => {
    if (!resolveEffectiveEnabled(currentSettings) || isSiteInList(currentSettings.disabledSites)) return;
    if (isSiteInList(currentSettings.forcedSites) || !detectAlreadyDark()) {
      stopWatchingPageDarkMode();
      pageAlreadyDark = false;
      activate(currentSettings);
    }
  });
  const options = { attributes: true, attributeFilter: ['class', 'style'], attributeOldValue: true };
  darkWatchObserver.observe(root, options);
  if (document.body && document.body !== root) darkWatchObserver.observe(document.body, options);
}

function stopWatchingPageDarkMode() {
  darkWatchObserver?.disconnect();
  darkWatchObserver = null;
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
    attributeFilter: ['class', 'style'], attributeOldValue: true,
  });
}

/**
 * Disconnect observers, remove injected styles/attributes, and restore original inline colors.
 */
export function teardown() {
  isActive = false;
  resetBuddyDismissed();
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
  if (maxWaitTimer !== null) {
    globalThis.clearTimeout(maxWaitTimer);
    maxWaitTimer = null;
  }
  pageChange.changed = false;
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

function setDarkSkipState(skipped) {
  if (typeof document === 'undefined') return;
  if (!globalThis.__midnightDarkSkippedDocs) {
    globalThis.__midnightDarkSkippedDocs = new WeakSet();
  }
  if (skipped) {
    globalThis.__midnightDarkSkippedDocs.add(document);
  } else {
    globalThis.__midnightDarkSkippedDocs.delete(document);
  }
}

function enqueueBySelector(root, selector) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  for (const el of root.querySelectorAll(selector)) {
    pendingElements.add(el);
  }
  if (pendingElements.size > 0 && rafId === null) {
    rafId = scheduleFrame(flushQueue);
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
    setDarkSkipState(false);
    stopWatchingPageDarkMode();
    teardown();
    return;
  }

  const isForced = isSiteInList(settings?.forcedSites);
  if (!isForced) {
    if (!isActive || pageAlreadyDark === null) {
      pageAlreadyDark = detectAlreadyDark();
    }
    if (pageAlreadyDark) {
      setDarkSkipState(true);
      teardown();
      watchPageDarkMode();
      return;
    }
    stopWatchingPageDarkMode();
  } else {
    stopWatchingPageDarkMode();
  }
  setDarkSkipState(false);

  const prevThemeId = currentTheme?.id;
  const wasActive = isActive;
  isActive = true;

  if (!wasActive && isTransparentChildFrame()) {
    document.documentElement?.setAttribute('data-midnight-transparent-frame', '1');
  }

  applyThemeVars(settings);
  syncAnimeBuddy(isActive, currentTheme, settings);

  if (!wasActive) {
    enqueueElements(document.documentElement);
    startObserver();
    return;
  }

  const themeChanged = prevThemeId !== currentTheme.id;
  const mediaChanged = prevMediaDim !== settings?.mediaDim;

  if (themeChanged) {
    const colorRoots = [document, ...trackedShadowRoots];
    for (const rootScope of colorRoots) {
      for (const el of rootScope.querySelectorAll?.('[data-midnight-orig-color]') ?? []) {
        pendingElements.add(el);
        restoreElementOrigColor(el, selfStyleTargets);
      }
      enqueueBySelector(rootScope, '[data-midnight-saturated], pre, pre *, code, code *');
    }
  }

  if (mediaChanged) {
    const nextMediaDim = settings?.mediaDim ?? 90;
    if (nextMediaDim >= 100) {
      document.querySelectorAll('[data-midnight-media]').forEach((el) => el.removeAttribute('data-midnight-media'));
      for (const sr of trackedShadowRoots) {
        sr.querySelectorAll?.('[data-midnight-media]')?.forEach((el) => el.removeAttribute('data-midnight-media'));
      }
    } else if ((prevMediaDim ?? 90) >= 100) {
      const mediaSel = 'img, video, [role="img"]';
      enqueueBySelector(document, mediaSel);
      for (const sr of trackedShadowRoots) {
        enqueueBySelector(sr, mediaSel);
      }
    }
  }
}

let osThemeMedia = null;
let lastRawSettings = null;

function handleOsThemeChange() {
  if (lastRawSettings?.autoMode === 'os') {
    handleSettingsUpdate(lastRawSettings);
  }
}

function syncOsThemeListener(settings) {
  const shouldWatch = settings?.autoMode === 'os';
  if (!shouldWatch) {
    osThemeMedia?.removeEventListener?.('change', handleOsThemeChange);
    osThemeMedia = null;
    return;
  }
  if (osThemeMedia) return;
  try {
    const mq = globalThis.window?.matchMedia?.('(prefers-color-scheme: dark)');
    if (mq?.addEventListener) {
      mq.addEventListener('change', handleOsThemeChange);
      osThemeMedia = mq;
    }
  } catch {
    // Ignore matchMedia errors in restricted contexts.
  }
}

function handleSettingsUpdate(settings) {
  lastRawSettings = settings;
  syncOsThemeListener(settings);
  if (resolveEffectiveEnabled(settings)) {
    activate(resolveSiteSettings(settings, globalThis.location?.href ?? ''));
  } else {
    stopWatchingPageDarkMode();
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

const alreadyInitialized =
  typeof document !== 'undefined' && Boolean(globalThis.__midnightEngineDocs?.has(document));

if (!alreadyInitialized) {
  const runtimeApi = (globalThis.browser ?? globalThis.chrome)?.runtime;
  if (runtimeApi?.onMessage?.addListener) {
    runtimeApi.onMessage.addListener((msg, _sender, sendResponse) => {
      if (msg?.type === 'SETTINGS_UPDATED' && msg.settings) {
        settingsVersion += 1;
        handleSettingsUpdate(msg.settings);
        return;
      }
      if (msg?.type === 'STUDY_TIMER_TICK' && isTopFrame()) {
        showStudyBreakBubble(msg.phase || 'break');
        return;
      }
      if (msg?.type === 'GET_PAGE_STATUS' && isTopFrame()) {
        if (!isActive || pageAlreadyDark === null) {
          pageAlreadyDark = detectAlreadyDark();
        }
        sendResponse({ alreadyDark: pageAlreadyDark, active: isActive });
      }
    });
  }

  const storageApi = (globalThis.browser ?? globalThis.chrome)?.storage;
  storageApi?.onChanged?.addListener((changes, areaName) => {
    if (areaName && areaName !== 'sync' && areaName !== 'local') return;
    if (changes && typeof changes === 'object') {
      const keys = Object.keys(changes);
      if (keys.length === 1 && keys[0] === '__midnightUseLocal') return;
    }
    refreshSettings();
  });

  if (typeof document !== 'undefined' && document.documentElement) {
    globalThis.__midnightEngineOwned = true;
    if (!globalThis.__midnightEngineDocs) {
      globalThis.__midnightEngineDocs = new WeakSet();
    }
    globalThis.__midnightEngineDocs.add(document);
    refreshSettings();
  }
}
