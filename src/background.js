import { DEFAULT_SETTINGS, getSettings, saveSettings, updateSettings } from './utils/storage.js';
import { THEMES, THEME_CATEGORIES, getTheme } from './themes.js';
import { getSiteKey, isHostInList, removeHostFromList } from './popup/popup-helpers.js';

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

// Theme ids in the order the popup lists them: categories left to right, themes top to bottom.
const THEME_ORDER = THEME_CATEGORIES.flatMap((category) =>
  Object.values(THEMES).filter((theme) => theme.category === category.id).map((theme) => theme.id)
);

async function getCommandTab(tab) {
  if (typeof tab?.url === 'string') return tab;
  try {
    const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
    return tabs?.[0] ?? null;
  } catch {
    return null;
  }
}

async function notifyTab(tab, settings) {
  if (!tab?.id || !api?.tabs?.sendMessage) return;
  await api.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings }).catch(() => {});
}

// Same change as the popup's "Site: ON/OFF" button: add or remove this site from disabledSites.
async function toggleSiteForTab(tab) {
  const target = await getCommandTab(tab);
  const siteKey = getSiteKey(target?.url ?? '');
  if (!siteKey) return;

  const settings = await updateSettings((latest) => {
    const disabledSites = Array.isArray(latest.disabledSites) ? latest.disabledSites : [];
    return {
      disabledSites: isHostInList(disabledSites, siteKey)
        ? removeHostFromList(disabledSites, siteKey)
        : [...removeHostFromList(disabledSites, siteKey), siteKey],
    };
  });

  await notifyTab(target, settings);
  await updateBadge(settings, target?.url ?? '');
}

async function cycleTheme(tab) {
  const settings = await updateSettings((latest) => {
    // An unknown or missing theme shows as the default theme, so step forward from that one.
    const index = THEME_ORDER.indexOf(getTheme(latest.themeId).id);
    return { themeId: THEME_ORDER[(index + 1) % THEME_ORDER.length] };
  });

  await notifyTab(await getCommandTab(tab), settings);
  await updateBadge(settings);
}

/**
 * Handle keyboard shortcuts declared in the manifest.
 * @param {string} command
 * @param {object} [tab]
 * @returns {Promise<void>}
 */
export async function handleCommand(command, tab) {
  try {
    if (command === 'toggle-site') {
      await toggleSiteForTab(tab);
    } else if (command === 'cycle-theme') {
      await cycleTheme(tab);
    }
  } catch {
    // Ignore shortcut errors, for example when a tab closes mid-command.
  }
}

if (api?.commands?.onCommand) {
  api.commands.onCommand.addListener((command, tab) => {
    void handleCommand(command, tab);
  });
}
