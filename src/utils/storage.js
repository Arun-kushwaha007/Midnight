const getApi = () => globalThis.browser ?? globalThis.chrome;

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
  disabledSites: [],
  forcedSites: [],
});

/**
 * Run a storage operation against `storage.sync`, falling back to `storage.local`
 * if `sync` is unavailable, throws, or rejects.
 * @template T
 * @param {(area: chrome.storage.StorageArea | null) => Promise<T> | T} operation
 * @returns {Promise<T>}
 */
async function withStorageFallback(operation) {
  const storage = getApi()?.storage;
  if (!storage) {
    return operation(null);
  }

  if (storage.sync) {
    try {
      return await operation(storage.sync);
    } catch {
      // Fall back to local storage when sync fails or quota is exceeded.
    }
  }

  if (storage.local) {
    return operation(storage.local);
  }

  return operation(null);
}

/**
 * Read extension settings merged with defaults.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function getSettings() {
  return withStorageFallback(async (area) => {
    if (!area) {
      return { ...DEFAULT_SETTINGS };
    }
    const stored = await area.get({ ...DEFAULT_SETTINGS });
    return { ...DEFAULT_SETTINGS, ...stored };
  });
}

/**
 * Merge and persist partial extension settings.
 * @param {Partial<typeof DEFAULT_SETTINGS>} partial
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function saveSettings(partial) {
  const current = await getSettings();
  const next = { ...current, ...partial };

  await withStorageFallback(async (area) => {
    if (area) {
      await area.set(next);
    }
  });

  return next;
}

/**
 * Reset all extension settings back to `DEFAULT_SETTINGS`.
 * @returns {Promise<typeof DEFAULT_SETTINGS>}
 */
export async function resetSettings() {
  const defaults = { ...DEFAULT_SETTINGS };

  await withStorageFallback(async (area) => {
    if (area) {
      await area.set(defaults);
    }
  });

  return defaults;
}
