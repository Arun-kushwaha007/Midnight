import { normalizeAutoMode, parseScheduleMinutes, sanitizeSiteRules } from './settings-rules.js';

const getApi = () => globalThis.browser ?? globalThis.chrome;

const LOCAL_FALLBACK_KEY = '__midnightUseLocal';
const fallbackStorages = new WeakSet();
let writeQueue = Promise.resolve();

export const DEFAULT_SETTINGS = Object.freeze({
  enabled: false,
  themeId: 'dracula',
  contrast: 100,
  brightness: 100,
  mediaDim: 90,
  sepia: 0,
  companionEnabled: true,
  companionId: 'auto',
  companionSize: 68,
  companionPosition: 'bottom-right',
  companionVoice: true,
  companionVolume: 85,
  companionCoords: null,
  studyTimerEnabled: false,
  studyMinutes: 25,
  breakMinutes: 5,
  disabledSites: [],
  forcedSites: [],
  autoMode: 'manual',
  scheduleStart: '20:00',
  scheduleEnd: '07:00',
  siteRules: {},
});

export const FINE_TUNE_DEFAULTS = Object.freeze({
  contrast: DEFAULT_SETTINGS.contrast,
  brightness: DEFAULT_SETTINGS.brightness,
  mediaDim: DEFAULT_SETTINGS.mediaDim,
  sepia: DEFAULT_SETTINGS.sepia,
});

function createDefaultSettings() {
  return {
    ...DEFAULT_SETTINGS,
    disabledSites: [...DEFAULT_SETTINGS.disabledSites],
    forcedSites: [...DEFAULT_SETTINGS.forcedSites],
    siteRules: {},
  };
}

const NUMERIC_BOUNDS = {
  contrast: [50, 150],
  brightness: [50, 150],
  mediaDim: [50, 100],
  sepia: [0, 100],
  companionSize: [48, 96],
  companionVolume: [0, 100],
  studyMinutes: [5, 90],
  breakMinutes: [1, 30],
};

const BOOLEAN_KEYS = ['enabled', 'companionEnabled', 'companionVoice', 'studyTimerEnabled'];
const STRING_KEYS = ['themeId', 'companionId', 'companionPosition'];
const ALLOWED_POSITIONS = new Set(['bottom-right', 'bottom-left']);
const SAFE_ID_RE = /^[a-z0-9-]+$/i;

function sanitizeSiteList(value) {
  return Array.isArray(value)
    ? value.filter((entry) => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

export function sanitizeStored(stored) {
  const defaults = createDefaultSettings();
  if (!stored || typeof stored !== 'object') {
    return defaults;
  }
  const merged = { ...defaults };
  for (const key of Object.keys(defaults)) {
    if (key !== LOCAL_FALLBACK_KEY && Object.hasOwn(stored, key)) {
      merged[key] = stored[key];
    }
  }

  for (const key of BOOLEAN_KEYS) {
    if (typeof merged[key] !== 'boolean') {
      merged[key] = defaults[key];
    }
  }

  for (const [key, [min, max]] of Object.entries(NUMERIC_BOUNDS)) {
    const value = merged[key];
    merged[key] = typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : defaults[key];
  }

  for (const key of STRING_KEYS) {
    if (typeof merged[key] !== 'string' || merged[key].length === 0) {
      merged[key] = defaults[key];
    }
  }
  if (merged.themeId.length > 64 || !SAFE_ID_RE.test(merged.themeId)) {
    merged.themeId = defaults.themeId;
  }
  if (merged.companionId.length > 64 || !SAFE_ID_RE.test(merged.companionId)) {
    merged.companionId = defaults.companionId;
  }
  if (!ALLOWED_POSITIONS.has(merged.companionPosition)) {
    merged.companionPosition = defaults.companionPosition;
  }

  merged.disabledSites = sanitizeSiteList(merged.disabledSites);
  merged.forcedSites = sanitizeSiteList(merged.forcedSites);
  merged.autoMode = normalizeAutoMode(merged.autoMode);
  merged.scheduleStart = parseScheduleMinutes(merged.scheduleStart) !== null ? merged.scheduleStart.trim() : defaults.scheduleStart;
  merged.scheduleEnd = parseScheduleMinutes(merged.scheduleEnd) !== null ? merged.scheduleEnd.trim() : defaults.scheduleEnd;
  merged.siteRules = sanitizeSiteRules(merged.siteRules);
  const coords = merged.companionCoords;
  if (
    coords &&
    typeof coords === 'object' &&
    typeof coords.xRatio === 'number' &&
    Number.isFinite(coords.xRatio) &&
    typeof coords.yRatio === 'number' &&
    Number.isFinite(coords.yRatio)
  ) {
    merged.companionCoords = {
      xRatio: Math.min(1, Math.max(0, coords.xRatio)),
      yRatio: Math.min(1, Math.max(0, coords.yRatio)),
    };
  } else {
    merged.companionCoords = null;
  }
  return merged;
}

function enqueueWrite(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => {});
  return run;
}

async function shouldUseLocal(storage) {
  if (!storage.sync) return true;
  if (!storage.local) return false;
  if (fallbackStorages.has(storage)) return true;

  try {
    const flag = await storage.local.get({ [LOCAL_FALLBACK_KEY]: false });
    if (flag?.[LOCAL_FALLBACK_KEY]) {
      fallbackStorages.add(storage);
      return true;
    }
  } catch {
    // If probing local storage fails, continue trying sync storage.
  }

  return false;
}

async function readFromArea(area) {
  if (!area) {
    return createDefaultSettings();
  }
  const stored = await area.get(createDefaultSettings());
  return sanitizeStored(stored);
}

/**
 * Read extension settings merged with defaults.
 * Uses `storage.local` if `storage.sync` is unavailable or previously fell back to local.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function getSettings() {
  const storage = getApi()?.storage;
  if (!storage) {
    return createDefaultSettings();
  }

  if (await shouldUseLocal(storage)) {
    return readFromArea(storage.local ?? null);
  }

  try {
    return await readFromArea(storage.sync);
  } catch {
    if (storage.local) {
      return readFromArea(storage.local);
    }
    return createDefaultSettings();
  }
}

async function writePartial(updates) {
  const storage = getApi()?.storage;
  if (!storage) {
    return sanitizeStored(updates);
  }

  if (await shouldUseLocal(storage)) {
    if (!storage.local) {
      return sanitizeStored(updates);
    }
    await storage.local.set(updates);
    return readFromArea(storage.local);
  }

  try {
    await storage.sync.set(updates);
    return await readFromArea(storage.sync);
  } catch {
    if (!storage.local) {
      return sanitizeStored(updates);
    }

    let base = createDefaultSettings();
    try {
      base = await readFromArea(storage.sync);
    } catch {
      try {
        base = await readFromArea(storage.local);
      } catch {
        base = createDefaultSettings();
      }
    }

    const next = sanitizeStored({ ...base, ...updates });
    await storage.local.set({ ...next, [LOCAL_FALLBACK_KEY]: true });
    fallbackStorages.add(storage);
    return next;
  }
}

/**
 * Persist partial extension settings directly to the active storage area.
 * Serializes concurrent writes and tracks sync -> local fallback to avoid split-brain reads.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export function saveSettings(partial) {
  const updates = partial && typeof partial === 'object' ? { ...partial } : {};
  delete updates[LOCAL_FALLBACK_KEY];

  return enqueueWrite(() => writePartial(updates));
}

/**
 * Read the latest settings, let the updater compute a partial update from them, and
 * write it in the same queued step so quick repeated changes cannot overwrite each other.
 * Return nothing from the updater to skip the write.
 * @param {(settings: typeof DEFAULT_SETTINGS) => (Partial<typeof DEFAULT_SETTINGS> | null | undefined)} updater
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export function updateSettings(updater) {
  return enqueueWrite(async () => {
    const settings = await getSettings();
    const partial = updater(settings);
    if (!partial || typeof partial !== 'object') {
      return settings;
    }
    const updates = { ...partial };
    delete updates[LOCAL_FALLBACK_KEY];
    return writePartial(updates);
  });
}

/**
 * Reset only Fine-Tune slider settings back to defaults while preserving
 * theme, enabled state, companion settings, and disabled sites.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export function resetFineTuneSettings() {
  return saveSettings({ ...FINE_TUNE_DEFAULTS });
}

/**
 * Reset all extension settings back to `DEFAULT_SETTINGS`.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export function resetSettings() {
  return saveSettings(createDefaultSettings());
}
