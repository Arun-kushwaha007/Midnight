import { getTheme, themeToCssVars } from '../themes.js';
import { getSettings } from '../utils/storage.js';
import { EARLY_STYLE_ID, ENGINE_STYLE_ID, isSiteInList } from './dom-helpers.js';

let version = 0;

function applyEarlySettings(settings) {
  const existing = document.getElementById(EARLY_STYLE_ID);
  if (!settings?.enabled || isSiteInList(settings.disabledSites)) {
    existing?.remove();
    return;
  }

  // Once engine.js has initialized, it owns theme/already-dark/forcedSites lifecycle.
  if (globalThis.__midnightEngineOwned) return;

  const root = document.documentElement;
  if (!root || existing || document.getElementById(ENGINE_STYLE_ID)) return;

  const theme = getTheme(settings.themeId);
  const style = document.createElement('style');
  style.id = EARLY_STYLE_ID;
  style.textContent = [
    `:root {\ncolor-scheme: dark !important;\n${themeToCssVars(theme, settings)}\n}`,
    'html, body { background-color: var(--midnight-bg) !important; color: var(--midnight-text) !important; }',
  ].join('\n');

  root.appendChild(style);
}

/**
 * Inject minimal theme variables and root colors at document_start to prevent white flashes,
 * or remove them if Midnight is off. A newer call supersedes one still reading storage.
 * @returns {Promise<void>}
 */
async function syncEarlyTheme() {
  const current = ++version;
  const settings = await getSettings();
  if (current !== version) return;
  applyEarlySettings(settings);
}

const refresh = () => { syncEarlyTheme().catch(() => {}); };

const api = globalThis.browser ?? globalThis.chrome;
api?.storage?.onChanged?.addListener(refresh);
api?.runtime?.onMessage?.addListener((msg) => {
  if (msg?.type !== 'SETTINGS_UPDATED') return;
  version += 1;
  if (msg.settings) {
    applyEarlySettings(msg.settings);
  } else {
    refresh();
  }
});

if (typeof document !== 'undefined') {
  refresh();
}
