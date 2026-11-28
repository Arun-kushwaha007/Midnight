/**
 * Color parsing, WCAG contrast calculation, and dark-background contrast boosting.
 * @module utils/color
 */

const HEX_SHORT_RE = /^#([0-9a-f]{3})$/i;
const HEX_FULL_RE = /^#([0-9a-f]{6})$/i;
const RGB_RE = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*([0-9]*\.?[0-9]+))?\s*\)$/i;

/**
 * Parse a CSS color string (#rgb, #rrggbb, rgb(), rgba()) into { r, g, b, a }.
 * Returns null for 'transparent', zero-alpha colors, or unrecognized formats.
 * @param {string} str
 * @returns {{ r: number, g: number, b: number, a: number } | null}
 */
export function parseColor(str) {
  if (typeof str !== 'string') return null;
  const s = str.trim().toLowerCase();
  if (!s || s === 'transparent') return null;

  let match = HEX_SHORT_RE.exec(s);
  if (match) {
    const hex = match[1];
    return {
      r: parseInt(hex[0] + hex[0], 16),
      g: parseInt(hex[1] + hex[1], 16),
      b: parseInt(hex[2] + hex[2], 16),
      a: 1,
    };
  }

  match = HEX_FULL_RE.exec(s);
  if (match) {
    const hex = match[1];
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a: 1,
    };
  }

  match = RGB_RE.exec(s);
  if (match) {
    const r = Number(match[1]);
    const g = Number(match[2]);
    const b = Number(match[3]);
    const a = match[4] !== undefined ? Number(match[4]) : 1;

    if (r > 255 || g > 255 || b > 255 || a < 0 || a > 1 || a === 0) {
      return null;
    }
    return { r, g, b, a };
  }

  return null;
}

/**
 * Convert an 8-bit sRGB channel (0-255) to linear luminance component.
 * @param {number} channel
 * @returns {number}
 */
function toLinear(channel) {
  const srgb = channel / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

/**
 * Compute WCAG 2.1 relative luminance for an RGB color.
 * @param {{ r: number, g: number, b: number }} color
 * @returns {number}
 */
export function getRelativeLuminance({ r, g, b }) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Compute WCAG 2.1 contrast ratio between two RGB colors (1 to 21).
 * @param {{ r: number, g: number, b: number }} fg
 * @param {{ r: number, g: number, b: number }} bg
 * @returns {number}
 */
export function getContrastRatio(fg, bg) {
  const l1 = getRelativeLuminance(fg);
  const l2 = getRelativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Convert RGB (0-255) to HSL ({ h: 0-360, s: 0-100, l: 0-100 }).
 * @param {{ r: number, g: number, b: number }} rgb
 * @returns {{ h: number, s: number, l: number }}
 */
export function rgbToHsl({ r, g, b }) {
  const rNorm = r / 255;
  const gNorm = g / 255;
  const bNorm = b / 255;
  const max = Math.max(rNorm, gNorm, bNorm);
  const min = Math.min(rNorm, gNorm, bNorm);
  const l = (max + min) / 2;

  if (max === min) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h;
  if (max === rNorm) {
    h = (gNorm - bNorm) / d + (gNorm < bNorm ? 6 : 0);
  } else if (max === gNorm) {
    h = (bNorm - rNorm) / d + 2;
  } else {
    h = (rNorm - gNorm) / d + 4;
  }

  return { h: h * 60, s: s * 100, l: l * 100 };
}

/**
 * Convert a hue segment to an RGB channel value.
 * @param {number} p
 * @param {number} q
 * @param {number} t
 * @returns {number}
 */
function hueToChannel(p, q, t) {
  let wrapped = t;
  if (wrapped < 0) wrapped += 1;
  if (wrapped > 1) wrapped -= 1;
  if (wrapped < 1 / 6) return p + (q - p) * 6 * wrapped;
  if (wrapped < 1 / 2) return q;
  if (wrapped < 2 / 3) return p + (q - p) * (2 / 3 - wrapped) * 6;
  return p;
}

/**
 * Convert HSL ({ h: 0-360, s: 0-100, l: 0-100 }) to RGB (0-255).
 * @param {{ h: number, s: number, l: number }} hsl
 * @returns {{ r: number, g: number, b: number }}
 */
export function hslToRgb({ h, s, l }) {
  const hNorm = (((h % 360) + 360) % 360) / 360;
  const sNorm = Math.max(0, Math.min(100, s)) / 100;
  const lNorm = Math.max(0, Math.min(100, l)) / 100;

  if (sNorm === 0) {
    const val = Math.round(lNorm * 255);
    return { r: val, g: val, b: val };
  }

  const q = lNorm < 0.5 ? lNorm * (1 + sNorm) : lNorm + sNorm - lNorm * sNorm;
  const p = 2 * lNorm - q;

  return {
    r: Math.round(hueToChannel(p, q, hNorm + 1 / 3) * 255),
    g: Math.round(hueToChannel(p, q, hNorm) * 255),
    b: Math.round(hueToChannel(p, q, hNorm - 1 / 3) * 255),
  };
}

/**
 * Boost a foreground color's lightness on a dark background until it reaches minRatio.
 * Returns null if the colors cannot be parsed or already meet minRatio.
 * @param {string} fgStr
 * @param {string} bgStr
 * @param {number} [minRatio=4.5]
 * @returns {string | null}
 */
export function boostContrastForDarkBg(fgStr, bgStr, minRatio = 4.5) {
  const fg = parseColor(fgStr);
  const bg = parseColor(bgStr);
  if (!fg || !bg) return null;
  if (getContrastRatio(fg, bg) >= minRatio) return null;

  const { h, s, l } = rgbToHsl(fg);
  let low = l;
  let high = 100;
  let bestRgb = hslToRgb({ h, s, l: 100 });

  for (let i = 0; i < 16; i += 1) {
    const mid = (low + high) / 2;
    const candidate = hslToRgb({ h, s, l: mid });
    if (getContrastRatio(candidate, bg) >= minRatio) {
      bestRgb = candidate;
      high = mid;
    } else {
      low = mid;
    }
  }

  return `rgb(${bestRgb.r}, ${bestRgb.g}, ${bestRgb.b})`;
}
