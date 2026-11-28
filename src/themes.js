export const DEFAULT_THEME_ID = 'dracula';

export const THEMES = {
  dracula: {
    id: 'dracula',
    name: 'Dracula',
    bg: '#282a36',
    surface: '#343746',
    surfaceAlt: '#44475a',
    text: '#f8f8f2',
    textMuted: '#6272a4',
    border: '#44475a',
    accent: '#bd93f9',
    link: '#8be9fd',
    codeBg: '#1e1f29',
    selection: '#44475a',
  },
  nord: {
    id: 'nord',
    name: 'Nord',
    bg: '#2e3440',
    surface: '#3b4252',
    surfaceAlt: '#434c5e',
    text: '#eceff4',
    textMuted: '#d8dee9',
    border: '#4c566a',
    accent: '#88c0d0',
    link: '#81a1c1',
    codeBg: '#242933',
    selection: '#434c5e',
  },
  tokyonight: {
    id: 'tokyonight',
    name: 'Tokyo Night',
    bg: '#1a1b26',
    surface: '#24283b',
    surfaceAlt: '#2f3549',
    text: '#c0caf5',
    textMuted: '#565f89',
    border: '#292e42',
    accent: '#7aa2f7',
    link: '#7dcfff',
    codeBg: '#16161e',
    selection: '#283457',
  },
  gruvbox: {
    id: 'gruvbox',
    name: 'Gruvbox Dark',
    bg: '#282828',
    surface: '#3c3836',
    surfaceAlt: '#504945',
    text: '#ebdbb2',
    textMuted: '#a89984',
    border: '#504945',
    accent: '#fe8019',
    link: '#83a598',
    codeBg: '#1d2021',
    selection: '#504945',
  },
  onedark: {
    id: 'onedark',
    name: 'One Dark',
    bg: '#21252b',
    surface: '#282c34',
    surfaceAlt: '#2c313a',
    text: '#abb2bf',
    textMuted: '#5c6370',
    border: '#3e4451',
    accent: '#61afef',
    link: '#98c379',
    codeBg: '#1e2227',
    selection: '#3e4451',
  },
  catppuccin: {
    id: 'catppuccin',
    name: 'Catppuccin Mocha',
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
    bg: '#002b36',
    surface: '#073642',
    surfaceAlt: '#094352',
    text: '#839496',
    textMuted: '#586e75',
    border: '#073642',
    accent: '#b58900',
    link: '#268bd2',
    codeBg: '#00212b',
    selection: '#073642',
  },
};

/**
 * Resolve a theme by ID, falling back to DEFAULT_THEME_ID when unknown.
 * @param {string} themeId
 * @returns {typeof THEMES[keyof typeof THEMES]}
 */
export function getTheme(themeId) {
  return THEMES[themeId] ?? THEMES[DEFAULT_THEME_ID];
}

/**
 * Serialize a theme and adjustment settings into CSS custom property declarations.
 * @param {typeof THEMES[keyof typeof THEMES]} theme
 * @param {{ contrast?: number, brightness?: number, mediaDim?: number }} [settings]
 * @returns {string}
 */
export function themeToCssVars(theme, settings = {}) {
  const resolvedTheme = theme ?? THEMES[DEFAULT_THEME_ID];
  const contrast = settings.contrast ?? 100;
  const brightness = settings.brightness ?? 100;
  const mediaDim = (settings.mediaDim ?? 90) / 100;

  return [
    `--midnight-bg: ${resolvedTheme.bg};`,
    `--midnight-surface: ${resolvedTheme.surface};`,
    `--midnight-surface-alt: ${resolvedTheme.surfaceAlt};`,
    `--midnight-text: ${resolvedTheme.text};`,
    `--midnight-text-muted: ${resolvedTheme.textMuted};`,
    `--midnight-border: ${resolvedTheme.border};`,
    `--midnight-accent: ${resolvedTheme.accent};`,
    `--midnight-link: ${resolvedTheme.link};`,
    `--midnight-code-bg: ${resolvedTheme.codeBg};`,
    `--midnight-selection: ${resolvedTheme.selection};`,
    `--midnight-contrast: ${contrast}%;`,
    `--midnight-brightness: ${brightness}%;`,
    `--midnight-media-dim: ${mediaDim};`,
  ].join('\n');
}
