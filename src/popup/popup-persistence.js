/**
 * Coalesce rapid slider updates into a single debounced write and allow
 * flushing on popup teardown (`pagehide`) without losing or duplicating writes.
 *
 * @param {{
 *   save: (partial: Record<string, unknown>) => Promise<unknown>,
 *   delayMs?: number,
 * }} options
 */
export function createSliderSaveQueue({ save, delayMs = 100 }) {
  let timer = null;
  let pending = {};

  const clearTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const flush = () => {
    clearTimer();
    const keys = Object.keys(pending);
    if (keys.length === 0) {
      return Promise.resolve(null);
    }
    const batch = pending;
    pending = {};
    return Promise.resolve(save(batch));
  };

  const schedule = (partial) => {
    if (!partial || typeof partial !== 'object') return;
    Object.assign(pending, partial);
    clearTimer();
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, delayMs);
  };

  const discardKeys = (keys) => {
    for (const key of keys) {
      delete pending[key];
    }
    if (Object.keys(pending).length === 0) {
      clearTimer();
    }
  };

  const hasPending = () => Object.keys(pending).length > 0;

  return { schedule, flush, discardKeys, hasPending };
}

/**
 * Persist partial settings before notifying the active tab so fallback
 * `scripting.executeScript` injections always read the latest settings.
 *
 * @param {{
 *   partial: Record<string, unknown>,
 *   save: (partial: Record<string, unknown>) => Promise<unknown>,
 *   notify: (settings: unknown) => Promise<unknown>,
 *   fallbackSettings?: unknown,
 * }} options
 */
export async function persistAndNotify({ partial, save, notify, fallbackSettings }) {
  const saved = await save(partial);
  await notify(saved ?? fallbackSettings);
  return saved;
}
