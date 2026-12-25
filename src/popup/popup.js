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
import {
  isRestrictedUrl,
  formatSiteLabel,
  getSiteKey,
  isHostInList,
  removeHostFromList,
  getActiveTab,
  getPageStatus,
  notifyActiveTab,
  createThemeButton,
  applyPopupTheme,
} from './popup-helpers.js';

const MOOD_PRESETS = {
  cozy: { contrast: 95, brightness: 92, mediaDim: 80, sepia: 15 },
  balanced: { contrast: 100, brightness: 100, mediaDim: 90, sepia: 0 },
  crisp: { contrast: 112, brightness: 102, mediaDim: 95, sepia: 0 },
};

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

  const companionSection = document.getElementById('companion-section');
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
  const footerVersion = document.getElementById('footer-version');

  const manifestVersion = (globalThis.browser ?? globalThis.chrome)?.runtime?.getManifest?.()?.version;
  if (footerVersion && manifestVersion) {
    footerVersion.textContent = `Midnight v${manifestVersion}`;
  }

  let current = { ...DEFAULT_SETTINGS };
  let activeCategory = 'coder';
  let activeHostname = '';
  let pageStatus = null;
  const defaultMediaNodes = Array.from(previewMedia.childNodes).map((n) => n.cloneNode(true));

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
    tab.id = `tab-${cat.id}`;
    tab.dataset.category = cat.id;
    tab.textContent = cat.label;
    tab.setAttribute('aria-selected', 'false');
    tab.setAttribute('aria-controls', 'theme-grid');
    tab.tabIndex = -1;
    categoryTabs.appendChild(tab);
  }

  const syncCategoryTabs = (categoryId) => {
    for (const tab of categoryTabs.querySelectorAll('.category-tab')) {
      const isSelected = tab.dataset.category === categoryId;
      tab.classList.toggle('is-active', isSelected);
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected) {
        themeGrid.setAttribute('aria-labelledby', tab.id);
      }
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
      btn.setAttribute('aria-pressed', String(Boolean(matches)));
    }
  };

  const syncPositionPills = (pos) => {
    for (const btn of positionPills) {
      btn.classList.toggle('is-active', btn.dataset.pos === pos);
      btn.setAttribute('aria-pressed', String(btn.dataset.pos === pos));
    }
  };

  const setVoiceLabel = (isVoice) => {
    if (!btnToggleVoice) return;
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = isVoice ? '🔊' : '🔇';
    btnToggleVoice.replaceChildren(icon, document.createTextNode(isVoice ? ' Voice: ON' : ' Voice: MUTE'));
    btnToggleVoice.classList.toggle('is-muted', !isVoice);
  };

  const syncCompanionControls = (enabled) => {
    companionSection.classList.toggle('is-disabled', !enabled);
    if (btnToggleVoice) btnToggleVoice.disabled = !enabled;
    selectCompanion.disabled = !enabled;
    sliderCompanionSize.disabled = !enabled;
    for (const btn of positionPills) btn.disabled = !enabled;
  };

  const syncPreview = (settings) => {
    const theme = getTheme(settings.themeId);
    applyPopupTheme(theme);
    const isSiteExcluded = Boolean(activeHostname && isHostInList(settings.disabledSites, activeHostname));
    const isPausedDark = Boolean(
      settings.enabled &&
      pageStatus?.alreadyDark &&
      activeHostname &&
      !isSiteExcluded &&
      !isHostInList(settings.forcedSites, activeHostname)
    );
    const isEffectiveOn = Boolean(settings.enabled && !isSiteExcluded && !isPausedDark);

    document.body.classList.toggle('is-enabled', isEffectiveOn);
    previewThemeName.textContent = theme.name;
    previewBadge.textContent = !settings.enabled || isSiteExcluded ? 'OFF' : isPausedDark ? 'PAUSED' : 'ON';
    statusCaption.textContent = !settings.enabled
      ? 'Snoozing in daylight'
      : isSiteExcluded
        ? 'Paused on this site'
        : isPausedDark
          ? 'Already dark · paused'
          : `Cozy ${theme.name} active`;

    const buddy = isEffectiveOn && settings.companionEnabled !== false
      ? resolveCompanion(settings.companionId, theme.id)
      : null;

    const extApi = globalThis.browser ?? globalThis.chrome;
    previewMedia.replaceChildren();
    if (buddy?.asset) {
      const img = document.createElement('img');
      img.src = extApi?.runtime?.getURL ? extApi.runtime.getURL(buddy.asset) : `../../${buddy.asset}`;
      img.alt = buddy.name;
      img.width = 36;
      img.height = 36;
      img.style.objectFit = 'contain';
      img.style.display = 'block';
      img.addEventListener('error', () => {
        if (img.dataset.fallbackApplied === 'true') return;
        img.dataset.fallbackApplied = 'true';
        if (!buddy.svg || typeof DOMParser !== 'function') return;
        const svgDoc = new DOMParser().parseFromString(buddy.svg, 'image/svg+xml');
        const svgRoot = svgDoc?.documentElement;
        if (svgRoot?.tagName?.toLowerCase() !== 'svg') return;
        const imported = document.importNode(svgRoot, true);
        imported.setAttribute('width', '36');
        imported.setAttribute('height', '36');
        img.replaceWith(imported);
      }, { once: true });
      previewMedia.appendChild(img);
    } else if (buddy?.svg && typeof DOMParser === 'function') {
      const svgDoc = new DOMParser().parseFromString(buddy.svg, 'image/svg+xml');
      const svgRoot = svgDoc?.documentElement;
      if (svgRoot && svgRoot.tagName.toLowerCase() === 'svg') {
        const imported = document.importNode(svgRoot, true);
        imported.setAttribute('width', '36');
        imported.setAttribute('height', '36');
        previewMedia.appendChild(imported);
      } else {
        defaultMediaNodes.forEach((n) => previewMedia.appendChild(n.cloneNode(true)));
      }
    } else {
      defaultMediaNodes.forEach((n) => previewMedia.appendChild(n.cloneNode(true)));
    }

    if (isEffectiveOn) {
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

  const [activeTab, initialSettings] = await Promise.all([getActiveTab(), getSettings()]);
  const activeUrl = activeTab?.url ?? '';
  sitePill.textContent = formatSiteLabel(activeUrl);
  if (isRestrictedUrl(activeUrl)) {
    restrictedBanner.hidden = false;
  }

  activeHostname = getSiteKey(activeUrl);
  pageStatus = activeTab?.id && !isRestrictedUrl(activeUrl) ? await getPageStatus(activeTab.id) : null;

  const syncAlreadyDark = (settings) => {
    const isExcluded = Boolean(activeHostname && isHostInList(settings.disabledSites, activeHostname));
    const show = Boolean(settings.enabled && activeHostname && pageStatus?.alreadyDark && !isExcluded);
    if (alreadyDarkBanner) alreadyDarkBanner.hidden = !show;
    if (!show) return;
    const isForced = Boolean(isHostInList(settings.forcedSites, activeHostname));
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
    const isExcluded = isHostInList(disabledSites, activeHostname);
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
    setVoiceLabel(current.companionVoice !== false);
    syncCompanionControls(toggleCompanion.checked);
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

  syncUI(initialSettings);

  const sliderSaveQueue = createSliderSaveQueue({
    save: saveSettings,
    delayMs: 100,
  });

  const persistSettings = async (partial) => {
    await sliderSaveQueue.flush();
    return persistAndNotify({
      partial,
      save: saveSettings,
      notify: (settings) => notifyActiveTab(settings, { tab: activeTab }),
      fallbackSettings: current,
    });
  };

  toggleEnabled.addEventListener('change', () => {
    current.enabled = toggleEnabled.checked;
    syncAlreadyDark(current);
    syncPreview(current);
    persistSettings({ enabled: current.enabled });
  });

  btnToggleSite.addEventListener('click', () => {
    if (!activeHostname) return;
    if (isHostInList(current.disabledSites, activeHostname)) {
      current.disabledSites = removeHostFromList(current.disabledSites, activeHostname);
    } else {
      current.disabledSites = [...removeHostFromList(current.disabledSites, activeHostname), activeHostname];
    }
    syncSiteToggle(current.disabledSites);
    syncAlreadyDark(current);
    syncPreview(current);
    persistSettings({ disabledSites: current.disabledSites });
  });

  btnForceMidnight?.addEventListener('click', () => {
    if (!activeHostname) return;
    if (isHostInList(current.forcedSites, activeHostname)) {
      current.forcedSites = removeHostFromList(current.forcedSites, activeHostname);
    } else {
      current.forcedSites = [...removeHostFromList(current.forcedSites, activeHostname), activeHostname];
    }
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

  categoryTabs.addEventListener('keydown', (event) => {
    const tabs = Array.from(categoryTabs.querySelectorAll('.category-tab'));
    const idx = tabs.indexOf(event.target.closest('.category-tab'));
    if (idx === -1) return;

    let nextIdx = -1;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx === -1) return;

    event.preventDefault();
    const nextTab = tabs[nextIdx];
    activeCategory = nextTab.dataset.category;
    syncCategoryTabs(activeCategory);
    renderThemeGrid(activeCategory, current.themeId);
    nextTab.focus();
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
    syncCompanionControls(current.companionEnabled);
    syncPreview(current);
    persistSettings({ companionEnabled: current.companionEnabled });
  });

  btnToggleVoice?.addEventListener('click', () => {
    current.companionVoice = current.companionVoice === false;
    const isVoice = current.companionVoice;
    setVoiceLabel(isVoice);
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

  const scheduleSliderSave = (partial) => {
    sliderSaveQueue.schedule(partial);
    void notifyActiveTab(current, {
      beforeInject: () => sliderSaveQueue.flush(),
      tab: activeTab,
    });
  };

  window.addEventListener('pagehide', () => {
    void sliderSaveQueue.flush();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      void sliderSaveQueue.flush();
    }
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
    await notifyActiveTab(updated, { tab: activeTab });
  });
});
