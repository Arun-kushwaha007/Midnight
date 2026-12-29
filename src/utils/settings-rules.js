import { normalizeDomain } from './frame-utils.js';

const HHMM_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VALID_MODES = new Set(['manual', 'os', 'schedule']);
const BLOCKED_RULE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const SAFE_THEME_SLUG_RE = /^[a-z0-9-]+$/i;
const RULE_BOUNDS = {
  contrast: [50, 150],
  brightness: [50, 150],
  mediaDim: [50, 100],
  sepia: [0, 100],
};

/**
 * Parse HH:MM (24-hour) into minutes since midnight, or null if invalid.
 * @param {string} raw
 * @returns {number | null}
 */
export function parseScheduleMinutes(raw) {
  if (typeof raw !== 'string') return null;
  const m = HHMM_RE.exec(raw.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * Return true if `now` falls within [startStr, endStr), supporting overnight ranges.
 * @param {Date} now
 * @param {string} startStr
 * @param {string} endStr
 * @returns {boolean}
 */
export function isWithinSchedule(now, startStr, endStr) {
  const start = parseScheduleMinutes(startStr);
  const end = parseScheduleMinutes(endStr);
  if (start === null || end === null || start === end) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

/**
 * Normalize autoMode to 'manual', 'os', or 'schedule'.
 * @param {string} mode
 * @returns {'manual' | 'os' | 'schedule'}
 */
export function normalizeAutoMode(mode) {
  return VALID_MODES.has(mode) ? mode : 'manual';
}

/**
 * Determine whether Midnight should be active given settings, OS dark preference, and current time.
 * @param {object} settings
 * @param {{ prefersDark?: boolean, now?: Date }} [env]
 * @returns {boolean}
 */
export function resolveEffectiveEnabled(settings, env = {}) {
  const mode = normalizeAutoMode(settings?.autoMode);
  if (mode === 'os') {
    if (typeof env.prefersDark === 'boolean') return env.prefersDark;
    try {
      return Boolean(globalThis.window?.matchMedia?.('(prefers-color-scheme: dark)')?.matches);
    } catch {
      return Boolean(settings?.enabled);
    }
  }
  if (mode === 'schedule') {
    return isWithinSchedule(
      env.now instanceof Date ? env.now : new Date(),
      settings?.scheduleStart ?? '20:00',
      settings?.scheduleEnd ?? '07:00',
    );
  }
  return Boolean(settings?.enabled);
}

/**
 * Extract host key from URL, preserving non-default ports (e.g. localhost:3000) for rule overrides.
 * @param {string} url
 * @returns {string}
 */
export function getHostOverrideKey(url) {
  if (typeof url !== 'string' || !url) return '';
  if (url.startsWith('file://')) return 'file://';
  try {
    const u = new URL(url);
    const host = normalizeDomain(u.hostname);
    if (!host) return '';
    return u.port ? `${host}:${u.port}` : host;
  } catch {
    return '';
  }
}

/**
 * Sanitize a per-site rules map ({ [hostOrHostPort]: { themeId?, contrast?, brightness?, mediaDim?, sepia? } }).
 * @param {unknown} raw
 * @returns {Record<string, object>}
 */
export function sanitizeSiteRules(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [rawKey, entry] of Object.entries(raw)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const key = rawKey === 'file://' ? 'file://' : rawKey.trim().toLowerCase().replace(/\.+$/, '').replace(/^(?:www\.)+/, '');
    if (!key || BLOCKED_RULE_KEYS.has(key)) continue;
    const clean = {};
    if (typeof entry.themeId === 'string') {
      const themeSlug = entry.themeId.trim();
      if (themeSlug.length > 0 && themeSlug.length <= 64 && SAFE_THEME_SLUG_RE.test(themeSlug)) {
        clean.themeId = themeSlug;
      }
    }
    for (const [prop, [min, max]] of Object.entries(RULE_BOUNDS)) {
      if (typeof entry[prop] === 'number' && Number.isFinite(entry[prop])) {
        clean[prop] = Math.min(max, Math.max(min, entry[prop]));
      }
    }
    if (Object.keys(clean).length > 0) out[key] = clean;
  }
  return out;
}

/**
 * Merge matching per-site theme/slider overrides for `url` on top of base `settings`.
 * Checks exact `host:port` first, then falls back to portless `host`.
 * @param {object} settings
 * @param {string} url
 * @returns {object}
 */
export function resolveSiteSettings(settings, url) {
  const rules = settings?.siteRules;
  if (!rules || typeof rules !== 'object') return settings;
  const fullKey = getHostOverrideKey(url);
  if (!fullKey) return settings;
  const isBracketed = fullKey.startsWith('[');
  const closeIdx = isBracketed ? fullKey.indexOf(']') : -1;
  const colonIdx = isBracketed ? (closeIdx !== -1 ? fullKey.indexOf(':', closeIdx + 1) : -1) : fullKey.indexOf(':');
  const hostOnly = fullKey !== 'file://' && colonIdx !== -1 ? fullKey.slice(0, colonIdx) : fullKey;
  const rule = (Object.hasOwn(rules, fullKey) && rules[fullKey])
    || (hostOnly !== fullKey && Object.hasOwn(rules, hostOnly) && rules[hostOnly])
    || null;
  return rule ? { ...settings, ...rule } : settings;
}
