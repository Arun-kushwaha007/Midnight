import { getTheme, themeToCssVars } from '../themes.js';
import { getSettings } from '../utils/storage.js';
import { EARLY_STYLE_ID, ENGINE_STYLE_ID, isSiteInList } from './dom-helpers.js';

let latestEventSettings = null;
let storageChangedDuringInit = false;

function removeEarlyStyle() {
  document.getElementById(EARLY_STYLE_ID)?.remove();
}

const earlyRuntime = (globalThis.browser ?? globalThis.chrome)?.runtime;
if (earlyRuntime?.onMessage?.addListener) {
  earlyRuntime.onMessage.addListener((msg) => {
    if (msg?.type === 'SETTINGS_UPDATED' && msg.settings) {
      latestEventSettings = msg.settings;
      if (!msg.settings.enabled || isSiteInList(msg.settings.disabledSites)) {
        removeEarlyStyle();
      }
    }
  });
}

const earlyStorage = (globalThis.browser ?? globalThis.chrome)?.storage;
if (earlyStorage?.onChanged?.addListener) {
  earlyStorage.onChanged.addListener(() => {
    storageChangedDuringInit = true;
  });
}

/**
 * Inject minimal theme variables and root colors at document_start to prevent white flashes.
 * @returns {Promise<void>}
 */
async function injectEarlyTheme() {
  let settings = await getSettings();
  if (latestEventSettings) {
    settings = latestEventSettings;
  } else if (storageChangedDuringInit) {
    settings = await getSettings();
  }

  if (!settings.enabled || isSiteInList(settings.disabledSites)) {
    removeEarlyStyle();
    return;
  }

  const root = document.documentElement;
  if (!root || document.getElementById(EARLY_STYLE_ID) || document.getElementById(ENGINE_STYLE_ID)) {
    return;
  }

  const theme = getTheme(settings.themeId);
  const style = document.createElement('style');
  style.id = EARLY_STYLE_ID;
  style.textContent = [
    `:root {\ncolor-scheme: dark !important;\n${themeToCssVars(theme, settings)}\n}`,
    'html, body { background-color: var(--midnight-bg) !important; color: var(--midnight-text) !important; }',
  ].join('\n');

  root.appendChild(style);
}

if (typeof document !== 'undefined') {
  injectEarlyTheme().catch(() => {});
}
