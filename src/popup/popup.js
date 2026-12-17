import { THEMES, THEME_CATEGORIES, getTheme } from '../themes.js';
import { resolveCompanion, COMPANION_OPTIONS } from '../utils/buddies.js';
import {
  DEFAULT_SETTINGS,
  FINE_TUNE_DEFAULTS,
  getSettings,
  saveSettings,
  resetFineTuneSettings,
} from '../utils/storage.js';
import {
  createSliderSaveQueue,
  persistAndNotify,
} from './popup-persistence.js';

const RESTRICTED_PREFIXES = [
  'chrome://',
  'about:',
  'edge://',
  'chrome-extension://',
  'moz-extension://',
];

const SHORT_NAMES = {
  dracula: 'Dracula', nord: 'Nord', tokyonight: 'Tokyo', gruvbox: 'Gruvbox',
  onedark: 'One Dark', catppuccin: 'Mocha', solarized: 'Solarized',
  demonslayer: 'Demon Slayer', jjk: 'JJK', spyxfamily: 'Spy×Family',
  chainsawman: 'Chainsaw', ghibli: 'Ghibli', rezero: 'Re:Zero',
  zerotwo: 'Zero Two', megumin: 'Megumin', dragonmaid: 'Dragon Maid',
  bunny: 'Bunny Senpai', miku: 'Miku', eva: 'Eva Rei', sao: 'SAO Asuna',
  killlakill: 'Kill la Kill', sakuramilk: 'Sakura', matchanight: 'Matcha',
  berrychoco: 'Berry', sleepycloud: 'Cloud', matrix: 'Matrix',
  bladerunner: 'Blade', arrakis: 'Arrakis', gotham: 'Gotham',
};

const MOOD_PRESETS = {
  cozy: { contrast: 95, brightness: 92, mediaDim: 80, sepia: 15 },
  balanced: { contrast: 100, brightness: 100, mediaDim: 90, sepia: 0 },
  crisp: { contrast: 112, brightness: 102, mediaDim: 95, sepia: 0 },
};

function isRestrictedUrl(url) {
  return typeof url === 'string' && RESTRICTED_PREFIXES.some((prefix) => url.startsWith(prefix));
}

function formatSiteLabel(url) {
  if (!url) return 'Ready';
  if (isRestrictedUrl(url)) return 'Browser UI';
  if (url.startsWith('file://')) return 'Local file';
  try {
    return new URL(url).hostname.replace(/^www\./, '') || 'Webpage';
  } catch {
    return 'Webpage';
  }
}

async function getActiveTab() {
  const api = globalThis.browser ?? globalThis.chrome;
  if (!api?.tabs?.query) return null;
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    return tabs?.[0] ?? null;
  } catch {
    return null;
  }
}

async function getPageStatus(tabId) {
  const api = globalThis.browser ?? globalThis.chrome;
  if (!tabId || !api?.tabs?.sendMessage) return null;
  try {
    return await api.tabs.sendMessage(tabId, { type: 'GET_PAGE_STATUS' });
  } catch {
    return null;
  }
}

async function notifyActiveTab(settings, { beforeInject } = {}) {
  const api = globalThis.browser ?? globalThis.chrome;
  const tab = await getActiveTab();
  if (!tab?.id || isRestrictedUrl(tab.url)) return;
  try {
    await api.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings });
  } catch {
    if (api.scripting?.executeScript) {
      if (beforeInject) {
        await beforeInject();
      }
      await api.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['src/content/early.js', 'src/content/engine.js'],
      }).catch(() => {});
    }
  }
}

function createThemeButton(theme) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'theme-card';
  button.dataset.themeId = theme.id;
  button.title = theme.name;
  button.setAttribute('aria-pressed', 'false');

  const pill = document.createElement('span');
  pill.className = 'swatch-pill';
  pill.setAttribute('aria-hidden', 'true');

  const leftHalf = document.createElement('span');
  leftHalf.className = 'swatch-half';
  leftHalf.style.backgroundColor = theme.bg;

  const rightHalf = document.createElement('span');
  rightHalf.className = 'swatch-half';
  rightHalf.style.backgroundColor = theme.accent;

  pill.append(leftHalf, rightHalf);

  const label = document.createElement('span');
  label.className = 'theme-name';
  label.textContent = SHORT_NAMES[theme.id] ?? theme.name;

  button.append(pill, label);
  return button;
}

function applyPopupTheme(theme) {
  const root = document.documentElement.style;
  root.setProperty('--ui-bg', theme.bg);
  root.setProperty('--ui-surface', theme.surface);
  root.setProperty('--ui-surface-alt', theme.surfaceAlt);
  root.setProperty('--ui-border', theme.border);
  root.setProperty('--ui-text', theme.text);
  root.setProperty('--ui-text-muted', theme.textMuted);
  root.setProperty('--ui-accent', theme.accent);
  root.setProperty('--ui-link', theme.link);
  root.setProperty('--ui-code-bg', theme.codeBg);
}

document.addEventListener('DOMContentLoaded', async () => {
  const toggleEnabled = document.getElementById('toggle-enabled');
  const sitePill = document.getElementById('site-pill');
  const btnToggleSite = document.getElementById('btn-toggle-site');
  const statusCaption = document.getElementById('status-caption');
  const restrictedBanner = document.getElementById('restricted-banner');
  const alreadyDarkBanner = document.getElementById('already-dark-banner');
  const alreadyDarkText = document.getElementById('already-dark-text');
  const btnForceMidnight = document.getElementById('btn-force-midnight');
  const previewViewport = document.getElementById('preview-viewport');
  const previewMedia = document.getElementById('preview-media');
  const previewThemeName = document.getElementById('preview-theme-name');
  const previewBadge = document.getElementById('preview-badge');
  const categoryTabs = document.getElementById('category-tabs');
  const themeGrid = document.getElementById('theme-grid');

  const toggleCompanion = document.getElementById('toggle-companion');
  const btnToggleVoice = document.getElementById('btn-toggle-voice');
  const selectCompanion = document.getElementById('select-companion');
  const positionPills = document.querySelectorAll('.position-pill');
  const sliderCompanionSize = document.getElementById('slider-companion-size');
  const valCompanionSize = document.getElementById('val-companion-size');

  const sliderContrast = document.getElementById('slider-contrast');
  const sliderBrightness = document.getElementById('slider-brightness');
  const sliderMediaDim = document.getElementById('slider-media-dim');
  const sliderSepia = document.getElementById('slider-sepia');
  const valContrast = document.getElementById('val-contrast');
  const valBrightness = document.getElementById('val-brightness');
  const valMediaDim = document.getElementById('val-media-dim');
  const valSepia = document.getElementById('val-sepia');

  const btnReset = document.getElementById('btn-reset');
  const moodButtons = document.querySelectorAll('.mood-pill');

  let current = { ...DEFAULT_SETTINGS };
  let activeCategory = 'coder';
  let activeHostname = '';
  let pageStatus = null;
  const defaultMediaHtml = previewMedia.innerHTML;

  for (const opt of COMPANION_OPTIONS) {
    const el = document.createElement('option');
    el.value = opt.id;
    el.textContent = opt.series === 'Adaptive' ? opt.name : `${opt.name} (${opt.series})`;
    selectCompanion.appendChild(el);
  }

  for (const cat of THEME_CATEGORIES) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'category-tab';
    tab.role = 'tab';
    tab.dataset.category = cat.id;
    tab.textContent = cat.label;
    tab.setAttribute('aria-selected', 'false');
    categoryTabs.appendChild(tab);
  }

  const syncCategoryTabs = (categoryId) => {
    for (const tab of categoryTabs.querySelectorAll('.category-tab')) {
      const isSelected = tab.dataset.category === categoryId;
      tab.classList.toggle('is-active', isSelected);
      tab.setAttribute('aria-selected', String(isSelected));
    }
  };

  const renderThemeGrid = (categoryId, selectedThemeId) => {
    themeGrid.replaceChildren();
    for (const theme of Object.values(THEMES)) {
      if (theme.category !== categoryId) continue;
      themeGrid.appendChild(createThemeButton(theme));
    }
    syncActiveTheme(selectedThemeId);
  };

  const syncMoodPills = (settings) => {
    for (const btn of moodButtons) {
      const preset = MOOD_PRESETS[btn.dataset.preset];
      const matches =
        preset &&
        settings.contrast === preset.contrast &&
        settings.brightness === preset.brightness &&
        settings.mediaDim === preset.mediaDim &&
        (settings.sepia ?? 0) === preset.sepia;
      btn.classList.toggle('is-active', Boolean(matches));
    }
  };

  const syncPositionPills = (pos) => {
    for (const btn of positionPills) {
      btn.classList.toggle('is-active', btn.dataset.pos === pos);
    }
  };

  const syncPreview = (settings) => {
    const theme = getTheme(settings.themeId);
    applyPopupTheme(theme);
    document.body.classList.toggle('is-enabled', Boolean(settings.enabled));
    previewThemeName.textContent = theme.name;
    previewBadge.textContent = settings.enabled ? 'ON' : 'OFF';
    const isPausedDark = Boolean(
      settings.enabled &&
      pageStatus?.alreadyDark &&
      activeHostname &&
      !settings.disabledSites?.includes(activeHostname) &&
      !settings.forcedSites?.includes(activeHostname)
    );
    statusCaption.textContent = isPausedDark
      ? 'Already dark · paused'
      : settings.enabled
        ? `Cozy ${theme.name} active`
        : 'Snoozing in daylight';

    const buddy = settings.enabled && settings.companionEnabled !== false
      ? resolveCompanion(settings.companionId, theme.id)
      : null;

    if (buddy?.asset) {
      const assetUrl =
        typeof chrome !== 'undefined' && chrome.runtime?.getURL
          ? chrome.runtime.getURL(buddy.asset)
          : `../../${buddy.asset}`;
      previewMedia.innerHTML = `<img src="${assetUrl}" alt="${buddy.name}" width="36" height="36" style="object-fit:contain;display:block;">`;
    } else if (buddy?.svg) {
      previewMedia.innerHTML = buddy.svg.replace('width="56" height="56"', 'width="36" height="36"');
    } else {
      previewMedia.innerHTML = defaultMediaHtml;
    }

    if (settings.enabled) {
      const sep = settings.sepia ?? 0;
      previewViewport.style.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) sepia(${sep}%)`;
      previewMedia.style.filter = `brightness(${settings.mediaDim / 100})`;
    } else {
      previewViewport.style.filter = 'none';
      previewMedia.style.filter = 'none';
    }
  };

  const syncActiveTheme = (themeId) => {
    for (const button of themeGrid.querySelectorAll('.theme-card')) {
      const isSelected = button.dataset.themeId === themeId;
      button.classList.toggle('is-active', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }
  };

  const activeTab = await getActiveTab();
  const activeUrl = activeTab?.url ?? '';
  sitePill.textContent = formatSiteLabel(activeUrl);
  if (isRestrictedUrl(activeUrl)) {
    restrictedBanner.hidden = false;
  }

  try {
    if (activeUrl && !isRestrictedUrl(activeUrl) && !activeUrl.startsWith('file://')) {
      activeHostname = new URL(activeUrl).hostname;
    }
  } catch {}
  pageStatus = activeTab?.id && !isRestrictedUrl(activeUrl) ? await getPageStatus(activeTab.id) : null;

  const syncAlreadyDark = (settings) => {
    const isExcluded = Boolean(activeHostname && settings.disabledSites?.includes(activeHostname));
    const show = Boolean(activeHostname && pageStatus?.alreadyDark && !isExcluded);
    if (alreadyDarkBanner) alreadyDarkBanner.hidden = !show;
    if (!show) return;
    const isForced = Boolean(settings.forcedSites?.includes(activeHostname));
    if (alreadyDarkText) alreadyDarkText.textContent = isForced ? 'Forcing Midnight' : 'Paused on dark site';
    if (btnForceMidnight) {
      btnForceMidnight.textContent = isForced ? 'Auto-Skip' : 'Force Midnight';
      btnForceMidnight.classList.toggle('is-forced', isForced);
    }
  };

  const syncSiteToggle = (disabledSites = []) => {
    if (!activeHostname) {
      btnToggleSite.hidden = true;
      return;
    }
    btnToggleSite.hidden = false;
    const isExcluded = disabledSites.includes(activeHostname);
    btnToggleSite.textContent = isExcluded ? 'Site: OFF' : 'Site: ON';
    btnToggleSite.classList.toggle('is-off', isExcluded);
  };

  const syncUI = (settings) => {
    current = { ...DEFAULT_SETTINGS, ...settings };
    activeCategory = getTheme(current.themeId).category;
    toggleEnabled.checked = Boolean(current.enabled);
    syncCategoryTabs(activeCategory);
    renderThemeGrid(activeCategory, current.themeId);

    toggleCompanion.checked = current.companionEnabled !== false;
    const isVoice = current.companionVoice !== false;
    if (btnToggleVoice) {
      btnToggleVoice.textContent = isVoice ? '🔊 Voice: ON' : '🔇 Voice: MUTE';
      btnToggleVoice.classList.toggle('is-muted', !isVoice);
    }
    selectCompanion.value = current.companionId || 'auto';
    syncPositionPills(current.companionPosition || 'bottom-right');
    sliderCompanionSize.value = String(current.companionSize || 68);
    valCompanionSize.textContent = `${current.companionSize || 68}px`;

    sliderContrast.value = String(current.contrast);
    valContrast.textContent = `${current.contrast}%`;

    sliderBrightness.value = String(current.brightness);
    valBrightness.textContent = `${current.brightness}%`;

    sliderMediaDim.value = String(current.mediaDim);
    valMediaDim.textContent = `${current.mediaDim}%`;

    sliderSepia.value = String(current.sepia || 0);
    valSepia.textContent = `${current.sepia || 0}%`;

    syncMoodPills(current);
    syncSiteToggle(current.disabledSites);
    syncAlreadyDark(current);
    syncPreview(current);
  };

  syncUI(await getSettings());

  const persistSettings = (partial) =>
    persistAndNotify({
      partial,
      save: saveSettings,
      notify: notifyActiveTab,
      fallbackSettings: current,
    });

  toggleEnabled.addEventListener('change', () => {
    current.enabled = toggleEnabled.checked;
    syncPreview(current);
    persistSettings({ enabled: current.enabled });
  });

  btnToggleSite.addEventListener('click', () => {
    if (!activeHostname) return;
    const sites = new Set(current.disabledSites ?? []);
    if (sites.has(activeHostname)) {
      sites.delete(activeHostname);
    } else {
      sites.add(activeHostname);
    }
    current.disabledSites = [...sites];
    syncSiteToggle(current.disabledSites);
    syncAlreadyDark(current);
    persistSettings({ disabledSites: current.disabledSites });
  });

  btnForceMidnight?.addEventListener('click', () => {
    if (!activeHostname) return;
    const forced = new Set(current.forcedSites ?? []);
    if (forced.has(activeHostname)) forced.delete(activeHostname);
    else forced.add(activeHostname);
    current.forcedSites = [...forced];
    syncAlreadyDark(current);
    syncPreview(current);
    persistSettings({ forcedSites: current.forcedSites });
  });

  categoryTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('.category-tab');
    const category = tab?.dataset.category;
    if (!category || category === activeCategory) return;

    activeCategory = category;
    syncCategoryTabs(activeCategory);
    renderThemeGrid(activeCategory, current.themeId);
  });

  themeGrid.addEventListener('click', (event) => {
    const button = event.target.closest('.theme-card');
    const themeId = button?.dataset.themeId;
    if (!themeId) return;

    current.themeId = themeId;
    syncActiveTheme(themeId);
    syncPreview(current);
    persistSettings({ themeId });
  });

  toggleCompanion.addEventListener('change', () => {
    current.companionEnabled = toggleCompanion.checked;
    syncPreview(current);
    persistSettings({ companionEnabled: current.companionEnabled });
  });

  btnToggleVoice?.addEventListener('click', () => {
    current.companionVoice = current.companionVoice === false;
    const isVoice = current.companionVoice;
    btnToggleVoice.textContent = isVoice ? '🔊 Voice: ON' : '🔇 Voice: MUTE';
    btnToggleVoice.classList.toggle('is-muted', !isVoice);
    persistSettings({ companionVoice: isVoice });
  });

  selectCompanion.addEventListener('change', () => {
    current.companionId = selectCompanion.value;
    syncPreview(current);
    persistSettings({ companionId: current.companionId });
  });

  for (const btn of positionPills) {
    btn.addEventListener('click', () => {
      const pos = btn.dataset.pos;
      if (!pos || pos === current.companionPosition) return;
      current.companionPosition = pos;
      syncPositionPills(pos);
      persistSettings({ companionPosition: pos });
    });
  }

  const sliderSaveQueue = createSliderSaveQueue({
    save: saveSettings,
    delayMs: 100,
  });

  const scheduleSliderSave = (partial) => {
    sliderSaveQueue.schedule(partial);
    void notifyActiveTab(current, {
      beforeInject: () => sliderSaveQueue.flush(),
    });
  };

  window.addEventListener('pagehide', () => {
    void sliderSaveQueue.flush();
  });

  const wireSlider = (input, output, key) => {
    input.addEventListener('input', () => {
      const value = Number(input.value);
      current[key] = value;
      output.textContent = `${value}%`;
      syncMoodPills(current);
      syncPreview(current);
      scheduleSliderSave({ [key]: value });
    });
  };

  wireSlider(sliderContrast, valContrast, 'contrast');
  wireSlider(sliderBrightness, valBrightness, 'brightness');
  wireSlider(sliderMediaDim, valMediaDim, 'mediaDim');
  wireSlider(sliderSepia, valSepia, 'sepia');

  sliderCompanionSize.addEventListener('input', () => {
    const value = Number(sliderCompanionSize.value);
    current.companionSize = value;
    valCompanionSize.textContent = `${value}px`;
    scheduleSliderSave({ companionSize: value });
  });

  for (const btn of moodButtons) {
    btn.addEventListener('click', () => {
      const preset = MOOD_PRESETS[btn.dataset.preset];
      if (!preset) return;
      sliderSaveQueue.discardKeys(Object.keys(preset));
      syncUI({ ...current, ...preset });
      void persistSettings(preset);
    });
  }

  btnReset.addEventListener('click', async () => {
    sliderSaveQueue.discardKeys(Object.keys(FINE_TUNE_DEFAULTS));
    await sliderSaveQueue.flush();
    const updated = await resetFineTuneSettings();
    syncUI(updated);
    await notifyActiveTab(updated);
  });
});
