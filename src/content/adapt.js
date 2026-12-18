import { parseColor, getRelativeLuminance } from '../utils/color.js';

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
 * True for a background made only of linear gradients whose visible stops are all light.
 * Images, other gradient types, gradient text and unparsed color formats are left alone.
 * @param {{ backgroundImage?: string, backgroundClip?: string, webkitBackgroundClip?: string }} style
 * @returns {boolean}
 */
export function isLightGradient(style) {
  const image = style?.backgroundImage ?? '';
  if (!image.includes('linear-gradient(')) return false;
  if (/url\(|radial-gradient|conic-gradient|(?:lab|lch|color|hwb|hsl)\(/.test(image)) return false;
  if (`${style.backgroundClip} ${style.webkitBackgroundClip}`.includes('text')) return false;

  const stops = (image.match(/rgba?\([^)]*\)/g) ?? []).map(parseColor).filter((c) => c && c.a > 0.05);
  return stops.length > 0 && stops.every((c) => getRelativeLuminance(c) > 0.4);
}
