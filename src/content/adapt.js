import { hasLightGradient } from '../utils/color.js';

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
