import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  FINE_TUNE_DEFAULTS,
  getSettings,
  saveSettings,
  resetFineTuneSettings,
  resetSettings,
} from '../src/utils/storage.js';

describe('Storage Utility', () => {
  beforeEach(() => {
    delete globalThis.chrome;
    delete globalThis.browser;
  });

  it('exposes expected keys in DEFAULT_SETTINGS', () => {
    assert.equal(DEFAULT_SETTINGS.enabled, false);
    assert.equal(DEFAULT_SETTINGS.themeId, 'dracula');
    assert.equal(DEFAULT_SETTINGS.contrast, 100);
    assert.equal(DEFAULT_SETTINGS.brightness, 100);
    assert.equal(DEFAULT_SETTINGS.mediaDim, 90);
    assert.equal(DEFAULT_SETTINGS.sepia, 0);
    assert.equal(DEFAULT_SETTINGS.companionEnabled, true);
    assert.equal(DEFAULT_SETTINGS.companionId, 'auto');
    assert.equal(DEFAULT_SETTINGS.companionSize, 68);
    assert.equal(DEFAULT_SETTINGS.companionPosition, 'bottom-right');
    assert.equal(DEFAULT_SETTINGS.companionVoice, true);
    assert.deepEqual(DEFAULT_SETTINGS.disabledSites, []);
  });

  it('exposes Fine-Tune defaults matching DEFAULT_SETTINGS', () => {
    assert.deepEqual(FINE_TUNE_DEFAULTS, {
      contrast: 100,
      brightness: 100,
      mediaDim: 90,
      sepia: 0,
    });
  });

  it('returns default settings when storage API is unavailable', async () => {
    const settings = await getSettings();
    assert.deepEqual(settings, DEFAULT_SETTINGS);
  });

  it('reads and writes to chrome.storage.sync when available', async () => {
    const memory = {};
    const setPayloads = [];
    globalThis.chrome = {
      storage: {
        sync: {
          get: async (defaults) => ({ ...defaults, ...memory }),
          set: async (items) => {
            setPayloads.push({ ...items });
            Object.assign(memory, items);
          },
        },
      },
    };

    const initial = await getSettings();
    assert.equal(initial.contrast, 100);

    await saveSettings({ contrast: 120, companionId: 'rezero', disabledSites: ['example.com'] });
    assert.deepEqual(setPayloads[0], {
      contrast: 120,
      companionId: 'rezero',
      disabledSites: ['example.com'],
    });

    const updated = await getSettings();
    assert.equal(updated.contrast, 120);
    assert.equal(updated.companionId, 'rezero');
    assert.deepEqual(updated.disabledSites, ['example.com']);

    const resetted = await resetSettings();
    assert.equal(resetted.contrast, 100);
    assert.equal(resetted.companionId, 'auto');
  });

  it('resetFineTuneSettings resets only sliders and preserves theme, enabled, companion, and disabledSites', async () => {
    const memory = {};
    globalThis.chrome = {
      storage: {
        sync: {
          get: async (defaults) => ({ ...defaults, ...memory }),
          set: async (items) => Object.assign(memory, items),
        },
      },
    };

    await saveSettings({
      enabled: true,
      themeId: 'nord',
      contrast: 125,
      brightness: 82,
      mediaDim: 65,
      sepia: 35,
      companionEnabled: false,
      companionId: 'miku',
      companionSize: 84,
      companionPosition: 'bottom-left',
      companionVoice: false,
      disabledSites: ['github.com', 'docs.example.com'],
    });

    const afterReset = await resetFineTuneSettings();
    assert.equal(afterReset.contrast, 100);
    assert.equal(afterReset.brightness, 100);
    assert.equal(afterReset.mediaDim, 90);
    assert.equal(afterReset.sepia, 0);

    // Preserved preferences
    assert.equal(afterReset.enabled, true);
    assert.equal(afterReset.themeId, 'nord');
    assert.equal(afterReset.companionEnabled, false);
    assert.equal(afterReset.companionId, 'miku');
    assert.equal(afterReset.companionSize, 84);
    assert.equal(afterReset.companionPosition, 'bottom-left');
    assert.equal(afterReset.companionVoice, false);
    assert.deepEqual(afterReset.disabledSites, ['github.com', 'docs.example.com']);

    const persisted = await getSettings();
    assert.deepEqual(persisted, afterReset);
  });

  it('serializes concurrent saveSettings calls without losing updates', async () => {
    const memory = {};
    let setCalls = 0;
    globalThis.chrome = {
      storage: {
        sync: {
          get: async (defaults) => ({ ...defaults, ...memory }),
          set: async (items) => {
            setCalls += 1;
            const delay = setCalls === 1 ? 25 : 5;
            await new Promise((resolve) => setTimeout(resolve, delay));
            Object.assign(memory, items);
          },
        },
      },
    };

    await Promise.all([
      saveSettings({ contrast: 115 }),
      saveSettings({ brightness: 88 }),
      saveSettings({ contrast: 130 }),
      saveSettings({ sepia: 20 }),
    ]);

    const finalSettings = await getSettings();
    assert.equal(finalSettings.contrast, 130);
    assert.equal(finalSettings.brightness, 88);
    assert.equal(finalSettings.sepia, 20);
  });

  it('falls back to chrome.storage.local when sync fails', async () => {
    const localMemory = {};
    globalThis.chrome = {
      storage: {
        sync: {
          get: async () => {
            throw new Error('Sync error');
          },
          set: async () => {
            throw new Error('Sync error');
          },
        },
        local: {
          get: async (defaults) => ({ ...defaults, ...localMemory }),
          set: async (items) => Object.assign(localMemory, items),
        },
      },
    };

    await saveSettings({ brightness: 85, sepia: 30 });
    const settings = await getSettings();
    assert.equal(settings.brightness, 85);
    assert.equal(settings.sepia, 30);
  });

  it('reads from chrome.storage.local after sync.set fails once instead of stale sync data', async () => {
    const syncMemory = {
      enabled: true,
      themeId: 'gruvbox',
      contrast: 100,
      disabledSites: ['news.ycombinator.com'],
    };
    const localMemory = {};
    let syncSetShouldFail = true;

    globalThis.chrome = {
      storage: {
        sync: {
          get: async (defaults) => ({ ...defaults, ...syncMemory }),
          set: async (items) => {
            if (syncSetShouldFail) {
              throw new Error('QUOTA_BYTES_PER_ITEM quota exceeded');
            }
            Object.assign(syncMemory, items);
          },
        },
        local: {
          get: async (defaults) => ({ ...defaults, ...localMemory }),
          set: async (items) => Object.assign(localMemory, items),
        },
      },
    };

    const saved = await saveSettings({ contrast: 122 });
    assert.equal(saved.contrast, 122);
    assert.equal(saved.themeId, 'gruvbox');
    assert.deepEqual(saved.disabledSites, ['news.ycombinator.com']);

    // Even though sync.get still succeeds with stale contrast=100,
    // getSettings() must read from local storage now.
    const readBack = await getSettings();
    assert.equal(readBack.contrast, 122);
    assert.equal(readBack.themeId, 'gruvbox');
    assert.equal(readBack.enabled, true);
    assert.deepEqual(readBack.disabledSites, ['news.ycombinator.com']);
    assert.equal('__midnightUseLocal' in readBack, false);

    // Subsequent writes stay on local even if sync.set stops throwing,
    // preventing split-brain state between sync and local.
    syncSetShouldFail = false;
    await saveSettings({ sepia: 15 });
    const afterSecondWrite = await getSettings();
    assert.equal(afterSecondWrite.contrast, 122);
    assert.equal(afterSecondWrite.sepia, 15);
    assert.equal(syncMemory.contrast, 100);
  });

  it('persists sync -> local fallback across fresh storage wrapper contexts via local marker', async () => {
    const syncMemory = { themeId: 'dracula', contrast: 100 };
    const localMemory = {};

    const createStorage = () => ({
      sync: {
        get: async (defaults) => ({ ...defaults, ...syncMemory }),
        set: async () => {
          throw new Error('MAX_WRITE_OPERATIONS_PER_MINUTE');
        },
      },
      local: {
        get: async (defaults) => ({ ...defaults, ...localMemory }),
        set: async (items) => Object.assign(localMemory, items),
      },
    });

    // Context 1 (e.g. popup) hits sync.set failure and falls back to local.
    globalThis.chrome = { storage: createStorage() };
    await saveSettings({ contrast: 118, themeId: 'nord' });

    // Context 2 (e.g. reopened popup or content script with a new chrome.storage object)
    // still reads the newer local state instead of stale sync data.
    globalThis.chrome = { storage: createStorage() };
    const settings = await getSettings();
    assert.equal(settings.contrast, 118);
    assert.equal(settings.themeId, 'nord');
    assert.equal('__midnightUseLocal' in settings, false);
  });

  it('does not poison fallbackStorages when both sync.set and local.set fail', async () => {
    let syncGetCalls = 0;
    const syncMemory = { enabled: true, themeId: 'nord', contrast: 112 };

    globalThis.chrome = {
      storage: {
        sync: {
          get: async (defaults) => {
            syncGetCalls += 1;
            return { ...defaults, ...syncMemory };
          },
          set: async () => {
            throw new Error('Sync quota exceeded');
          },
        },
        local: {
          get: async (defaults) => ({ ...defaults }),
          set: async () => {
            throw new Error('Local storage quota exceeded');
          },
        },
      },
    };

    await assert.rejects(() => saveSettings({ contrast: 120 }), /Local storage quota exceeded/);

    const callsBeforeRead = syncGetCalls;
    const settings = await getSettings();
    assert.equal(syncGetCalls, callsBeforeRead + 1);
    assert.equal(settings.themeId, 'nord');
    assert.equal(settings.contrast, 112);
  });

  it('sanitizes invalid primitive types, clamps numeric bounds, and filters non-string site entries', async () => {
    globalThis.chrome = {
      storage: {
        sync: {
          get: async () => ({
            enabled: 'yes',
            companionEnabled: 1,
            companionVoice: 'true',
            contrast: 'bad',
            brightness: 10,
            mediaDim: 150,
            sepia: Number.NaN,
            companionSize: Number.POSITIVE_INFINITY,
            themeId: 42,
            companionId: '',
            companionPosition: null,
            disabledSites: ['ok.com', 123, null, '  '],
            forcedSites: ['force.example', false, undefined, ''],
          }),
          set: async (items) => items,
        },
      },
    };

    const settings = await getSettings();
    assert.equal(settings.enabled, false);
    assert.equal(settings.companionEnabled, true);
    assert.equal(settings.companionVoice, true);
    assert.equal(settings.contrast, 100);
    assert.equal(settings.brightness, 50);
    assert.equal(settings.mediaDim, 100);
    assert.equal(settings.sepia, 0);
    assert.equal(settings.companionSize, 68);
    assert.equal(settings.themeId, 'dracula');
    assert.equal(settings.companionId, 'auto');
    assert.equal(settings.companionPosition, 'bottom-right');
    assert.deepEqual(settings.disabledSites, ['ok.com']);
    assert.deepEqual(settings.forcedSites, ['force.example']);

    // Also verify upper bound clamping for contrast
    globalThis.chrome.storage.sync.get = async () => ({
      contrast: 999,
      brightness: 999,
      mediaDim: 10,
      sepia: 999,
      companionSize: 200,
    });
    const clamped = await getSettings();
    assert.equal(clamped.contrast, 150);
    assert.equal(clamped.brightness, 150);
    assert.equal(clamped.mediaDim, 50);
    assert.equal(clamped.sepia, 100);
    assert.equal(clamped.companionSize, 96);
  });
});
