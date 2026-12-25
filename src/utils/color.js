/**
 * Color parsing, WCAG contrast calculation, and dark-background contrast boosting.
 * @module utils/color
 */

const HEX_RE = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC_COLOR_RE = /^([a-z]+)\((.+)\)$/i;
const NAMED_COLORS = {
  black: '#000000', white: '#ffffff', gray: '#808080', grey: '#808080', silver: '#c0c0c0',
  red: '#ff0000', maroon: '#800000', yellow: '#ffff00', olive: '#808000', lime: '#00ff00',
  green: '#008000', aqua: '#00ffff', cyan: '#00ffff', teal: '#008080', blue: '#0000ff',
  navy: '#000080', fuchsia: '#ff00ff', magenta: '#ff00ff', purple: '#800080', orange: '#ffa500',
  rebeccapurple: '#663399', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3', dimgray: '#696969', dimgrey: '#696969', whitesmoke: '#f5f5f5',
  ivory: '#fffff0', snow: '#fffafa', linen: '#faf0e6', beige: '#f5f5dc', aliceblue: '#f0f8ff',
  ghostwhite: '#f8f8ff', azure: '#f0ffff', mintcream: '#f5fffa', honeydew: '#f0fff0',
  lavender: '#e6e6fa', slategray: '#708090', slategrey: '#708090', darkslategray: '#2f4f4f',
  darkslategrey: '#2f4f4f', midnightblue: '#191970',
};
const GRAD_KEYWORDS = new Set([
  'to', 'top', 'bottom', 'left', 'right', 'center', 'at', 'circle', 'ellipse',
  'closest-side', 'farthest-side', 'closest-corner', 'farthest-corner', 'contain', 'cover',
  'in', 'srgb', 'oklab', 'oklch', 'hsl', 'shorter', 'longer', 'increasing', 'decreasing',
  'hue', 'from', 'transparent',
]);
const DIM_RE = /^(?:0|-?(?:\d+\.?\d*|\.\d+)(?:%|deg|rad|grad|turn|px|em|rem|vw|vh|vmin|vmax|ch|ex|cm|mm|in|pt|pc|fr|vi|vb|svw|svh|lvw|lvh|dvw|dvh))$/i;

/**
 * Parse a CSS numeric or percentage channel value.
 * @param {string} raw
 * @param {number} percentScale
 * @returns {number}
 */
function parseChannel(raw, percentScale) {
  if (!raw || raw === 'none') return 0;
  if (raw.endsWith('%')) {
    return (Number(raw.slice(0, -1)) / 100) * percentScale;
  }
  return Number(raw);
}

/**
 * Parse a CSS angle (deg, rad, grad, turn, or unitless degrees).
 * @param {string} raw
 * @returns {number}
 */
function parseAngle(raw) {
  if (!raw || raw === 'none') return 0;
  if (raw.endsWith('deg')) return Number(raw.slice(0, -3));
  if (raw.endsWith('grad')) return Number(raw.slice(0, -4)) * 0.9;
  if (raw.endsWith('rad')) return Number(raw.slice(0, -3)) * (180 / Math.PI);
  if (raw.endsWith('turn')) return Number(raw.slice(0, -4)) * 360;
  return Number(raw);
}

/**
 * Parse an alpha value (0..1, 0%..100%, or CSS Color 4 `none` -> 0). Returns null if invalid.
 * @param {string | undefined} raw
 * @returns {number | null}
 */
function parseAlphaRaw(raw) {
  if (raw === undefined) return 1;
  if (!raw) return null;
  if (raw === 'none') return 0;
  const a = raw.endsWith('%') ? Number(raw.slice(0, -1)) / 100 : Number(raw);
  if (!Number.isFinite(a)) return null;
  return Math.max(0, Math.min(1, a));
}

/**
 * Split a CSS color function's inner string into component tokens and optional alpha token.
 * Rejects mixed comma + slash syntax and empty/trailing comma items.
 * @param {string} inner
 * @returns {{ parts: string[], alphaRaw: string | undefined } | null}
 */
function splitColorArgs(inner) {
  const slashIdx = inner.indexOf('/');
  if (slashIdx !== -1 && inner.includes(',')) return null;
  const mainPart = (slashIdx === -1 ? inner : inner.slice(0, slashIdx)).trim();
  const alphaRaw = slashIdx === -1 ? undefined : inner.slice(slashIdx + 1).trim();
  let parts;
  if (mainPart.includes(',')) {
    parts = mainPart.split(',').map((p) => p.trim());
    if (parts.some((p) => !p)) return null;
  } else {
    parts = mainPart.split(/\s+/).filter(Boolean);
  }

  if (slashIdx === -1 && parts.length === 4) {
    return { parts: parts.slice(0, 3), alphaRaw: parts[3] };
  }
  if (parts.length !== 3) return null;
  return { parts, alphaRaw };
}

/**
 * Convert OKLab (L, a, b) to clamped 8-bit sRGB channels.
 * @param {number} L
 * @param {number} a
 * @param {number} b
 * @returns {{ r: number, g: number, b: number }}
 */
function oklabToSrgb(L, a, b) {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.2914855480 * b;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const rLin = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const gLin = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bLin = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  const toByte = (lin) => {
    const clamped = Math.max(0, Math.min(1, lin));
    const gamma = clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * (clamped ** (1 / 2.4)) - 0.055;
    return Math.round(Math.max(0, Math.min(1, gamma)) * 255);
  };

  return { r: toByte(rLin), g: toByte(gLin), b: toByte(bLin) };
}

/**
 * Internal color parser that preserves valid zero-alpha colors (a = 0) while returning null
 * for invalid or unsupported color syntax.
 * @param {string} str
 * @returns {{ r: number, g: number, b: number, a: number } | null}
 */
function parseColorRaw(str) {
  if (typeof str !== 'string') return null;
  let s = str.trim().toLowerCase();
  if (!s) return null;
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (Object.hasOwn(NAMED_COLORS, s)) s = NAMED_COLORS[s];

  const hexMatch = HEX_RE.exec(s);
  if (hexMatch) {
    const hex = hexMatch[1];
    if (hex.length === 3 || hex.length === 4) {
      const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
      return {
        r: parseInt(hex[0] + hex[0], 16),
        g: parseInt(hex[1] + hex[1], 16),
        b: parseInt(hex[2] + hex[2], 16),
        a,
      };
    }
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return {
      r: parseInt(hex.slice(0, 2), 16),
      g: parseInt(hex.slice(2, 4), 16),
      b: parseInt(hex.slice(4, 6), 16),
      a,
    };
  }

  const fnMatch = FUNC_COLOR_RE.exec(s);
  if (!fnMatch) return null;
  const fn = fnMatch[1];
  const inner = fnMatch[2].trim();

  if (fn === 'color') {
    const slashIdx = inner.indexOf('/');
    if (slashIdx !== -1 && inner.includes(',')) return null;
    const main = (slashIdx === -1 ? inner : inner.slice(0, slashIdx)).trim().split(/\s+/);
    const alpha = parseAlphaRaw(slashIdx === -1 ? undefined : inner.slice(slashIdx + 1).trim());
    if (alpha === null || main.length !== 4 || main[0] !== 'srgb') return null;
    const r = parseChannel(main[1], 1);
    const g = parseChannel(main[2], 1);
    const b = parseChannel(main[3], 1);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
    return {
      r: Math.round(Math.max(0, Math.min(1, r)) * 255),
      g: Math.round(Math.max(0, Math.min(1, g)) * 255),
      b: Math.round(Math.max(0, Math.min(1, b)) * 255),
      a: alpha,
    };
  }

  const split = splitColorArgs(inner);
  if (!split) return null;
  const a = parseAlphaRaw(split.alphaRaw);
  if (a === null) return null;
  const [p0, p1, p2] = split.parts;

  if (fn === 'rgb' || fn === 'rgba') {
    const r = parseChannel(p0, 255);
    const g = parseChannel(p1, 255);
    const b = parseChannel(p2, 255);
    if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
    return {
      r: Math.round(Math.max(0, Math.min(255, r))),
      g: Math.round(Math.max(0, Math.min(255, g))),
      b: Math.round(Math.max(0, Math.min(255, b))),
      a,
    };
  }

  if (fn === 'hsl' || fn === 'hsla') {
    const h = parseAngle(p0);
    const sat = parseChannel(p1, 100);
    const l = parseChannel(p2, 100);
    if (!Number.isFinite(h) || !Number.isFinite(sat) || !Number.isFinite(l)) return null;
    return { ...hslToRgb({ h, s: sat, l }), a };
  }

  if (fn === 'oklab' || fn === 'oklch') {
    const L = parseChannel(p0, 1);
    if (fn === 'oklab') {
      const ca = parseChannel(p1, 0.4);
      const cb = parseChannel(p2, 0.4);
      if (!Number.isFinite(L) || !Number.isFinite(ca) || !Number.isFinite(cb)) return null;
      return { ...oklabToSrgb(L, ca, cb), a };
    }
    const C = parseChannel(p1, 0.4);
    const H = parseAngle(p2);
    if (!Number.isFinite(L) || !Number.isFinite(C) || !Number.isFinite(H)) return null;
    const rad = (H * Math.PI) / 180;
    return { ...oklabToSrgb(L, C * Math.cos(rad), C * Math.sin(rad)), a };
  }

  return null;
}

/**
 * Parse a CSS color string (hex, named, rgb(), hsl(), oklch(), oklab(), color(srgb ...))
 * into { r, g, b, a }. Returns null for 'transparent', zero-alpha colors, or unrecognized formats.
 * @param {string} str
 * @returns {{ r: number, g: number, b: number, a: number } | null}
 */
export function parseColor(str) {
  const c = parseColorRaw(str);
  return c && c.a > 0 ? c : null;
}

/**
 * Convert an 8-bit sRGB channel (0-255) to linear luminance component.
 * @param {number} channel
 * @returns {number}
 */
function toLinear(channel) {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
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
 * Alpha-composite a foreground color over an opaque background color.
 * @param {{ r: number, g: number, b: number, a?: number }} fg
 * @param {{ r: number, g: number, b: number }} bg
 * @returns {{ r: number, g: number, b: number }}
 */
export function compositeOver(fg, bg) {
  const a = fg.a ?? 1;
  if (a >= 1) return fg;
  return {
    r: Math.round(fg.r * a + bg.r * (1 - a)),
    g: Math.round(fg.g * a + bg.g * (1 - a)),
    b: Math.round(fg.b * a + bg.b * (1 - a)),
  };
}

/**
 * Boost a foreground color's lightness on a dark background until the composited
 * result reaches minRatio. Falls back to an opaque boosted color when the original
 * alpha cannot meet minRatio even at maximum lightness.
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
  if (getContrastRatio(compositeOver(fg, bg), bg) >= minRatio) return null;

  const { h, s, l } = rgbToHsl(fg);
  const maxAtAlpha = compositeOver({ ...hslToRgb({ h, s, l: 100 }), a: fg.a }, bg);
  const effectiveAlpha = fg.a < 1 && getContrastRatio(maxAtAlpha, bg) >= minRatio ? fg.a : 1;

  let low = l;
  let high = 100;
  let bestRgb = hslToRgb({ h, s, l: 100 });

  for (let i = 0; i < 16; i += 1) {
    const mid = (low + high) / 2;
    const candidate = hslToRgb({ h, s, l: mid });
    const composited = effectiveAlpha < 1 ? compositeOver({ ...candidate, a: effectiveAlpha }, bg) : candidate;
    if (getContrastRatio(composited, bg) >= minRatio) {
      bestRgb = candidate;
      high = mid;
    } else {
      low = mid;
    }
  }

  return effectiveAlpha < 1
    ? `rgba(${bestRgb.r}, ${bestRgb.g}, ${bestRgb.b}, ${effectiveAlpha})`
    : `rgb(${bestRgb.r}, ${bestRgb.g}, ${bestRgb.b})`;
}

/**
 * Check whether an RGB color is noticeably chromatic (e.g., error red or diff green)
 * rather than neutral/slate gray text.
 * @param {{ r: number, g: number, b: number } | null} rgb
 * @returns {boolean}
 */
export function isSaturatedColor(rgb) {
  if (!rgb) return false;
  const chroma = (Math.max(rgb.r, rgb.g, rgb.b) - Math.min(rgb.r, rgb.g, rgb.b)) / 255;
  const { s } = rgbToHsl(rgb);
  return s >= 35 && chroma >= 0.2;
}

function splitTopLevel(str, byComma) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth < 0) return null;
    } else if (depth === 0 && (byComma ? ch === ',' : /\s/.test(ch))) {
      const seg = str.slice(start, i).trim();
      if (byComma || seg) parts.push(seg);
      start = i + 1;
    }
  }
  if (depth !== 0) return null;
  const tail = str.slice(start).trim();
  if (byComma || tail) parts.push(tail);
  return parts;
}

/**
 * Return true if a CSS background-image string is a light gradient without a url() image,
 * `background-clip: text`, dark stops, or unparseable/unsupported color expressions.
 * @param {string} bgImage
 * @param {{ backgroundClip?: string, webkitBackgroundClip?: string }} [style]
 * @returns {boolean}
 */
export function hasLightGradient(bgImage, style) {
  if (typeof bgImage !== 'string' || !bgImage || bgImage === 'none') return false;
  if (`${style?.backgroundClip ?? ''} ${style?.webkitBackgroundClip ?? ''}`.includes('text')) return false;
  const lower = bgImage.toLowerCase();
  if (!lower.includes('-gradient(') || lower.includes('url(') || lower.includes('var(') || lower.includes('color-mix(')) {
    return false;
  }

  const gradRe = /(?:repeating-)?(?:linear|radial|conic)-gradient\(/gi;
  let match;
  let gradCount = 0;
  let visibleCount = 0;

  while ((match = gradRe.exec(bgImage)) !== null) {
    gradCount += 1;
    let depth = 1;
    let i = match.index + match[0].length;
    const start = i;
    while (i < bgImage.length && depth > 0) {
      if (bgImage[i] === '(') depth += 1;
      else if (bgImage[i] === ')') depth -= 1;
      i += 1;
    }
    if (depth !== 0) return false;
    gradRe.lastIndex = i;

    const args = splitTopLevel(bgImage.slice(start, i - 1), true);
    if (!args || args.some((a) => !a)) return false;

    for (const arg of args) {
      const tokens = splitTopLevel(arg, false);
      if (!tokens) return false;
      for (const tok of tokens) {
        const t = tok.toLowerCase();
        if (GRAD_KEYWORDS.has(t) || DIM_RE.test(t)) continue;
        const parsed = parseColorRaw(t);
        if (!parsed) return false;
        if (parsed.a < 0.25) {
          if (parsed.a > 0.05 && getRelativeLuminance(parsed) <= 0.40) return false;
          continue;
        }
        visibleCount += 1;
        if (getRelativeLuminance(parsed) <= 0.40) return false;
      }
    }
  }

  return gradCount > 0 && visibleCount > 0;
}
