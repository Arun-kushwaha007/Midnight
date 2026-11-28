# Midnight — Design Specification

**Date:** 2026-11-28  
**Status:** Approved Scope (v1.0 Dark Mode; v1.1 Planned Light Mode)  
**Target Browsers:** Google Chrome (Manifest V3), Mozilla Firefox (Manifest V3)  

---

## 1. Executive Summary & Problem Statement

Anyone browsing the web — students, readers, designers, and developers — frequently encounters websites, documentation, wikis, and dashboards that only have blinding bright white backgrounds. Existing dark-mode extensions either:
1. Apply generic gray or sepia filters that look dull or washed out.
2. Require manual per-site CSS rules.
3. Break or invert syntax-highlighted code blocks (`<pre>`, `<code>`), rendering technical pages unreadable.
4. Cause glaring "white flashes" on page load due to late script execution.

**Midnight** is a zero-dependency, lightweight web extension for Chrome and Firefox built for everyone. It turns any light-mode website into a cohesive, eye-friendly dark experience using 7 curated color palettes (Dracula, Nord, Tokyo Night, Gruvbox Dark, One Dark, Catppuccin Mocha, Solarized Dark), live Contrast/Brightness/Media Dim sliders, media protection, code-block preservation, and `document_start` injection to stop white flashes.

> **Roadmap Note:** v1.0 focuses exclusively on delivering a rock-solid Light $\to$ Dark Mode experience. v1.1 will introduce an optional Light Mode (Dark $\to$ Light) with paired light palettes for outdoor/daylight reading and accessibility.

---

## 2. Supported Platforms & Requirements

### 2.1 Browser Compatibility (Manifest V3)
- **Google Chrome / Chromium Browsers:** Chrome 102+
  - Manifest V3 with `background.service_worker`.
  - Content scripts injected at `document_start` and `document_idle`.
  - Permissions: `storage`, `activeTab`, `scripting`, `<all_urls>` (host permission).
- **Mozilla Firefox:** Firefox 109+
  - Manifest V3 with `background.scripts` (MV3 event pages) and `browser_specific_settings.gecko.id: "midnight@ak.project"`.
  - Matching permission model with vendor-neutral `chrome.*` / `browser.*` adapter.

### 2.2 Functional Requirements
1. **Global On/Off Toggle:** Simple, immediate toggle affecting all browser tabs. When disabled, all injected styles and DOM modifications are cleanly removed.
2. **7 Curated Palettes:**
   - Dracula
   - Nord
   - Tokyo Night
   - Gruvbox Dark
   - One Dark
   - Catppuccin Mocha
   - Solarized Dark
3. **Live Adjustments:**
   - **Contrast:** Slider range 50% to 150% (Default: 100%).
   - **Brightness:** Slider range 50% to 150% (Default: 100%).
   - **Media Dim:** Slider range 50% to 100% (Default: 90% brightness filter for bright images/videos).
   - **Reset:** Restores sliders to default values (100% / 100% / 90%).
4. **Code & Syntax Protection:**
   - `<pre>` and `<code>` blocks are styled with the palette's dedicated code background and border.
   - Syntax-highlighted spans inside code blocks have their relative luminance evaluated to ensure a minimum contrast ratio against the dark background without stripping token colors.
5. **Flash-Free Loading (`document_start`):**
   - Base CSS variables and immediate dark background applied to `html` and `body` before DOM tree parsing finishes.
6. **Zero Dependencies:**
   - Pure vanilla JavaScript and CSS.
   - Built-in Node.js (`node:test`, `node:assert`, `node:fs`, `node:path`) for testing and building.

---

## 3. Theme Palettes Specification

All themes define standard token keys used by the CSS engine and popup swatches:

| Token Key | Description | Usage |
|---|---|---|
| `bg` | Primary background | Root page background, body, main viewport |
| `surface` | Card / Section background | Panels, cards, headers, sidebars, modals |
| `surfaceAlt` | Elevated surface | Tooltips, dropdown menus, hover states |
| `text` | Primary foreground text | Headings, body copy, active labels |
| `textMuted` | Secondary text | Captions, timestamps, disabled items, subheaders |
| `border` | Primary border color | Dividers, card borders, table cell outlines |
| `accent` | Brand / Accent highlight | Active states, primary buttons, focus rings |
| `link` | Hyperlink color | Text anchors, interactive breadcrumbs |
| `codeBg` | Dedicated code block bg | `<pre>`, `<code>`, `.highlight`, `.blob-wrapper` |
| `selection` | Text selection background | `::selection` background |

### 3.1 Color Definitions

```javascript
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
    selection: '#44475a'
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
    selection: '#434c5e'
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
    selection: '#283457'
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
    selection: '#504945'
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
    selection: '#3e4451'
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
    selection: '#45475a'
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
    selection: '#073642'
  }
};
```

---

## 4. Architecture & Component Design

```
+--------------------------------------------------------------+
|                        Browser Engine                        |
|                                                              |
|   +--------------------+             +-------------------+   |
|   | src/content/       |  Injected   | Web Page          |   |
|   | early.js           | ----------> | HTML / DOM        |   |
|   | (document_start)   |             | (Prevents Flash)  |   |
|   +--------------------+             +-------------------+   |
|                                                |             |
|   +--------------------+             +-------------------+   |
|   | src/content/       |  Analyzes & | Elements & Styles |   |
|   | engine.js          | ----------> | - CSS Variables   |   |
|   | (document_idle)    |             | - Code Preserved  |   |
|   +--------------------+             | - Media Dimmed    |   |
|             ^                        +-------------------+   |
|             | Messaging (Updates & Toggle)                   |
|             v                                                |
|   +--------------------+   Storage   +-------------------+   |
|   | src/background.js  | <---------> | chrome.storage    |   |
|   | (Service Worker /  |             | (Sync + Fallback) |   |
|   |  Background Page)  |             +-------------------+   |
|   +--------------------+                       ^             |
|             ^                                  |             |
|             | Messaging / Updates              | Read/Write  |
|             v                                  v             |
|   +------------------------------------------------------+   |
|   | src/popup/ (popup.html, popup.js, popup.css)         |   |
|   | - Global Toggle (ON/OFF)                             |   |
|   | - 7 Theme Swatches                                   |   |
|   | - Contrast, Brightness, Media Dim Sliders            |   |
|   | - Reset Button                                       |   |
|   +------------------------------------------------------+   |
+--------------------------------------------------------------+
```

### 4.1 Storage & State Model
Settings are stored in `chrome.storage.sync` with automatic fallback to `chrome.storage.local` if sync quota or availability fails.

```typescript
interface ExtensionSettings {
  enabled: boolean;          // Default: false
  themeId: string;           // Default: 'dracula'
  contrast: number;          // Default: 100 (range: 50 - 150)
  brightness: number;        // Default: 100 (range: 50 - 150)
  mediaDim: number;          // Default: 90 (range: 50 - 100)
}
```

### 4.2 Early Inversion (`src/content/early.js`)
- Runs at `run_at: "document_start"`.
- Reads stored settings immediately and injects `<style id="midnight-early-style">` containing:
  - Dark root background matching the active theme's `bg` color.
  - CSS custom properties: `--midnight-bg`, `--midnight-surface`, `--midnight-surface-alt`, `--midnight-text`, `--midnight-text-muted`, `--midnight-border`, `--midnight-accent`, `--midnight-link`, `--midnight-code-bg`, `--midnight-selection`, `--midnight-contrast`, `--midnight-brightness`, `--midnight-media-dim`.
  - `html, body { background-color: var(--midnight-bg) !important; color: var(--midnight-text) !important; }`
- Eliminates the white flash while the page loads.

### 4.3 Content Engine (`src/content/engine.js`)
The content engine runs at `document_idle`.

1. **Relative Luminance (WCAG 2.1):**
   $$L = 0.2126 \times R_{\text{lin}} + 0.7152 \times G_{\text{lin}} + 0.0722 \times B_{\text{lin}}$$
   where $C_{\text{lin}} = C/12.92$ if $C \le 0.04045$, else $((C + 0.055) / 1.055)^{2.4}$.
2. **Background Classification:**
   - Transparent backgrounds inherit parent styling.
   - Light backgrounds ($L > 0.40$) are marked `data-midnight-bg="surface"` or `data-midnight-bg="surfaceAlt"` based on nesting.
   - Already-dark backgrounds ($L \le 0.25$) are left untouched.
3. **Text Classification:**
   - Dark text ($L < 0.40$) on converted surfaces is mapped to `var(--midnight-text)` or `var(--midnight-text-muted)`.
   - Already-light text ($L \ge 0.50$) is preserved.
4. **Code Block Protection (`<pre>`, `<code>`):**
   - Assigned `background-color: var(--midnight-code-bg) !important; border-color: var(--midnight-border) !important;`.
   - Syntax-highlighted children (`<span>` with inline or class colors): if contrast ratio against `var(--midnight-code-bg)` is $< 3.5:1$, lightness is boosted via HSL while preserving hue and saturation.
5. **Media Preservation:**
   - `<img>`, `<video>`, `<canvas>`, `<svg>`, `[role="img"]`, `<iframe>` are excluded from color inversion.
   - `img, video, [role="img"]` use `filter: brightness(var(--midnight-media-dim)) contrast(var(--midnight-contrast)) !important;`.
6. **Performance & Mutation Batching:**
   - DOM traversal batched via `requestAnimationFrame`.
   - `MutationObserver` debounced at 150ms for dynamic SPAs.
   - Slider/theme changes update root CSS custom properties instantly with zero DOM re-traversal.
7. **Clean Teardown:**
   - When toggled OFF, removes `midnight-early-style`, `midnight-engine-style`, all `data-midnight-*` attributes, and root inline `--midnight-*` properties.

### 4.4 Popup Interface (`src/popup/`)
- Compact, accessible UI:
  - Header with **Midnight** title, version, and primary On/Off toggle switch.
  - Theme picker: 7 swatches showing preview of background, accent, and text colors.
  - Sliders: Contrast (50–150%), Brightness (50–150%), Media Dim (50–100%), with live numeric percentage badges.
  - Footer with **Reset** button.
  - Restricted page notice on `chrome://`, `about:`, `chrome-extension://`, `moz-extension://`.

### 4.5 Background Service Worker (`src/background.js`)
- Initializes default storage values on `runtime.onInstalled`.
- Updates browser action badge: `ON` (accent color) when enabled, `OFF` (muted) when disabled.
- Broadcasts settings updates to active tabs.

---

## 5. File & Directory Layout

```
dark-reader/
├── manifest.common.json          # Shared MV3 manifest fields
├── package.json                  # Scripts and test runner config (zero dependencies)
├── scripts/
│   └── build.mjs                 # Build script for Chrome and Firefox distributions
├── src/
│   ├── background.js             # Extension background service worker / script
│   ├── themes.js                 # Theme palette registry and definitions
│   ├── utils/
│   │   ├── color.js              # Hex/RGB parsing, relative luminance, HSL adjustments
│   │   └── storage.js            # Storage sync/local wrapper
│   ├── content/
│   │   ├── early.js              # document_start anti-flash injection
│   │   ├── engine.js             # Luminance analysis, code protection, media rules
│   │   └── styles.css            # Base stylesheet injected by engine
│   └── popup/
│       ├── popup.html            # Extension popup layout
│       ├── popup.css             # Styling for popup UI
│       └── popup.js              # Popup event listeners, live updates, swatch selection
├── tests/
│   ├── color.test.mjs            # Unit tests for color parsing, luminance, contrast ratio
│   ├── themes.test.mjs           # Unit tests validating all 7 theme palettes
│   └── fixture.html              # HTML fixture with light pages, tables, syntax code, images
├── docs/
│   └── superpowers/
│       ├── specs/
│       │   └── 2026-11-28-coder-dark-mode-design.md
│       └── plans/
│           └── 2026-11-28-midnight-implementation.md
└── dist/                         # Generated outputs (gitignored)
    ├── chrome/
    └── firefox/
```

---

## 6. Build & Packaging Strategy

- `node scripts/build.mjs` reads `manifest.common.json`:
  - `dist/chrome/manifest.json` with `background.service_worker`.
  - `dist/firefox/manifest.json` with `background.scripts` and `browser_specific_settings.gecko.id: "midnight@ak.project"`.
- Copies `src/` into both `dist/chrome/` and `dist/firefox/`.
- Zero npm dependencies; uses Node.js built-ins only.

---

## 7. Testing Strategy

1. **Automated Unit Tests (`node --test tests/*.test.mjs`):**
   - Color parser (`#rgb`, `#rrggbb`, `rgb()`, `rgba()`).
   - Relative luminance and contrast ratio calculations.
   - Syntax token luminance booster against dark code backgrounds.
   - Theme registry validation for all 7 palettes.
2. **Manual Visual Fixture (`tests/fixture.html`):**
   - Light backgrounds, typography, buttons, forms, syntax-highlighted `<pre><code>`, images, SVGs, and videos.
   - Verified in both Chrome (`dist/chrome`) and Firefox (`dist/firefox`).
