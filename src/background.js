import { DEFAULT_SETTINGS, getSettings, saveSettings, updateSettings } from './utils/storage.js';
import { resolveEffectiveEnabled } from './utils/settings-rules.js';
import { THEMES, THEME_CATEGORIES, getTheme } from './themes.js';
import { getSiteKey, isHostInList, isRestrictedUrl, removeHostFromList } from './popup/popup-helpers.js';

const api = globalThis.browser ?? globalThis.chrome;

/**
 * Update the extension action badge text and background color.
 * Reflects per-site exclusions and restricted URLs when available or provided.
 * @param {typeof DEFAULT_SETTINGS} settings
 * @param {string} [tabUrl]
 * @param {number} [tabId]
 */
export async function updateBadge(settings, tabUrl, tabId) {
  const action = api?.action;
  if (!action) return;

  let resolvedUrl = tabUrl;
  let resolvedTabId = tabId;
  if (resolvedUrl === undefined && api?.tabs?.query) {
    try {
      const tabs = await api.tabs.query({ active: true, lastFocusedWindow: true });
      resolvedUrl = tabs?.[0]?.url ?? '';
      resolvedTabId = resolvedTabId ?? tabs?.[0]?.id;
    } catch {
      resolvedUrl = '';
    }
  }

  const isEnabled =
    resolveEffectiveEnabled(settings) &&
    !isRestrictedUrl(resolvedUrl) &&
    !isHostInList(settings?.disabledSites, getSiteKey(resolvedUrl));
  const text = isEnabled ? 'ON' : 'OFF';
  const color = isEnabled
    ? getTheme(settings?.themeId ?? DEFAULT_SETTINGS.themeId).accent
    : '#555555';
  const target = resolvedTabId != null ? { tabId: resolvedTabId } : {};

  try {
    const updates = [
      action.setBadgeText({ text, ...target }),
      action.setBadgeBackgroundColor({ color, ...target }),
    ];
    if (typeof action.setBadgeTextColor === 'function') {
      updates.push(
        action.setBadgeTextColor({ color: isEnabled ? '#000000' : '#ffffff', ...target }),
      );
    }
    await Promise.all(updates);
  } catch {
    // Ignore badge errors if action API is unavailable in the current context.
  }
}

async function refreshActiveBadge(tabUrl, tabId) {
  const settings = await getSettings();
  await updateBadge(settings, tabUrl, tabId);
}

if (api?.runtime?.onInstalled) {
  api.runtime.onInstalled.addListener(async (details) => {
    const settings = await getSettings();
    if (details?.reason === 'install') {
      await saveSettings(settings);
    }
    await updateBadge(settings);
    await Promise.all([
      syncScheduleAlarm(settings, { preserveExisting: true }),
      syncStudyAlarm(settings, { preserveExisting: true }),
    ]);
  });
}

if (api?.runtime?.onStartup) {
  api.runtime.onStartup.addListener(async () => {
    const settings = await getSettings();
    await updateBadge(settings);
    await Promise.all([
      syncScheduleAlarm(settings, { preserveExisting: true }),
      syncStudyAlarm(settings, { preserveExisting: true }),
    ]);
  });
}

if (api?.storage?.onChanged) {
  api.storage.onChanged.addListener(async (changes, areaName) => {
    if (areaName && areaName !== 'sync' && areaName !== 'local') return;
    if (changes && typeof changes === 'object') {
      const keys = Object.keys(changes);
      if (keys.length === 1 && keys[0] === '__midnightUseLocal') return;
    }
    await refreshActiveBadge();
    const scheduleChanged = !changes || Object.hasOwn(changes, 'autoMode');
    const studyChanged = !changes
      || Object.hasOwn(changes, 'studyTimerEnabled')
      || Object.hasOwn(changes, 'studyMinutes')
      || Object.hasOwn(changes, 'breakMinutes')
      || Object.hasOwn(changes, 'companionEnabled');
    if (scheduleChanged || studyChanged) {
      const settings = await getSettings();
      await Promise.all([
        scheduleChanged ? syncScheduleAlarm(settings) : null,
        studyChanged ? syncStudyAlarm(settings) : null,
      ]);
    }
  });
}

if (api?.tabs?.onActivated) {
  api.tabs.onActivated.addListener(async ({ tabId }) => {
    try {
      const tab = await api.tabs.get(tabId);
      await refreshActiveBadge(tab?.url ?? '', tabId);
    } catch {
      await refreshActiveBadge();
    }
  });
}

if (api?.tabs?.onUpdated) {
  api.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (tab?.active && (changeInfo?.url || changeInfo?.status === 'complete')) {
      await refreshActiveBadge(tab.url ?? '', tabId);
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
  await updateBadge(settings, target?.url ?? '', target?.id);
}

async function cycleTheme(tab) {
  const settings = await updateSettings((latest) => {
    // An unknown or missing theme shows as the default theme, so step forward from that one.
    const index = THEME_ORDER.indexOf(getTheme(latest.themeId).id);
    return { themeId: THEME_ORDER[(index + 1) % THEME_ORDER.length] };
  });

  const target = await getCommandTab(tab);
  await notifyTab(target, settings);
  await updateBadge(settings, target?.url, target?.id);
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

const SCHEDULE_ALARM = 'midnight-schedule-tick';
const STUDY_FOCUS_ALARM = 'midnight-study-focus';
const STUDY_BREAK_ALARM = 'midnight-study-break';

function isStudyTimerActive(settings) {
  return Boolean(settings?.studyTimerEnabled) && settings?.companionEnabled !== false;
}

async function clearStudyAlarms() {
  await Promise.all([
    api.alarms.clear(STUDY_FOCUS_ALARM),
    api.alarms.clear(STUDY_BREAK_ALARM),
  ]);
}

async function syncScheduleAlarm(settings, { preserveExisting = false } = {}) {
  if (!api?.alarms) return;
  try {
    if (settings?.autoMode === 'schedule') {
      if (preserveExisting && typeof api.alarms.get === 'function') {
        const existing = await api.alarms.get(SCHEDULE_ALARM);
        if (existing?.periodInMinutes === 1) return;
      }
      api.alarms.create(SCHEDULE_ALARM, { periodInMinutes: 1 });
    } else {
      await api.alarms.clear(SCHEDULE_ALARM);
    }
  } catch {
    // Ignore alarms errors in restricted contexts.
  }
}

async function syncStudyAlarm(settings, { preserveExisting = false } = {}) {
  if (!api?.alarms) return;
  try {
    if (!isStudyTimerActive(settings)) {
      await clearStudyAlarms();
      return;
    }
    if (preserveExisting && typeof api.alarms.get === 'function') {
      const [focusAlarm, breakAlarm] = await Promise.all([
        api.alarms.get(STUDY_FOCUS_ALARM),
        api.alarms.get(STUDY_BREAK_ALARM),
      ]);
      if (focusAlarm || breakAlarm) return;
    }
    const minutes = Math.min(90, Math.max(5, Number(settings.studyMinutes) || 25));
    await clearStudyAlarms();
    api.alarms.create(STUDY_FOCUS_ALARM, { delayInMinutes: minutes });
  } catch {
    // Ignore alarms errors in restricted contexts.
  }
}

if (api?.alarms?.onAlarm) {
  api.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm?.name === SCHEDULE_ALARM) {
      const settings = await getSettings();
      const target = await getCommandTab();
      await updateBadge(settings, target?.url, target?.id);
      await notifyTab(target, settings);
      return;
    }
    if (alarm?.name === STUDY_FOCUS_ALARM || alarm?.name === STUDY_BREAK_ALARM) {
      const settings = await getSettings();
      if (!isStudyTimerActive(settings)) {
        await clearStudyAlarms();
        return;
      }
      const nextPhase = alarm.name === STUDY_FOCUS_ALARM ? 'break' : 'focus';
      const target = await getCommandTab();
      if (target?.id && !isRestrictedUrl(target.url ?? '') && api?.tabs?.sendMessage) {
        await api.tabs.sendMessage(target.id, { type: 'STUDY_TIMER_TICK', phase: nextPhase }).catch(() => {});
      }
      const nextAlarm = nextPhase === 'break' ? STUDY_BREAK_ALARM : STUDY_FOCUS_ALARM;
      const nextMinutes = nextPhase === 'break'
        ? Math.min(30, Math.max(1, Number(settings.breakMinutes) || 5))
        : Math.min(90, Math.max(5, Number(settings.studyMinutes) || 25));
      await clearStudyAlarms();
      api.alarms.create(nextAlarm, { delayInMinutes: nextMinutes });
    }
  });
}

void getSettings()
  .then((s) => Promise.all([
    syncScheduleAlarm(s, { preserveExisting: true }),
    syncStudyAlarm(s, { preserveExisting: true }),
  ]))
  .catch(() => {});
