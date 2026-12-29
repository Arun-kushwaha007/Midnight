import { ANIME_THEMES } from './utils/themes-anime.js';
import { COMMUNITY_THEMES } from './utils/themes-community.js';

export const DEFAULT_THEME_ID = 'dracula';

export const THEME_CATEGORIES = [
  { id: 'coder', label: 'Coder' },
  { id: 'anime', label: 'Anime' },
  { id: 'cute', label: 'Cute' },
  { id: 'cinema', label: 'Cinema' },
];

export const THEMES = {
  dracula: {
    id: 'dracula',
    name: 'Dracula',
    category: 'coder',
    bg: '#282a36',
    surface: '#343746',
    surfaceAlt: '#44475a',
    text: '#f8f8f2',
    textMuted: '#adb7d0',
    border: '#44475a',
    accent: '#caa8fa',
    link: '#8be9fd',
    codeBg: '#1e1f29',
    selection: '#44475a',
  },
  nord: {
    id: 'nord',
    name: 'Nord',
    category: 'coder',
    bg: '#2e3440',
    surface: '#3b4252',
    surfaceAlt: '#434c5e',
    text: '#eceff4',
    textMuted: '#d8dee9',
    border: '#4c566a',
    accent: '#91c5d3',
    link: '#a8bfd5',
    codeBg: '#242933',
    selection: '#434c5e',
  },
  tokyonight: {
    id: 'tokyonight',
    name: 'Tokyo Night',
    category: 'coder',
    bg: '#1a1b26',
    surface: '#24283b',
    surfaceAlt: '#2f3549',
    text: '#c0caf5',
    textMuted: '#969ebd',
    border: '#292e42',
    accent: '#7aa2f7',
    link: '#7dcfff',
    codeBg: '#16161e',
    selection: '#283457',
  },
  gruvbox: {
    id: 'gruvbox',
    name: 'Gruvbox Dark',
    category: 'coder',
    bg: '#282828',
    surface: '#3c3836',
    surfaceAlt: '#504945',
    text: '#ebdbb2',
    textMuted: '#c3b9aa',
    border: '#504945',
    accent: '#fea65e',
    link: '#a7c0b6',
    codeBg: '#1d2021',
    selection: '#504945',
  },
  onedark: {
    id: 'onedark',
    name: 'One Dark',
    category: 'coder',
    bg: '#21252b',
    surface: '#282c34',
    surfaceAlt: '#2c313a',
    text: '#abb2bf',
    textMuted: '#9299a5',
    border: '#3e4451',
    accent: '#61afef',
    link: '#98c379',
    codeBg: '#1e2227',
    selection: '#3e4451',
  },
  catppuccin: {
    id: 'catppuccin',
    name: 'Catppuccin Mocha',
    category: 'coder',
    bg: '#1e1e2e',
    surface: '#25253a',
    surfaceAlt: '#313244',
    text: '#cdd6f4',
    textMuted: '#a6adc8',
    border: '#45475a',
    accent: '#cba6f7',
    link: '#89b4fa',
    codeBg: '#181825',
    selection: '#45475a',
  },
  solarized: {
    id: 'solarized',
    name: 'Solarized Dark',
    category: 'coder',
    bg: '#002b36',
    surface: '#073642',
    surfaceAlt: '#094352',
    text: '#b8c4c4',
    textMuted: '#97acb1',
    border: '#1e5a68',
    accent: '#d3a100',
    link: '#65b0e3',
    codeBg: '#00212b',
    selection: '#134c5a',
  },
  ...ANIME_THEMES,
  sakuramilk: {
    id: 'sakuramilk',
    name: 'Sakura Milk',
    category: 'cute',
    bg: '#261b24',
    surface: '#332430',
    surfaceAlt: '#422e3e',
    text: '#fff0f6',
    textMuted: '#cfa7be',
    border: '#523a4d',
    accent: '#ff9ebb',
    link: '#fbcfe8',
    codeBg: '#1d141b',
    selection: '#57364d',
  },
  matchanight: {
    id: 'matchanight',
    name: 'Matcha Night',
    category: 'cute',
    bg: '#1a241e',
    surface: '#233028',
    surfaceAlt: '#2d3d33',
    text: '#f2faef',
    textMuted: '#a3bfa9',
    border: '#3b4f42',
    accent: '#a7f3d0',
    link: '#bef264',
    codeBg: '#131b16',
    selection: '#34473b',
  },
  berrychoco: {
    id: 'berrychoco',
    name: 'Berry Choco',
    category: 'cute',
    bg: '#24191c',
    surface: '#302125',
    surfaceAlt: '#3f2b30',
    text: '#fff1f2',
    textMuted: '#c7a1a8',
    border: '#52383e',
    accent: '#fb7185',
    link: '#fda4af',
    codeBg: '#1b1215',
    selection: '#54333b',
  },
  sleepycloud: {
    id: 'sleepycloud',
    name: 'Sleepy Cloud',
    category: 'cute',
    bg: '#1d1c2b',
    surface: '#27263b',
    surfaceAlt: '#33314d',
    text: '#faf7ff',
    textMuted: '#b5b1d4',
    border: '#444166',
    accent: '#fde68a',
    link: '#a5f3fc',
    codeBg: '#161522',
    selection: '#3f3b61',
  },
  matrix: {
    id: 'matrix',
    name: 'The Matrix',
    category: 'cinema',
    bg: '#0b120e',
    surface: '#111c15',
    surfaceAlt: '#18291e',
    text: '#d4ffe0',
    textMuted: '#5ea873',
    border: '#1f3b28',
    accent: '#00ff41',
    link: '#4ade80',
    codeBg: '#060a07',
    selection: '#163820',
  },
  bladerunner: {
    id: 'bladerunner',
    name: 'Blade Runner',
    category: 'cinema',
    bg: '#101824',
    surface: '#172334',
    surfaceAlt: '#203047',
    text: '#e6f6ff',
    textMuted: '#7ea2bf',
    border: '#283c59',
    accent: '#ff8c32',
    link: '#38bdf8',
    codeBg: '#0b111a',
    selection: '#1f3954',
  },
  arrakis: {
    id: 'arrakis',
    name: 'Arrakis',
    category: 'cinema',
    bg: '#1c1612',
    surface: '#29201a',
    surfaceAlt: '#382c23',
    text: '#f7ead9',
    textMuted: '#b59d84',
    border: '#47382d',
    accent: '#f59e0b',
    link: '#60a5fa',
    codeBg: '#140f0c',
    selection: '#4a3625',
  },
  gotham: {
    id: 'gotham',
    name: 'Gotham Noir',
    category: 'cinema',
    bg: '#15171c',
    surface: '#1e2129',
    surfaceAlt: '#282c36',
    text: '#eceff4',
    textMuted: '#8b94a6',
    border: '#353a47',
    accent: '#facc15',
    link: '#93c5fd',
    codeBg: '#0f1014',
    selection: '#343947',
  },
  ...COMMUNITY_THEMES,
};

const SAFE_HEX_RE = /^#[0-9a-f]{3,8}$/i;

function safeHex(value, fallback) {
  return typeof value === 'string' && SAFE_HEX_RE.test(value.trim()) ? value.trim() : fallback;
}

function clampNumeric(value, min, max, fallback) {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/**
 * Resolve a theme by ID, falling back to DEFAULT_THEME_ID when unknown.
 * @param {string} themeId
 * @returns {typeof THEMES[keyof typeof THEMES]}
 */
export function getTheme(themeId) {
  return typeof themeId === 'string' && Object.hasOwn(THEMES, themeId)
    ? THEMES[themeId]
    : THEMES[DEFAULT_THEME_ID];
}

/**
 * Serialize a theme and adjustment settings into CSS custom property declarations.
 * @param {typeof THEMES[keyof typeof THEMES]} theme
 * @param {{ contrast?: number, brightness?: number, mediaDim?: number, sepia?: number }} [settings]
 * @returns {string}
 */
export function themeToCssVars(theme, settings = {}) {
  const fallback = THEMES[DEFAULT_THEME_ID];
  const resolvedTheme = theme ?? fallback;
  const contrast = clampNumeric(settings.contrast, 50, 150, 100);
  const brightness = clampNumeric(settings.brightness, 50, 150, 100);
  const mediaDim = clampNumeric(settings.mediaDim, 50, 100, 90) / 100;
  const sepia = clampNumeric(settings.sepia, 0, 100, 0);

  return [
    `--midnight-bg: ${safeHex(resolvedTheme.bg, fallback.bg)};`,
    `--midnight-surface: ${safeHex(resolvedTheme.surface, fallback.surface)};`,
    `--midnight-surface-alt: ${safeHex(resolvedTheme.surfaceAlt, fallback.surfaceAlt)};`,
    `--midnight-text: ${safeHex(resolvedTheme.text, fallback.text)};`,
    `--midnight-text-muted: ${safeHex(resolvedTheme.textMuted, fallback.textMuted)};`,
    `--midnight-border: ${safeHex(resolvedTheme.border, fallback.border)};`,
    `--midnight-accent: ${safeHex(resolvedTheme.accent, fallback.accent)};`,
    `--midnight-link: ${safeHex(resolvedTheme.link, fallback.link)};`,
    `--midnight-code-bg: ${safeHex(resolvedTheme.codeBg, fallback.codeBg)};`,
    `--midnight-selection: ${safeHex(resolvedTheme.selection, fallback.selection)};`,
    `--midnight-contrast: ${contrast}%;`,
    `--midnight-brightness: ${brightness}%;`,
    `--midnight-media-dim: ${mediaDim};`,
    `--midnight-sepia: ${sepia}%;`,
  ].join('\n');
}
