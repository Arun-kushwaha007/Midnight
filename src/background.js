import { DEFAULT_SETTINGS, getSettings, saveSettings } from './utils/storage.js';
import { getTheme } from './themes.js';

const api = globalThis.browser ?? globalThis.chrome;

function getSiteKeyFromUrl(url) {
  if (typeof url !== 'string' || !url) return '';
  if (url.startsWith('file://')) return 'file://';
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return '';
  }
}

function isTabSiteDisabled(settings, tabUrl) {
  const siteKey = getSiteKeyFromUrl(tabUrl);
  if (!siteKey || !Array.isArray(settings?.disabledSites)) return false;
  return settings.disabledSites.some(
    (entry) => (entry === 'file://' ? 'file://' : String(entry).toLowerCase().replace(/^www\./, '')) === siteKey
  );
}

/**
 * Update the extension action badge text and background color.
 * Reflects per-site exclusions when an active tab URL is available or provided.
 * @param {typeof DEFAULT_SETTINGS} settings
 * @param {string} [tabUrl]
 */
export async function updateBadge(settings, tabUrl) {
  const action = api?.action;
  if (!action) return;

  let resolvedUrl = tabUrl;
  if (resolvedUrl === undefined && api?.tabs?.query) {
    try {
      const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
      resolvedUrl = tabs?.[0]?.url ?? '';
    } catch {
      resolvedUrl = '';
    }
  }

  const isEnabled = Boolean(settings?.enabled) && !isTabSiteDisabled(settings, resolvedUrl);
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

async function refreshActiveBadge(tabUrl) {
  const settings = await getSettings();
  await updateBadge(settings, tabUrl);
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
    await refreshActiveBadge();
  });
}

if (api?.storage?.onChanged) {
  api.storage.onChanged.addListener(async () => {
    await refreshActiveBadge();
  });
}

if (api?.tabs?.onActivated) {
  api.tabs.onActivated.addListener(async ({ tabId }) => {
    try {
      const tab = await api.tabs.get(tabId);
      await refreshActiveBadge(tab?.url ?? '');
    } catch {
      await refreshActiveBadge();
    }
  });
}

if (api?.tabs?.onUpdated) {
  api.tabs.onUpdated.addListener(async (_tabId, changeInfo, tab) => {
    if (tab?.active && (changeInfo?.url || changeInfo?.status === 'complete')) {
      await refreshActiveBadge(tab.url ?? '');
    }
  });
}
