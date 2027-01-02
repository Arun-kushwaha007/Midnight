import { getTheme, themeToCssVars } from '../themes.js';
import { getSettings } from '../utils/storage-read.js';
import { resolveEffectiveEnabled, resolveSiteSettings } from '../utils/settings-rules.js';
import { EARLY_STYLE_ID, ENGINE_STYLE_ID, isSiteInList, isTopFrame } from '../utils/frame-utils.js';

let version = 0;

function applyEarlySettings(settings) {
  const existing = document.getElementById(EARLY_STYLE_ID);
  const darkSkipped = Boolean(globalThis.__midnightDarkSkippedDocs?.has(document));
  const isForced = isSiteInList(settings?.forcedSites);

  if (
    !resolveEffectiveEnabled(settings) ||
    isSiteInList(settings.disabledSites) ||
    (darkSkipped && !isForced)
  ) {
    existing?.remove();
    return;
  }

  // Once engine.js has initialized, it owns theme/already-dark/forcedSites lifecycle.
  if (globalThis.__midnightEngineOwned || globalThis.__midnightEngineDocs?.has(document)) return;

  const root = document.documentElement;
  if (!root || existing || document.getElementById(ENGINE_STYLE_ID)) return;
  if (!isTopFrame() && globalThis.location?.protocol === 'about:') return;

  const effective = resolveSiteSettings(settings, globalThis.location?.href ?? '');
  const theme = getTheme(effective.themeId);
  const style = document.createElement('style');
  style.id = EARLY_STYLE_ID;
  style.textContent = [
    `:root {\ncolor-scheme: dark !important;\n${themeToCssVars(theme, effective)}\n}`,
    'html:not([data-midnight-transparent-frame="1"]), html:not([data-midnight-transparent-frame="1"]) body { background-color: var(--midnight-bg) !important; color: var(--midnight-text) !important; }',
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
api?.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName && areaName !== 'sync' && areaName !== 'local') return;
  if (changes && typeof changes === 'object') {
    const keys = Object.keys(changes);
    if (keys.length === 1 && keys[0] === '__midnightUseLocal') return;
  }
  refresh();
});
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
