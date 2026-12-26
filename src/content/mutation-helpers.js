import { EARLY_STYLE_ID, ENGINE_STYLE_ID } from '../utils/frame-utils.js';
import { isMidnightVarsOnlyChange, styleChangedOutsideColor } from './adapt.js';

export const FILTER_OVERLAY_ID = 'midnight-filter-overlay';
export const BUDDY_ID = 'midnight-anime-buddy';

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
