import { boostContrastForDarkBg } from '../utils/color.js';
import { normalizeDomain } from '../utils/frame-utils.js';

const RESTRICTED_PREFIXES = [
  'chrome://',
  'about:',
  'edge://',
  'chrome-extension://',
  'moz-extension://',
  'safari-extension://',
  'safari-web-extension://',
  'safari://',
  'view-source:',
  'devtools://',
  'brave://',
  'arc://',
  'vivaldi://',
  'opera://',
  'https://chromewebstore.google.com',
  'https://chrome.google.com/webstore',
  'https://addons.mozilla.org',
  'https://addons.opera.com',
  'https://microsoftedge.microsoft.com/addons',
  'data:',
  'blob:',
  'javascript:',
  'ftp://',
];

export const SHORT_NAMES = {
  dracula: 'Dracula', nord: 'Nord', tokyonight: 'Tokyo', gruvbox: 'Gruvbox',
  onedark: 'One Dark', catppuccin: 'Mocha', solarized: 'Solarized',
  rosepine: 'Rosé Pine', omni: 'Omni', everforest: 'Everforest',
  demonslayer: 'Demon Slayer', jjk: 'JJK', spyxfamily: 'Spy×Family',
  chainsawman: 'Chainsaw', ghibli: 'Ghibli', rezero: 'Re:Zero',
  zerotwo: 'Zero Two', megumin: 'Megumin', dragonmaid: 'Dragon Maid',
  bunny: 'Bunny Senpai', miku: 'Miku', eva: 'Eva Rei', sao: 'SAO Asuna',
  killlakill: 'Kill la Kill', sakuramilk: 'Sakura', matchanight: 'Matcha',
  berrychoco: 'Berry', sleepycloud: 'Cloud', matrix: 'Matrix',
  bladerunner: 'Blade', arrakis: 'Arrakis', gotham: 'Gotham',
};

function normalizeSiteEntry(entry) {
  return entry === 'file://' ? 'file://' : normalizeDomain(String(entry));
}

export function isRestrictedUrl(url) {
  if (typeof url !== 'string') return false;
  const normalized = url.trim().toLowerCase();
  return RESTRICTED_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function getSiteKey(url) {
  if (typeof url !== 'string' || !url || isRestrictedUrl(url)) return '';
  if (url.trim().toLowerCase().startsWith('file://')) return 'file://';
  try {
    return normalizeDomain(new URL(url).hostname);
  } catch {
    return '';
  }
}

export function isHostInList(list, siteKey) {
  if (!siteKey || !Array.isArray(list)) return false;
  const normalizedTarget = normalizeSiteEntry(siteKey);
  if (!normalizedTarget) return false;
  return list.some((entry) => normalizeSiteEntry(entry) === normalizedTarget);
}

export function removeHostFromList(list, siteKey) {
  if (!Array.isArray(list)) return [];
  const normalizedTarget = normalizeSiteEntry(siteKey);
  return list.filter((entry) => normalizeSiteEntry(entry) !== normalizedTarget);
}

export function formatSiteLabel(url) {
  if (!url) return 'Ready';
  if (isRestrictedUrl(url)) return 'Browser UI';
  if (url.trim().toLowerCase().startsWith('file://')) return 'Local file';
  try {
    return normalizeDomain(new URL(url).hostname) || 'Webpage';
  } catch {
    return 'Webpage';
  }
}

export async function getActiveTab() {
  const api = globalThis.browser ?? globalThis.chrome;
  if (!api?.tabs?.query) return null;
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    return tabs?.[0] ?? null;
  } catch {
    return null;
  }
}

export async function getPageStatus(tabId) {
  const api = globalThis.browser ?? globalThis.chrome;
  if (!tabId || !api?.tabs?.sendMessage) return null;
  try {
    return await api.tabs.sendMessage(tabId, { type: 'GET_PAGE_STATUS' });
  } catch {
    return null;
  }
}

const pendingInjections = new Map();

export async function notifyActiveTab(settings, { beforeInject, tab: providedTab } = {}) {
  const api = globalThis.browser ?? globalThis.chrome;
  const tab = providedTab?.id ? providedTab : await getActiveTab();
  if (!tab?.id || isRestrictedUrl(tab.url)) return;
  try {
    await api.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings });
  } catch {
    if (!api.scripting?.executeScript) return;
    if (beforeInject) {
      await beforeInject();
    }
    let inflight = pendingInjections.get(tab.id);
    if (!inflight) {
      inflight = api.scripting.executeScript({
        target: { tabId: tab.id, allFrames: true },
        files: ['src/content/early.js', 'src/content/engine.js'],
      }).catch(() => {}).finally(() => {
        pendingInjections.delete(tab.id);
      });
      pendingInjections.set(tab.id, inflight);
    }
    await inflight;
    await api.tabs.sendMessage(tab.id, { type: 'SETTINGS_UPDATED', settings }).catch(() => {});
  }
}

export function createThemeButton(theme) {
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

export function applyPopupTheme(theme) {
  const root = document.documentElement.style;
  let accessibleMuted = boostContrastForDarkBg(theme.textMuted, theme.surface, 4.5) ?? theme.textMuted;
  accessibleMuted = boostContrastForDarkBg(accessibleMuted, theme.surfaceAlt, 4.5) ?? accessibleMuted;
  root.setProperty('--ui-bg', theme.bg);
  root.setProperty('--ui-surface', theme.surface);
  root.setProperty('--ui-surface-alt', theme.surfaceAlt);
  root.setProperty('--ui-border', theme.border);
  root.setProperty('--ui-text', theme.text);
  root.setProperty('--ui-text-muted', accessibleMuted);
  root.setProperty('--ui-accent', theme.accent);
  root.setProperty('--ui-link', theme.link);
  root.setProperty('--ui-code-bg', theme.codeBg);
}
