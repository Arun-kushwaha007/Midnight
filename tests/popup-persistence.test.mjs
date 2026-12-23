import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSliderSaveQueue,
  persistAndNotify,
} from '../src/popup/popup-persistence.js';

describe('Popup Persistence Helpers', () => {
  it('merges rapid slider updates within the debounce window into one save', async () => {
    const savedBatches = [];
    const queue = createSliderSaveQueue({
      delayMs: 25,
      save: async (batch) => {
        savedBatches.push({ ...batch });
      },
    });

    queue.schedule({ contrast: 110 });
    queue.schedule({ brightness: 92 });
    queue.schedule({ contrast: 118, sepia: 12 });

    assert.equal(savedBatches.length, 0);
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.equal(savedBatches.length, 1);
    assert.deepEqual(savedBatches[0], {
      contrast: 118,
      brightness: 92,
      sepia: 12,
    });
  });

  it('flushes pending slider changes immediately on pagehide without duplicating saves', async () => {
    const savedBatches = [];
    const queue = createSliderSaveQueue({
      delayMs: 100,
      save: async (batch) => {
        savedBatches.push({ ...batch });
      },
    });

    queue.schedule({ mediaDim: 75 });
    queue.schedule({ sepia: 25 });

    await queue.flush();
    // Second flush (e.g. duplicate lifecycle event) must be a no-op.
    await queue.flush();

    // Waiting past the original debounce delay must not trigger a second save.
    await new Promise((resolve) => setTimeout(resolve, 120));

    assert.equal(savedBatches.length, 1);
    assert.deepEqual(savedBatches[0], { mediaDim: 75, sepia: 25 });
  });

  it('discardKeys removes only Fine-Tune keys while keeping unrelated pending slider changes', async () => {
    const savedBatches = [];
    const queue = createSliderSaveQueue({
      delayMs: 100,
      save: async (batch) => {
        savedBatches.push({ ...batch });
      },
    });

    queue.schedule({ companionSize: 80 });
    queue.schedule({ contrast: 125, sepia: 30 });
    queue.discardKeys(['contrast', 'brightness', 'mediaDim', 'sepia']);

    assert.equal(queue.hasPending(), true);
    await queue.flush();

    assert.equal(savedBatches.length, 1);
    assert.deepEqual(savedBatches[0], { companionSize: 80 });
  });

  it('persistAndNotify awaits saveSettings before notifying/injecting the active tab', async () => {
    const events = [];
    let persistedValue = false;

    await persistAndNotify({
      partial: { enabled: true },
      save: async (partial) => {
        events.push('save:start');
        await new Promise((resolve) => setTimeout(resolve, 20));
        persistedValue = partial.enabled;
        events.push('save:end');
        return { enabled: persistedValue };
      },
      notify: async (settings) => {
        events.push(`notify:${persistedValue}:${settings.enabled}`);
      },
    });

    assert.deepEqual(events, ['save:start', 'save:end', 'notify:true:true']);
  });

  it('flushing sliderSaveQueue before persistAndNotify preserves pending slider values', async () => {
    const events = [];
    const store = { contrast: 100, themeId: 'dracula' };
    const save = async (partial) => {
      events.push(`save:${JSON.stringify(partial)}`);
      Object.assign(store, partial);
      return { ...store };
    };
    const queue = createSliderSaveQueue({ delayMs: 200, save });

    queue.schedule({ contrast: 120 });
    await queue.flush();
    await persistAndNotify({
      partial: { themeId: 'nord' },
      save,
      notify: async (settings) => {
        events.push(`notify:${settings.contrast}:${settings.themeId}`);
      },
    });

    assert.deepEqual(events, [
      'save:{"contrast":120}',
      'save:{"themeId":"nord"}',
      'notify:120:nord',
    ]);
  });
});
