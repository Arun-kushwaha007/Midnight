import { getTheme, themeToCssVars } from '../themes.js';
import { getSettings } from '../utils/storage.js';

const EARLY_STYLE_ID = 'midnight-early-style';

function isSiteDisabled(settings) {
  const host = globalThis.location?.hostname;
  return Boolean(host && settings?.disabledSites?.includes(host));
}

/**
 * Inject minimal theme variables and root colors at document_start to prevent white flashes.
 * @returns {Promise<void>}
 */
async function injectEarlyTheme() {
  const settings = await getSettings();
  if (!settings.enabled || isSiteDisabled(settings)) return;

  const root = document.documentElement;
  if (!root || document.getElementById(EARLY_STYLE_ID)) return;

  const theme = getTheme(settings.themeId);
  const style = document.createElement('style');
  style.id = EARLY_STYLE_ID;
  style.textContent = [
    `:root {\n${themeToCssVars(theme, settings)}\n}`,
    'html, body { background-color: var(--midnight-bg) !important; color: var(--midnight-text) !important; }',
  ].join('\n');

  root.appendChild(style);
}

injectEarlyTheme().catch(() => {});
