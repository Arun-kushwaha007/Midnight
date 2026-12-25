import { parseColor, getRelativeLuminance, hasLightGradient } from '../utils/color.js';

/**
 * True when brightness, contrast or sepia differ from their neutral values.
 * @param {object} settings
 * @returns {boolean}
 */
export function needsPageFilter(settings) {
  const { brightness = 100, contrast = 100, sepia = 0 } = settings ?? {};
  return Number(brightness) !== 100 || Number(contrast) !== 100 || Number(sepia) !== 0;
}

/**
 * True for a background made only of light gradients (excluding gradient text and url() images).
 * @param {{ backgroundImage?: string, backgroundClip?: string, webkitBackgroundClip?: string }} style
 * @returns {boolean}
 */
export function isLightGradient(style) {
  return hasLightGradient(style?.backgroundImage ?? '', style);
}

export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/**
 * Mark `el` as styled by Midnight, so the observer can recognize Midnight's own style writes.
 * @param {WeakSet<Element>} [selfStyleTargets]
 * @param {Element} el
 */
export function markSelfStyle(selfStyleTargets, el) {
  if (!selfStyleTargets) return;
  selfStyleTargets.add(el);
}

/**
 * True when a computed style paints a light background color or light gradient.
 * @param {object | null | undefined} style
 * @returns {boolean}
 */
export function hasLightSurface(style) {
  const bg = parseColor(style?.backgroundColor);
  return Boolean(bg && bg.a >= 0.25 && getRelativeLuminance(bg) > 0.40) || hasLightGradient(style?.backgroundImage, style);
}

function parentOrHost(node) {
  return node.parentElement ?? node.getRootNode?.()?.host ?? null;
}

/**
 * Find the nearest light badge around `el` inside its <pre>/<code>, if any.
 * A badge already recolored by Midnight counts through its data-midnight-bg attribute.
 * @param {Element} el
 * @param {Window} win
 * @returns {Element | null}
 */
export function findLightBadge(el, win) {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const tag = node.tagName?.toUpperCase?.();
    if (tag === 'PRE' || tag === 'CODE') return null;
    if (node.hasAttribute?.('data-midnight-bg') || hasLightSurface(win.getComputedStyle(node))) return node;
  }
  return null;
}

/**
 * Background role behind `el` for contrast boosts: its own or an ancestor's data-midnight-bg,
 * otherwise estimated from light ancestor backgrounds that are not classified yet.
 * @param {Element} el
 * @param {Window} win
 * @returns {string | null}
 */
export function findBgRole(el, win) {
  let lightAncestors = 0;
  for (let node = el; node; node = parentOrHost(node)) {
    const role = node.getAttribute?.('data-midnight-bg');
    if (role) {
      if (node !== el && role === 'surface' && lightAncestors > 0) return 'surfaceAlt';
      return role;
    }
    if (node !== el && hasLightSurface(win.getComputedStyle(node))) lightAncestors += 1;
  }
  if (lightAncestors === 0) return null;
  return lightAncestors > 1 ? 'surfaceAlt' : 'surface';
}

/**
 * True when a <html> style change only touched Midnight's own `--midnight-*` variables.
 * Needs `attributeOldValue` on the observer; without an old value it returns false.
 * @param {MutationRecord} mutation
 * @returns {boolean}
 */
export function isMidnightVarsOnlyChange(mutation) {
  if (typeof mutation.oldValue !== 'string') return false;
  const pageDecls = (css) => (css ?? '').split(';').map((d) => d.trim()).filter((d) => d && !d.startsWith('--midnight-')).join(';');
  return pageDecls(mutation.oldValue) === pageDecls(mutation.target?.getAttribute?.('style'));
}

function withoutColor(css) {
  return (css ?? '').split(';').map((d) => d.trim()).filter((d) => d && !/^color\s*:/i.test(d)).join(';');
}

/**
 * True when a style mutation changed something other than `color`, judged from its old value.
 * @param {MutationRecord} mutation
 * @returns {boolean}
 */
export function styleChangedOutsideColor(mutation) {
  if (typeof mutation.oldValue !== 'string') return false;
  return withoutColor(mutation.oldValue) !== withoutColor(mutation.target?.getAttribute?.('style'));
}

const BORDER_SIDES = ['Top', 'Right', 'Bottom', 'Left'];
const SEMANTIC_SURFACE_SELECTOR = '.blob-code-addition, .blob-code-deletion';

/**
 * True when an element has at least one visible border side with a light border color.
 * @param {object | null | undefined} style
 * @returns {boolean}
 */
export function hasVisibleLightBorder(style) {
  if (!style) return false;
  for (const side of BORDER_SIDES) {
    const width = parseFloat(style[`border${side}Width`] ?? '');
    const bStyle = String(style[`border${side}Style`] ?? '').toLowerCase();
    if (!Number.isFinite(width) || width <= 0 || bStyle === 'none' || bStyle === 'hidden' || !bStyle) continue;
    const color = parseColor(style[`border${side}Color`]);
    if (color && color.a >= 0.25 && getRelativeLuminance(color) > 0.40) return true;
  }
  return false;
}

/**
 * True for semantic highlight/diff elements that should not be flattened to neutral surface bg.
 * @param {Element} el
 * @param {string} tag
 * @returns {boolean}
 */
export function isSemanticHighlight(el, tag) {
  if (tag === 'MARK') return true;
  return Boolean(el.matches?.(SEMANTIC_SURFACE_SELECTOR));
}
