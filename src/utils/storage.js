import {
  getApi,
  LOCAL_FALLBACK_KEY,
  fallbackStorages,
  DEFAULT_SETTINGS,
  createDefaultSettings,
  sanitizeStored,
  shouldUseLocal,
  readFromArea,
  getSettings,
} from './storage-read.js';

export { DEFAULT_SETTINGS, sanitizeStored, getSettings };

let writeQueue = Promise.resolve();

export const FINE_TUNE_DEFAULTS = Object.freeze({
  contrast: DEFAULT_SETTINGS.contrast,
  brightness: DEFAULT_SETTINGS.brightness,
  mediaDim: DEFAULT_SETTINGS.mediaDim,
  sepia: DEFAULT_SETTINGS.sepia,
});

function enqueueWrite(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => {});
  return run;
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
