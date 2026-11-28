import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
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

  it('returns default settings when storage API is unavailable', async () => {
    const settings = await getSettings();
    assert.deepEqual(settings, DEFAULT_SETTINGS);
  });

  it('reads and writes to chrome.storage.sync when available', async () => {
    const memory = {};
    globalThis.chrome = {
      storage: {
        sync: {
          get: async (defaults) => ({ ...defaults, ...memory }),
          set: async (items) => Object.assign(memory, items),
        },
      },
    };

    const initial = await getSettings();
    assert.equal(initial.contrast, 100);

    await saveSettings({ contrast: 120, companionId: 'rezero', disabledSites: ['example.com'] });
    const updated = await getSettings();
    assert.equal(updated.contrast, 120);
    assert.equal(updated.companionId, 'rezero');
    assert.deepEqual(updated.disabledSites, ['example.com']);

    const resetted = await resetSettings();
    assert.equal(resetted.contrast, 100);
    assert.equal(resetted.companionId, 'auto');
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
});
