import { THEMES, THEME_CATEGORIES, getTheme } from '../themes.js';
import {
  DEFAULT_SETTINGS,
  getSettings,
  saveSettings,
  resetSettings,
} from '../utils/storage.js';

const RESTRICTED_PREFIXES = [
  'chrome://',
  'about:',
  'edge://',
  'chrome-extension://',
  'moz-extension://',
];

const SHORT_NAMES = {
  dracula: 'Dracula',
  nord: 'Nord',
  tokyonight: 'Tokyo',
  gruvbox: 'Gruvbox',
  onedark: 'One Dark',
  catppuccin: 'Mocha',
  solarized: 'Solarized',
  neotokyo: 'Neo-Tokyo',
  eva01: 'Eva-01',
  ghibli: 'Ghibli',
  moonprism: 'Moon Prism',
  sakuramilk: 'Sakura',
  matchanight: 'Matcha',
  berrychoco: 'Berry',
  sleepycloud: 'Cloud',
  matrix: 'Matrix',
  bladerunner: 'Blade',
  arrakis: 'Arrakis',
  gotham: 'Gotham',
};

const MOOD_PRESETS = {
  cozy: { contrast: 95, brightness: 92, mediaDim: 80 },
  balanced: { contrast: 100, brightness: 100, mediaDim: 90 },
  crisp: { contrast: 112, brightness: 102, mediaDim: 95 },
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

async function getActiveTabUrl() {
  const api = globalThis.browser ?? globalThis.chrome;
  if (!api?.tabs?.query) return '';
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    return tabs?.[0]?.url ?? '';
  } catch {
    return '';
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
  const statusCaption = document.getElementById('status-caption');
  const restrictedBanner = document.getElementById('restricted-banner');
  const previewViewport = document.getElementById('preview-viewport');
  const previewMedia = document.getElementById('preview-media');
  const previewThemeName = document.getElementById('preview-theme-name');
  const previewBadge = document.getElementById('preview-badge');
  const categoryTabs = document.getElementById('category-tabs');
  const themeGrid = document.getElementById('theme-grid');
  const sliderContrast = document.getElementById('slider-contrast');
  const sliderBrightness = document.getElementById('slider-brightness');
  const sliderMediaDim = document.getElementById('slider-media-dim');
  const valContrast = document.getElementById('val-contrast');
  const valBrightness = document.getElementById('val-brightness');
  const valMediaDim = document.getElementById('val-media-dim');
  const btnReset = document.getElementById('btn-reset');
  const moodButtons = document.querySelectorAll('.mood-pill');

  let current = { ...DEFAULT_SETTINGS };
  let activeCategory = 'coder';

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
        settings.mediaDim === preset.mediaDim;
      btn.classList.toggle('is-active', Boolean(matches));
    }
  };

  const syncPreview = (settings) => {
    const theme = getTheme(settings.themeId);
    applyPopupTheme(theme);
    document.body.classList.toggle('is-enabled', Boolean(settings.enabled));
    previewThemeName.textContent = theme.name;
    previewBadge.textContent = settings.enabled ? 'ON' : 'OFF';
    statusCaption.textContent = settings.enabled
      ? `Cozy ${theme.name} active`
      : 'Snoozing in daylight';

    if (settings.enabled) {
      previewViewport.style.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%)`;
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

  const syncUI = (settings) => {
    current = { ...DEFAULT_SETTINGS, ...settings };
    activeCategory = getTheme(current.themeId).category;
    toggleEnabled.checked = Boolean(current.enabled);
    syncCategoryTabs(activeCategory);
    renderThemeGrid(activeCategory, current.themeId);

    sliderContrast.value = String(current.contrast);
    valContrast.textContent = `${current.contrast}%`;

    sliderBrightness.value = String(current.brightness);
    valBrightness.textContent = `${current.brightness}%`;

    sliderMediaDim.value = String(current.mediaDim);
    valMediaDim.textContent = `${current.mediaDim}%`;

    syncMoodPills(current);
    syncPreview(current);
  };

  const activeUrl = await getActiveTabUrl();
  sitePill.textContent = formatSiteLabel(activeUrl);
  if (isRestrictedUrl(activeUrl)) {
    restrictedBanner.hidden = false;
  }

  syncUI(await getSettings());

  toggleEnabled.addEventListener('change', () => {
    current.enabled = toggleEnabled.checked;
    syncPreview(current);
    void saveSettings({ enabled: current.enabled });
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
    void saveSettings({ themeId });
  });

  let sliderSaveTimer = null;
  const scheduleSliderSave = (partial) => {
    if (sliderSaveTimer !== null) clearTimeout(sliderSaveTimer);
    sliderSaveTimer = setTimeout(() => {
      sliderSaveTimer = null;
      void saveSettings(partial);
    }, 100);
  };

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

  for (const btn of moodButtons) {
    btn.addEventListener('click', () => {
      const preset = MOOD_PRESETS[btn.dataset.preset];
      if (!preset) return;
      if (sliderSaveTimer !== null) {
        clearTimeout(sliderSaveTimer);
        sliderSaveTimer = null;
      }
      syncUI({ ...current, ...preset });
      void saveSettings(preset);
    });
  }

  btnReset.addEventListener('click', async () => {
    if (sliderSaveTimer !== null) {
      clearTimeout(sliderSaveTimer);
      sliderSaveTimer = null;
    }
    const defaults = await resetSettings();
    syncUI(defaults);
  });
});
