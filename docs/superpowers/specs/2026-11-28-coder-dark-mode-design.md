# Coder Dark Mode (Dark Reader for Developers) — Design Specification

**Date:** 2026-11-28  
**Status:** In Review  
**Target Browsers:** Google Chrome (Manifest V3), Mozilla Firefox (Manifest V3)  

---

## 1. Executive Summary & Problem Statement

Developers frequently encounter documentation, wikis, blogs, legacy enterprise dashboards, and technical reference sites that lack native dark mode. Existing dark-mode extensions either:
1. Apply generic sepia or high-contrast inverted gray tones that clash with modern developer tool aesthetic (Dark Reader).
2. Require manual site-by-site CSS authorship and maintenance (Stylus).
3. Invert or destroy syntax-highlighted code blocks (`<pre>`, `<code>`), rendering technical documentation unreadable.
4. Cause jarring "white flashes" on navigation due to late DOM content script execution or heavy runtime CSS AST fetching.

**Coder Dark Mode** is a zero-dependency, high-performance web extension for Chrome and Firefox. It transforms any light-mode website into a cohesive dark experience using 7 iconic coder editor palettes (Dracula, Nord, Tokyo Night, Gruvbox Dark, One Dark, Catppuccin Mocha, Solarized Dark), dev-aware code block handling, media protection, live slider adjustments, and instantaneous `document_start` injection to eliminate white flashes.

---

## 2. Supported Platforms & Requirements

### 2.1 Browser Compatibility (Manifest V3)
- **Google Chrome / Chromium Browsers:** Chrome 102+
  - Manifest V3 with `background.service_worker`.
  - Content scripts injected at `document_start` and `document_idle`.
  - Permissions: `storage`, `activeTab`, `scripting`, `<all_urls>` (host permission).
- **Mozilla Firefox:** Firefox 109+
  - Manifest V3 with `background.scripts` (MV3 event pages) and `browser_specific_settings.gecko.id`.
  - Matching permission model with vendor-neutral `chrome.*` / `browser.*` polyfill/adapter.

### 2.2 Functional Requirements
1. **Global On/Off Toggle:** Simple, immediate toggle affecting all browser tabs. When disabled, all injected styles and DOM modifications are cleanly removed.
2. **7 Curated Coder Palettes:**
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
   - **Media Dim:** Slider range 50% to 100% (Default: 90% opacity/brightness filter for bright images/videos).
   - **Reset:** Restores sliders to default values (100% / 100% / 90%).
4. **Dev-Aware Code Protection:**
   - `<pre>` and `<code>` blocks are styled with the palette's dedicated code background and border.
   - Syntax-highlighted spans inside code blocks (identified by non-default inline colors or classes) have their relative luminance evaluated to ensure minimum contrast ratio (4.5:1) against the dark theme background without stripping token colors.
5. **Flash-Free Loading (`document_start`):**
   - Base CSS variables and immediate dark background applied to `html` and `body` before DOM tree parsing finishes.
6. **Zero Dependencies:**
   - Pure vanilla JavaScript (ES modules for build, standalone scripts for extension runtime).
   - Pure CSS for popup and injected styling.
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
- Reads cached settings synchronously from an inline dataset attribute if pre-injected, or reads from storage immediately.
- Injects a `<style id="cdm-early-style">` containing:
  - Dark root background matching the active theme's `bg` color.
  - CSS custom properties:
    ```css
    :root {
      --cdm-bg: #282a36;
      --cdm-surface: #343746;
      --cdm-surface-alt: #44475a;
      --cdm-text: #f8f8f2;
      --cdm-text-muted: #6272a4;
      --cdm-border: #44475a;
      --cdm-accent: #bd93f9;
      --cdm-link: #8be9fd;
      --cdm-code-bg: #1e1f29;
      --cdm-selection: #44475a;
      --cdm-contrast: 100%;
      --cdm-brightness: 100%;
      --cdm-media-dim: 0.9;
    }
    html, body {
      background-color: var(--cdm-bg) !important;
      color: var(--cdm-text) !important;
    }
    ```
- Result: Eliminates the glaring white flash as the page connects and streams HTML.

### 4.3 Content Engine (`src/content/engine.js`)
The content engine runs at `document_idle` (and also processes any DOM populated during streaming).

#### A. Smart Luminance Remapping Algorithm
1. Compute relative luminance according to WCAG 2.1:
   $$L = 0.2126 \times R_{\text{lin}} + 0.7152 \times G_{\text{lin}} + 0.0722 \times B_{\text{lin}}$$
   where $C_{\text{lin}} = C/12.92$ if $C \le 0.04045$, else $((C + 0.055) / 1.055)^{2.4}$.
2. **Background Classification:**
   - Elements with transparent background inherit parent classification.
   - Elements with background luminance $L > 0.40$ (light backgrounds) are classed as `data-cdm-bg="surface"` or `data-cdm-bg="surfaceAlt"` depending on nesting depth.
   - Elements that are already dark ($L \le 0.25$) are left untouched or normalized slightly to prevent double-inversion.
3. **Text Classification:**
   - Dark text ($L < 0.40$) on converted surfaces is remapped to `var(--cdm-text)` or `var(--cdm-text-muted)`.
   - Text already light ($L \ge 0.50$) is preserved.
4. **Dev-Aware `<pre>` / `<code>` Handling:**
   - `<pre>`, `<code>`, `.highlight`, and syntax-highlighter containers are assigned `background-color: var(--cdm-code-bg) !important; border-color: var(--cdm-border) !important;`.
   - Syntax-highlighted children (`<span>` with specific classes or inline colors):
     - Compute the contrast ratio between child text color and `var(--cdm-code-bg)`:
       $$\text{Ratio} = \frac{L_1 + 0.05}{L_2 + 0.05}$$
     - If ratio $< 3.5:1$ (too dark against the new dark background), the text color's luminance is scaled up while maintaining hue and saturation using HSL conversion ($L_{\text{new}} = \max(L, 0.65)$).
     - Original syntax distinction is preserved without washing out token highlights.
5. **Media & Canvas Preservation:**
   - `<img>`, `<video>`, `<canvas>`, `svg`, `[role="img"]`, `iframe` are excluded from color inversion.
   - Applied CSS filter rule:
     ```css
     img, video, [role="img"] {
       filter: brightness(var(--cdm-media-dim)) contrast(var(--cdm-contrast)) !important;
     }
     ```
   - Avoids negative filter inversion that ruins photo fidelity.
6. **Performance & Mutation Batching:**
   - DOM traversals are queued and processed in batches using `requestAnimationFrame`.
   - Dynamic content (SPAs, infinite scrolls) observed via `MutationObserver` debounced at 150ms.
   - When sliders change, only root CSS custom properties (`--cdm-contrast`, `--cdm-brightness`, `--cdm-media-dim`, `--cdm-bg`, etc.) are updated via `document.documentElement.style.setProperty(...)`. This takes 0ms DOM re-traversal and updates all elements instantly via CSS cascade.
7. **Clean Teardown:**
   - When toggled off, `cdm-early-style`, `cdm-engine-style`, all `data-cdm-*` attributes, and root inline custom properties are removed, restoring 100% original page styles.

### 4.4 Popup Interface (`src/popup/`)
- Compact, developer-centric UI:
  - Header with extension logo/title, version, and primary On/Off toggle switch.
  - Theme picker: 7 swatches showing preview of background, accent, and text colors. Selecting a swatch immediately saves and applies the theme.
  - Sliders section:
    - **Contrast:** 50% to 150% (step 1%).
    - **Brightness:** 50% to 150% (step 1%).
    - **Media Dim:** 50% to 100% (step 1%).
    - Live numeric percentage badges next to each slider.
  - Footer with **Reset Defaults** button.
  - Disabled/Restricted Page notice: When opened on internal pages (`chrome://`, `about:`, `chrome-extension://`), displays a friendly banner: "Coder Dark Mode cannot run on internal browser pages".

### 4.5 Background Service Worker (`src/background.js`)
- Initializes default storage values on `runtime.onInstalled`.
- Manages browser action badge:
  - Enabled: Badge text `ON` with accent background color.
  - Disabled: Badge text empty or `OFF`.
- Broadcasts storage change events to all active tabs.

---

## 5. File & Directory Layout

```
dark-reader/
├── manifest.common.json          # Shared manifest fields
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
│       ├── popup.css             # Developer styling for popup UI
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
└── dist/                         # Generated outputs (gitignored)
    ├── chrome/
    └── firefox/
```

---

## 6. Build & Packaging Strategy

- A single Node.js script: `node scripts/build.mjs`.
- Reads `manifest.common.json`:
  - For Chrome: Outputs `dist/chrome/manifest.json` with `background.service_worker`.
  - For Firefox: Outputs `dist/firefox/manifest.json` with `background.scripts`, `browser_specific_settings.gecko.id: "coder-dark-mode@ak.project"`.
- Copies all shared assets (`src/`) into both destination directories.
- Zero npm package dependencies: relies entirely on Node.js v18+ built-ins (`node:fs`, `node:path`).

---

## 7. Testing Strategy

1. **Automated Unit Tests (`node --test tests/*.test.mjs`):**
   - Color parser: converts `#rgb`, `#rrggbb`, `rgb()`, `rgba()` to normalized numerical RGB.
   - Luminance calculator: matches WCAG 2.1 formulas within $10^{-4}$ tolerance.
   - Contrast ratio: calculates $(L_1 + 0.05) / (L_2 + 0.05)$ correctly.
   - Syntax token lum booster: dark colors elevated to $\ge 4.5:1$ against theme code background, bright colors left unchanged.
   - Theme schema validation: all 7 themes contain required tokens, valid hex codes, and non-empty display names.
2. **Manual Visual Fixture (`tests/fixture.html`):**
   - Test harness containing:
     - Pure white card and background (`#ffffff`).
     - Standard typography (`<h1>` through `<p>`).
     - Dark-colored buttons and light-colored buttons.
     - Form controls (`<input>`, `<select>`, `<textarea>`).
     - Embedded `<pre><code>` with simulated syntax highlighting spans (keywords, strings, comments, functions).
     - Images, SVGs, and videos with varied brightness.
   - Loaded into Chrome and Firefox to verify instant anti-flash rendering, live slider adjustments, theme switching, and clean teardown.

---

## 8. Success Criteria & Verification Checklist

- [ ] Chrome and Firefox builds generate cleanly without errors (`npm run build`).
- [ ] All unit tests pass with 100% green status (`npm test`).
- [ ] Loading unpacked extension in Chrome (`dist/chrome`) and Firefox (`dist/firefox`) succeeds with no manifest warnings.
- [ ] Toggling extension ON turns `tests/fixture.html` into the selected dark theme.
- [ ] Code snippets maintain clear syntax colors and do not become illegible black-on-dark.
- [ ] Adjusting Contrast, Brightness, and Media Dim sliders updates the page in real-time.
- [ ] Clicking Reset restores sliders to 100% / 100% / 90%.
- [ ] Reloading the page does not cause a white flash.
- [ ] Toggling extension OFF cleanly restores 100% of original light-mode styles without residual artifacts.
