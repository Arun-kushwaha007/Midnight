import { getTheme, themeToCssVars } from '../themes.js';
import { getSettings } from '../utils/storage.js';

const EARLY_STYLE_ID = 'midnight-early-style';

function isSiteDisabled(settings) {
  const host = globalThis.location?.hostname;
  return Boolean(host && settings?.disabledSites?.includes(host));
}

let version = 0;

/**
 * Inject minimal theme variables and root colors at document_start to prevent white flashes,
 * or remove them if Midnight is off. A newer call supersedes one still reading storage.
 * @returns {Promise<void>}
 */
async function syncEarlyTheme() {
  const current = ++version;
  const settings = await getSettings();
  if (current !== version) return;

  const existing = document.getElementById(EARLY_STYLE_ID);
  if (!settings.enabled || isSiteDisabled(settings)) {
    existing?.remove();
    return;
  }

  const root = document.documentElement;
  if (!root || existing) return;

  const theme = getTheme(settings.themeId);
  const style = document.createElement('style');
  style.id = EARLY_STYLE_ID;
  style.textContent = [
    `:root {\n${themeToCssVars(theme, settings)}\ncolor-scheme: dark !important;\n}`,
    'html, body { background-color: var(--midnight-bg) !important; color: var(--midnight-text) !important; }',
  ].join('\n');

  root.appendChild(style);
}

const refresh = () => { syncEarlyTheme().catch(() => {}); };

const api = globalThis.browser ?? globalThis.chrome;
api?.storage?.onChanged?.addListener(refresh);
api?.runtime?.onMessage?.addListener((msg) => {
  if (msg?.type === 'SETTINGS_UPDATED') refresh();
});

refresh();
