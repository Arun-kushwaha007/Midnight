import { DEFAULT_SETTINGS, getSettings, saveSettings } from './utils/storage.js';
import { getTheme } from './themes.js';

const api = globalThis.browser ?? globalThis.chrome;

/**
 * Update the extension action badge text and background color.
 * @param {typeof DEFAULT_SETTINGS} settings
 */
export async function updateBadge(settings) {
  const action = api?.action;
  if (!action) return;

  const isEnabled = Boolean(settings?.enabled);
  const text = isEnabled ? 'ON' : 'OFF';
  const color = isEnabled
    ? getTheme(settings?.themeId ?? DEFAULT_SETTINGS.themeId).accent
    : '#555555';

  try {
    await Promise.all([
      action.setBadgeText({ text }),
      action.setBadgeBackgroundColor({ color }),
    ]);
  } catch {
    // Ignore badge errors if action API is unavailable in the current context.
  }
}

/**
 * Broadcast updated settings to all open tabs, ignoring restricted tabs.
 * @param {typeof DEFAULT_SETTINGS} settings
 */
async function broadcastSettings(settings) {
  if (!api?.tabs?.query) return;

  try {
    const tabs = await api.tabs.query({});
    await Promise.allSettled(
      tabs
        .filter((tab) => tab.id != null)
        .map((tab) =>
          Promise.resolve(
            api.tabs.sendMessage(tab.id, {
              type: 'SETTINGS_UPDATED',
              settings,
            })
          ).catch(() => {})
        )
    );
  } catch {
    // Ignore tab query errors.
  }
}

if (api?.runtime?.onInstalled) {
  api.runtime.onInstalled.addListener(async () => {
    const settings = await getSettings();
    await saveSettings(settings);
    await updateBadge(settings);
  });
}

if (api?.runtime?.onStartup) {
  api.runtime.onStartup.addListener(async () => {
    const settings = await getSettings();
    await updateBadge(settings);
  });
}

if (api?.storage?.onChanged) {
  api.storage.onChanged.addListener(async () => {
    const settings = await getSettings();
    await updateBadge(settings);
    await broadcastSettings(settings);
  });
}
