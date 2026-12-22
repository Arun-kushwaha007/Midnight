import { themeToCssVars } from '../themes.js';
import {
  parseColor,
  getRelativeLuminance,
  boostContrastForDarkBg,
  isSaturatedColor,
  hasLightGradient,
} from '../utils/color.js';
import { needsPageFilter, isMidnightVarsOnlyChange, styleChangedOutsideColor, SVG_NAMESPACE, markSelfStyle, hasLightSurface, findLightBadge, findBgRole } from './adapt.js';

export const EARLY_STYLE_ID = 'midnight-early-style';
export const ENGINE_STYLE_ID = 'midnight-engine-style';
export const FILTER_OVERLAY_ID = 'midnight-filter-overlay';
export const BUDDY_ID = 'midnight-anime-buddy';

const SKIP_TAGS = new Set(['IMG', 'VIDEO', 'CANVAS', 'SVG', 'IFRAME', 'SCRIPT', 'STYLE', 'NOSCRIPT', 'LINK', 'META']);

export const MIDNIGHT_ATTRS = [
  'data-midnight-bg',
  'data-midnight-gradient',
  'data-midnight-text',
  'data-midnight-media',
  'data-midnight-code-fg',
  'data-midnight-fg-boosted',
  'data-midnight-saturated',
  'data-midnight-orig-color',
  'data-midnight-orig-color-priority',
  'data-midnight-boosted-color',
  'data-midnight-transparent-frame',
];

const ALREADY_DARK_LUMINANCE = 0.18;

/**
 * Return true when executing in the top-level browsing context (not an iframe).
 * @returns {boolean}
 */
export function isTopFrame() {
  try {
    return globalThis.window === globalThis.top;
  } catch {
    return false;
  }
}

/** Strip an optional leading `www.` prefix from a hostname.
 * @param {string} host
 * @returns {string}
 */
export function normalizeDomain(host) {
  return typeof host === 'string' ? host.trim().toLowerCase().replace(/^www\./, '') : '';
}

/**
 * Collect relevant hostnames for the current frame (and top/ancestor frame when in an iframe).
 * Includes `'file://'` for local file documents so per-site toggles work on local files.
 * @returns {string[]}
 */
export function getFrameHostnames() {
  const hosts = new Set();
  if (globalThis.location?.protocol === 'file:') {
    hosts.add('file://');
  }
  const selfHost = normalizeDomain(globalThis.location?.hostname);
  if (selfHost) hosts.add(selfHost);

  try {
    if (globalThis.top?.location?.protocol === 'file:') hosts.add('file://');
    const topHost = normalizeDomain(globalThis.top?.location?.hostname);
    if (topHost) hosts.add(topHost);
  } catch {
    // Cross-origin top frame: fall back to ancestorOrigins / referrer below.
  }

  try {
    const origin = globalThis.location?.ancestorOrigins?.[0];
    if (origin) {
      const host = normalizeDomain(new URL(origin).hostname);
      if (host) hosts.add(host);
    } else if (!isTopFrame() && globalThis.document?.referrer) {
      const host = normalizeDomain(new URL(globalThis.document.referrer).hostname);
      if (host) hosts.add(host);
    }
  } catch {
    // Ignore malformed origin/referrer URLs.
  }

  return [...hosts];
}

/**
 * Check whether any hostname for the current frame appears in a domain list (ignoring `www.`).
 * @param {string[] | undefined} list
 * @returns {boolean}
 */
export function isSiteInList(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  const frameHosts = getFrameHostnames();
  if (frameHosts.length === 0) return false;
  const normalizedList = new Set(list.map((item) => (item === 'file://' ? 'file://' : normalizeDomain(item))).filter(Boolean));
  return frameHosts.some((host) => normalizedList.has(host));
}

function withMidnightStylesDisabled(doc, fn) {
  const earlyStyle = doc?.getElementById?.(EARLY_STYLE_ID);
  const engineStyle = doc?.getElementById?.(ENGINE_STYLE_ID);
  const prevEarlyDisabled = earlyStyle?.disabled ?? false;
  const prevEngineDisabled = engineStyle?.disabled ?? false;

  if (earlyStyle) earlyStyle.disabled = true;
  if (engineStyle) engineStyle.disabled = true;

  try {
    return fn();
  } finally {
    if (earlyStyle) earlyStyle.disabled = prevEarlyDisabled;
    if (engineStyle) engineStyle.disabled = prevEngineDisabled;
  }
}

/**
 * Inspect html/body computed backgrounds and color-scheme to detect pages that are already dark.
 * Temporarily disables Midnight's injected styles so they do not affect the measurement.
 * @returns {boolean}
 */
export function detectAlreadyDark() {
  const doc = globalThis.document;
  const root = doc?.documentElement;
  if (!root) return false;

  const win = doc.defaultView ?? globalThis;
  if (typeof win.getComputedStyle !== 'function') return false;

  return withMidnightStylesDisabled(doc, () => {
    const htmlStyle = win.getComputedStyle(root);
    const bodyStyle = doc.body ? win.getComputedStyle(doc.body) : null;

    const bodyBg = bodyStyle ? parseColor(bodyStyle.backgroundColor) : null;
    const htmlBg = htmlStyle ? parseColor(htmlStyle.backgroundColor) : null;
    const effectiveBg =
      bodyBg && bodyBg.a >= 0.25
        ? bodyBg
        : htmlBg && htmlBg.a >= 0.25
          ? htmlBg
          : null;

    if (effectiveBg) {
      return getRelativeLuminance(effectiveBg) < ALREADY_DARK_LUMINANCE;
    }

    const colorScheme = (bodyStyle?.colorScheme || htmlStyle?.colorScheme || '').trim().toLowerCase();
    if (colorScheme === 'dark' || colorScheme === 'only dark') {
      return true;
    }

    if (!isTopFrame()) {
      try {
        const parentDoc = globalThis.parent?.document;
        const parentRoot = parentDoc?.documentElement;
        if (parentDoc && parentRoot && !parentDoc.getElementById(ENGINE_STYLE_ID)) {
          const pWin = parentDoc.defaultView ?? globalThis.parent;
          const pBodyBg = parentDoc.body ? parseColor(pWin?.getComputedStyle?.(parentDoc.body)?.backgroundColor) : null;
          const pHtmlBg = parseColor(pWin?.getComputedStyle?.(parentRoot)?.backgroundColor);
          const pEff = pBodyBg && pBodyBg.a >= 0.25 ? pBodyBg : pHtmlBg && pHtmlBg.a >= 0.25 ? pHtmlBg : null;
          if (pEff && getRelativeLuminance(pEff) < ALREADY_DARK_LUMINANCE) {
            return true;
          }
        }
      } catch {
        // Cross-origin parent iframe; skip parent check.
      }
    }

    return false;
  });
}

/**
 * Detect whether a child iframe document has a transparent root canvas (no background on html/body),
 * so Midnight does not turn transparent embedded overlays into opaque dark boxes.
 * @returns {boolean}
 */
export function isTransparentChildFrame() {
  if (isTopFrame()) return false;
  const doc = globalThis.document;
  const root = doc?.documentElement;
  if (!root) return false;
  const win = doc.defaultView ?? globalThis;
  if (typeof win.getComputedStyle !== 'function') return false;

  return withMidnightStylesDisabled(doc, () => {
    const htmlStyle = win.getComputedStyle(root);
    const bodyStyle = doc.body ? win.getComputedStyle(doc.body) : null;
    const htmlBg = htmlStyle ? parseColor(htmlStyle.backgroundColor) : null;
    const bodyBg = bodyStyle ? parseColor(bodyStyle.backgroundColor) : null;
    const hasSolidBg = Boolean((htmlBg && htmlBg.a >= 0.05) || (bodyBg && bodyBg.a >= 0.05));
    const hasGrad =
      (htmlStyle?.backgroundImage && htmlStyle.backgroundImage !== 'none') ||
      (bodyStyle?.backgroundImage && bodyStyle.backgroundImage !== 'none');

    return !hasSolidBg && !hasGrad;
  });
}

/**
 * Create or remove the viewport filter overlay in the top frame.
 * Kept out of the DOM when brightness=100, contrast=100, and sepia=0 to preserve fixed positioning.
 * @param {object} settings
 * @param {boolean} active
 */
export function syncFilterOverlay(settings, active) {
  const doc = globalThis.document;
  const root = doc?.documentElement;
  if (!root) return;

  const needsFilter = active && isTopFrame() && needsPageFilter(settings);

  const existing = doc.getElementById(FILTER_OVERLAY_ID);
  if (!needsFilter) {
    existing?.remove();
    return;
  }

  if (!existing) {
    const overlay = doc.createElement('div');
    overlay.id = FILTER_OVERLAY_ID;
    overlay.setAttribute('aria-hidden', 'true');
    root.appendChild(overlay);
  }
}

/**
 * Restore an element's original inline color and !important priority if modified by Midnight.
 * `onlyIfUnchanged` keeps a new inline color the page itself set during reclassification.
 * @param {Element} el
 * @param {WeakSet<Element>} [selfStyleTargets]
 * @param {boolean} [onlyIfUnchanged=false]
 */
export function restoreElementOrigColor(el, selfStyleTargets, onlyIfUnchanged = false) {
  if (!el?.hasAttribute?.('data-midnight-orig-color')) return;
  const origColor = el.getAttribute('data-midnight-orig-color');
  const origPriority = el.getAttribute('data-midnight-orig-color-priority') || '';
  const boostedRecorded = el.getAttribute('data-midnight-boosted-color');
  const currentInline = el.style.getPropertyValue('color');

  const siteChangedInline =
    onlyIfUnchanged && boostedRecorded !== null && currentInline !== boostedRecorded;

  if (!siteChangedInline) {
    markSelfStyle(selfStyleTargets, el);
    if (origColor) {
      el.style.setProperty('color', origColor, origPriority);
    } else {
      el.style.removeProperty('color');
    }
  }

  el.removeAttribute('data-midnight-orig-color');
  el.removeAttribute('data-midnight-orig-color-priority');
  el.removeAttribute('data-midnight-boosted-color');
  el.removeAttribute('data-midnight-code-fg');
  el.removeAttribute('data-midnight-fg-boosted');
}

/** Apply a contrast-boosted inline color while recording the original color and priority.
 * @param {Element} el
 * @param {string} boosted
 * @param {boolean} isCode
 * @param {WeakSet<Element>} [selfStyleTargets]
 */
export function applyBoostedColor(el, boosted, isCode, selfStyleTargets) {
  if (!el.hasAttribute('data-midnight-orig-color')) {
    el.setAttribute('data-midnight-orig-color', el.style.getPropertyValue('color') || '');
    el.setAttribute('data-midnight-orig-color-priority', el.style.getPropertyPriority('color') || '');
  }

  if (
    el.style.getPropertyValue('color') !== boosted ||
    el.style.getPropertyPriority('color') !== 'important'
  ) {
    markSelfStyle(selfStyleTargets, el);
    el.style.setProperty('color', boosted, 'important');
  }

  el.setAttribute('data-midnight-boosted-color', el.style.getPropertyValue('color') || boosted);
  el.setAttribute(isCode ? 'data-midnight-code-fg' : 'data-midnight-fg-boosted', '1');
}

/** Ensure the engine stylesheet is injected inside an open ShadowRoot.
 * @param {ShadowRoot} shadowRoot
 * @param {string} cssText
 */
export function ensureShadowStyle(shadowRoot, cssText) {
  if (!shadowRoot || shadowRoot.getElementById?.(ENGINE_STYLE_ID)) return;
  if (shadowRoot.querySelector?.(`#${ENGINE_STYLE_ID}`)) return;
  const doc = shadowRoot.ownerDocument ?? globalThis.document;
  if (!doc) return;
  const style = doc.createElement('style');
  style.id = ENGINE_STYLE_ID;
  style.textContent = cssText;
  shadowRoot.appendChild(style);
}

/** Remove Midnight styles and attributes and restore boosted colors in a Document or ShadowRoot.
 * @param {Document | ShadowRoot} root
 * @param {WeakSet<Element>} [selfStyleTargets]
 */
export function cleanupRoot(root, selfStyleTargets) {
  if (!root) return;
  const styleEl = root.getElementById?.(ENGINE_STYLE_ID) ?? root.querySelector?.(`#${ENGINE_STYLE_ID}`);
  styleEl?.remove();

  root.documentElement?.removeAttribute?.('data-midnight-transparent-frame');
  if (typeof root.querySelectorAll !== 'function') return;
  for (const el of root.querySelectorAll('[data-midnight-orig-color]')) {
    restoreElementOrigColor(el, selfStyleTargets);
  }
  for (const attr of MIDNIGHT_ATTRS) {
    root.querySelectorAll(`[${attr}]`).forEach((el) => el.removeAttribute(attr));
  }
}

/** Write `--midnight-*` CSS custom properties onto `document.documentElement.style`. */
export function applyCssVarsToRoot(theme, settings) {
  const root = globalThis.document?.documentElement;
  if (!root) return;
  for (const decl of themeToCssVars(theme, settings).split('\n')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim();
    const val = decl.slice(colonIdx + 1).replace(/;$/, '').trim();
    root.style.setProperty(prop, val);
  }
}

/** Classify and annotate a single DOM element for dark-mode backgrounds, text, media, or code contrast.
 * @param {Element} el
 * @param {ReturnType<import('../themes.js').getTheme>} theme
 * @param {object | null} settings
 * @param {WeakSet<Element>} [selfStyleTargets]
 */
export function classifyElement(el, theme, settings, selfStyleTargets) {
  if (
    !el ||
    el.nodeType !== 1 ||
    el.id === FILTER_OVERLAY_ID ||
    el.id === BUDDY_ID ||
    el.closest?.(`#${BUDDY_ID}`)
  ) {
    return;
  }

  const win = el.ownerDocument?.defaultView ?? globalThis;
  // Inline SVG reports a lowercase tagName, so compare in upper case and skip SVG content.
  const tag = el.tagName?.toUpperCase?.() ?? '';
  if (el.namespaceURI === SVG_NAMESPACE && tag !== 'FOREIGNOBJECT') return;

  if (tag === 'IMG' || tag === 'VIDEO' || el.getAttribute('role') === 'img') {
    const hadMidnightMedia = el.hasAttribute('data-midnight-media');
    if (hadMidnightMedia) el.removeAttribute('data-midnight-media');
    const mediaStyle = win.getComputedStyle(el);
    const hasSiteFilter = Boolean(mediaStyle?.filter && mediaStyle.filter !== 'none');
    if (!hasSiteFilter && (settings?.mediaDim ?? 90) < 100) {
      el.setAttribute('data-midnight-media', 'dim');
    }
    return;
  } else if (SKIP_TAGS.has(tag)) {
    return;
  }

  // Undo Midnight's own color overrides before measuring, so site style changes are seen accurately.
  restoreElementOrigColor(el, selfStyleTargets, true);
  if (el.hasAttribute('data-midnight-bg')) el.removeAttribute('data-midnight-bg');
  if (el.hasAttribute('data-midnight-gradient')) el.removeAttribute('data-midnight-gradient');
  if (el.hasAttribute('data-midnight-text')) el.removeAttribute('data-midnight-text');
  if (el.hasAttribute('data-midnight-saturated')) el.removeAttribute('data-midnight-saturated');

  const style = win.getComputedStyle(el);
  if (!style) return;

  if (el.closest?.('pre, code')) {
    const isCodeContainer = tag === 'PRE' || tag === 'CODE';
    const innerBg = isCodeContainer ? null : parseColor(style.backgroundColor);
    const hasLightInnerSurface = !isCodeContainer && (
      Boolean(innerBg && innerBg.a >= 0.25 && getRelativeLuminance(innerBg) > 0.40) ||
      hasLightGradient(style.backgroundImage, style)
    );
    if (isCodeContainer && hasLightGradient(style.backgroundImage, style)) {
      el.setAttribute('data-midnight-gradient', '1');
    }
    if (!hasLightInnerSurface && !findLightBadge(el, win)) {
      // Links keep the normal link handling below instead of a fixed code color.
      if (tag !== 'A') {
        if (style.color) {
          const boosted = boostContrastForDarkBg(style.color, theme.codeBg, 4.5);
          if (boosted) applyBoostedColor(el, boosted, true, selfStyleTargets);
        }
        return;
      }
    }
  }

  const bg = parseColor(style.backgroundColor);
  const lightBg = Boolean(bg && bg.a >= 0.25 && getRelativeLuminance(bg) > 0.40);
  const lightGrad = hasLightGradient(style.backgroundImage, style);
  if (lightBg || lightGrad) {
    const host = el.getRootNode?.()?.host;
    const hasSurfaceAncestor = Boolean(
      el.parentElement?.closest('[data-midnight-bg="surface"]') || host?.closest?.('[data-midnight-bg="surface"]')
    );
    el.setAttribute('data-midnight-bg', hasSurfaceAncestor ? 'surfaceAlt' : 'surface');
    if (lightGrad) el.setAttribute('data-midnight-gradient', '1');
  }

  const fg = parseColor(style.color);
  if (fg && fg.a >= 0.1) {
    if (tag !== 'A' && isSaturatedColor(fg)) {
      el.setAttribute('data-midnight-saturated', '1');
      const bgRole = findBgRole(el, win);
      const targetBg = bgRole === 'surfaceAlt' ? theme.surfaceAlt : bgRole === 'surface' ? theme.surface : theme.bg;
      const boosted = boostContrastForDarkBg(style.color, targetBg, 4.5);
      if (boosted) applyBoostedColor(el, boosted, false, selfStyleTargets);
    } else {
      const lum = getRelativeLuminance(fg);
      if (lum < 0.40) {
        el.setAttribute('data-midnight-text', lum >= 0.25 ? 'muted' : 'primary');
      }
    }
  }
}

const IGNORED_IDS = new Set([EARLY_STYLE_ID, ENGINE_STYLE_ID, FILTER_OVERLAY_ID, BUDDY_ID]);

/**
 * Collect non-Midnight DOM mutation roots from a MutationRecord batch. class/style changes on
 * <html> or <body> are reported through `pageChange` instead of becoming roots to re-walk.
 * @param {MutationRecord[]} mutations
 * @param {Set<Node>} outRoots
 * @param {WeakSet<Element>} selfStyleTargets
 * @param {{ changed: boolean }} [pageChange]
 * @param {WeakSet<ShadowRoot>} [removedShadowRoots]
 * @returns {boolean}
 */
export function collectMutationRoots(mutations, outRoots, selfStyleTargets, pageChange, removedShadowRoots) {
  const root = globalThis.document?.documentElement;
  const body = globalThis.document?.body;
  let hasRelevant = false;
  for (const mutation of mutations) {
    const target = mutation.target;
    if (IGNORED_IDS.has(target?.id) || target?.closest?.(`#${BUDDY_ID}`)) continue;
    if (mutation.type === 'attributes') {
      if (mutation.attributeName?.startsWith('data-midnight-')) continue;
      // A style record on an element whose inline color is still the one Midnight wrote is
      // Midnight's own write, however late the record arrives. Records come with the old value,
      // so a page change to another style property is still seen.
      if (
        mutation.attributeName === 'style' &&
        selfStyleTargets.has(target) &&
        target.hasAttribute?.('data-midnight-boosted-color') &&
        target.style?.getPropertyValue('color') === target.getAttribute('data-midnight-boosted-color') &&
        !styleChangedOutsideColor(mutation)
      ) continue;
      if ((target === root || target === body) && (mutation.attributeName === 'class' || mutation.attributeName === 'style')) {
        if (target === root && mutation.attributeName === 'style' && isMidnightVarsOnlyChange(mutation)) continue;
        if (pageChange) {
          pageChange.changed = true;
          hasRelevant = true;
        }
        continue;
      }
      if (target?.nodeType === 1) {
        outRoots.add(target);
        hasRelevant = true;
      }
      continue;
    }
    if (mutation.type === 'childList') {
      if (removedShadowRoots) {
        for (const node of mutation.removedNodes ?? []) {
          if (node.nodeType !== 1) continue;
          if (node.shadowRoot) removedShadowRoots.add(node.shadowRoot);
          for (const el of node.querySelectorAll?.('*') ?? []) {
            if (el.shadowRoot) removedShadowRoots.add(el.shadowRoot);
          }
        }
      }
      for (const node of mutation.addedNodes) {
        if (node.nodeType === 1 && !IGNORED_IDS.has(node.id)) {
          outRoots.add(node);
          hasRelevant = true;
        }
      }
    }
  }
  return hasRelevant;
}
