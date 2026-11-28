# Midnight Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Midnight**, a zero-dependency cross-browser (Chrome & Firefox MV3) web extension that turns any light-mode website into a dark-mode experience using 7 curated color palettes, live Contrast/Brightness/Media Dim sliders, media protection, and flash-free `document_start` injection.

**Architecture:** Hybrid CSS Custom Properties + Smart Luminance Remapping. `early.js` injects root `--midnight-*` CSS variables at `document_start` to prevent white flashes; `engine.js` runs `requestAnimationFrame`-batched luminance analysis at `document_idle` with debounced `MutationObserver` updates, code-block contrast boosting, and clean teardown; `background.js` manages default settings and badge state; `popup/` provides the global toggle, 7 theme swatches, and live sliders.

**Tech Stack:** Vanilla JavaScript (ES Modules for build/tests, browser extension scripts for runtime), Vanilla CSS, Manifest V3, Node.js v18+ (`node:test`, `node:assert`, `node:fs`, `node:path`).

**Spec:** [2026-11-28-coder-dark-mode-design.md](file:///d:/ak/project/dark-reader/docs/superpowers/specs/2026-11-28-coder-dark-mode-design.md)

## Global Constraints

- **Zero Runtime Dependencies:** `package.json` must have zero `dependencies` or `devDependencies`.
- **Target Browsers:** Manifest V3 for Chrome (`background.service_worker`) and Firefox (`background.scripts` + `browser_specific_settings.gecko.id: "midnight@ak.project"`).
- **7 Exact Themes:** `dracula`, `nord`, `tokyonight`, `gruvbox`, `onedark`, `catppuccin`, `solarized`, each with keys: `id`, `name`, `bg`, `surface`, `surfaceAlt`, `text`, `textMuted`, `border`, `accent`, `link`, `codeBg`, `selection`.
- **Default Settings:** `enabled: false`, `themeId: 'dracula'`, `contrast: 100`, `brightness: 100`, `mediaDim: 90`.
- **File Ceiling:** Keep every source file under 500 lines.
- **Git Governance:** Never run `git commit` without explicit user authorization.

## Review Focus

1. **Non-standard or alpha color strings (`rgba(255, 255, 255, 0)`, `transparent`, `hsl(...)`):** `parseColor()` must return `null` cleanly for transparent/unparseable colors so transparent elements are skipped rather than treated as black (`#000000`).
2. **Dark syntax tokens on dark `codeBg`:** Dark inline-colored `<span>` tokens inside `<pre>`/`<code>` (contrast ratio `< 3.5:1` against `codeBg`) must have luminance boosted via HSL without washing out hue.
3. **Restricted browser pages (`chrome://`, `about:`, `moz-extension://`):** Popup must detect restricted URLs and display the friendly notice instead of throwing an unhandled messaging error.
4. **Dynamic SPA DOM insertions:** `MutationObserver` must debounce at 150ms and ignore Midnight's own `<style>` tags and `data-midnight-*` attribute mutations to prevent infinite observer loops.
5. **Clean teardown on toggle OFF:** Disabling Midnight must remove `midnight-early-style`, `midnight-engine-style`, all `data-midnight-*` attributes, and root `--midnight-*` inline properties.

---

### Task 1: Project Scaffolding, `.gitignore`, `package.json`, and Manifest Base

**Files:**
- Create: `.gitignore`
- Create: `package.json`
- Create: `manifest.common.json`

**Interfaces:**
- Produces: `npm test` (`node --test tests/*.test.mjs`) and `npm run build` (`node scripts/build.mjs`), plus `manifest.common.json` base schema.

- [ ] **Step 1: Create `.gitignore`**

Ignore `dist/`, `node_modules/`, `.DS_Store`, and local OS artifacts.

- [ ] **Step 2: Create `package.json`**

Configure `"type": "module"`, `"scripts": { "build": "node scripts/build.mjs", "test": "node --test tests/*.test.mjs" }`, with zero dependencies.

- [ ] **Step 3: Create `manifest.common.json`**

Define `manifest_version: 3`, `name: "Midnight"`, `version: "1.0.0"`, `description`, `permissions: ["storage", "activeTab", "scripting"]`, `host_permissions: ["<all_urls>"]`, `action` pointing to `src/popup/popup.html`, and `content_scripts` for `early.js` (`document_start`) and `engine.js` (`document_idle`).

- [ ] **Step 4: Verify JSON validity**

Run: `node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); JSON.parse(require('fs').readFileSync('manifest.common.json','utf8')); console.log('OK')"`
Expected: `OK`

---

### Task 2: Theme Registry (`src/themes.js`) + Unit Tests

**Files:**
- Create: `src/themes.js`
- Create: `tests/themes.test.mjs`

**Interfaces:**
- Produces:
  - `THEMES: Record<string, ThemePalette>`
  - `DEFAULT_THEME_ID: string` (`'dracula'`)
  - `getTheme(themeId: string): ThemePalette` (falls back to `THEMES.dracula` if unknown)
  - `themeToCssVars(theme: ThemePalette, settings?: { contrast?: number, brightness?: number, mediaDim?: number }): string`

- [ ] **Step 1: Write the failing test in `tests/themes.test.mjs`**

Assert `Object.keys(THEMES)` has all 7 theme IDs (`dracula`, `nord`, `tokyonight`, `gruvbox`, `onedark`, `catppuccin`, `solarized`), every theme has all 12 required keys with valid `#rrggbb` hex strings for color tokens, `getTheme('unknown')` returns `THEMES.dracula`, and `themeToCssVars(THEMES.dracula, { contrast: 110, brightness: 95, mediaDim: 85 })` includes `--midnight-bg: #282a36`, `--midnight-contrast: 110%`, `--midnight-brightness: 95%`, and `--midnight-media-dim: 0.85`.

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/themes.test.mjs`
Expected: FAIL (module `src/themes.js` not found)

- [ ] **Step 3: Implement `src/themes.js`**

Export `THEMES`, `DEFAULT_THEME_ID`, `getTheme`, and `themeToCssVars` using the exact palette hex values from the spec.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/themes.test.mjs`
Expected: PASS (all assertions green)

---

### Task 3: Color Parsing, Luminance & Syntax Contrast Utilities (`src/utils/color.js`) + Unit Tests

**Files:**
- Create: `src/utils/color.js`
- Create: `tests/color.test.mjs`

**Interfaces:**
- Produces:
  - `parseColor(cssColor: string): { r: number, g: number, b: number, a: number } | null`
  - `getRelativeLuminance(rgb: { r: number, g: number, b: number }): number`
  - `getContrastRatio(rgb1: { r: number, g: number, b: number }, rgb2: { r: number, g: number, b: number }): number`
  - `rgbToHsl(rgb: { r: number, g: number, b: number }): { h: number, s: number, l: number }`
  - `hslToRgb(hsl: { h: number, s: number, l: number }): { r: number, g: number, b: number }`
  - `boostContrastForDarkBg(fgColor: string, bgColor: string, minRatio?: number): string | null`

- [ ] **Step 1: Write the failing tests in `tests/color.test.mjs`**

Test:
1. `parseColor('#fff')`, `parseColor('#282a36')`, `parseColor('rgb(40, 42, 54)')`, `parseColor('rgba(255, 255, 255, 0.5)')`, and `parseColor('transparent')` / `parseColor('rgba(0, 0, 0, 0)')` returning `null` (or alpha `0` handled as transparent).
2. `getRelativeLuminance({ r: 255, g: 255, b: 255 })` ≈ `1.0`, `{ r: 0, g: 0, b: 0 }` === `0`.
3. `getContrastRatio` for black vs white === `21`.
4. `boostContrastForDarkBg('#111111', '#1e1f29', 3.5)` returns a brighter `rgb(...)` string whose contrast ratio against `#1e1f29` is `>= 3.5`.
5. `boostContrastForDarkBg('#f8f8f2', '#1e1f29', 3.5)` returns `null` (already high contrast, no adjustment needed).

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/color.test.mjs`
Expected: FAIL (module `src/utils/color.js` not found)

- [ ] **Step 3: Implement `src/utils/color.js`**

Implement WCAG 2.1 relative luminance, contrast ratio, RGB↔HSL conversion, and `boostContrastForDarkBg` (iteratively or analytically raising `l` up to `0.90` until target ratio is met).

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/color.test.mjs`
Expected: PASS

---

### Task 4: Storage Wrapper (`src/utils/storage.js`) & Background Worker (`src/background.js`)

**Files:**
- Create: `src/utils/storage.js`
- Create: `src/background.js`

**Interfaces:**
- Consumes: `DEFAULT_THEME_ID` from `src/themes.js` (or shared constant)
- Produces:
  - `DEFAULT_SETTINGS`: `{ enabled: false, themeId: 'dracula', contrast: 100, brightness: 100, mediaDim: 90 }`
  - `getSettings(): Promise<ExtensionSettings>`
  - `saveSettings(partial: Partial<ExtensionSettings>): Promise<ExtensionSettings>`
  - `resetSettings(): Promise<ExtensionSettings>`
  - `background.js` handling `onInstalled`, `storage.onChanged`, badge updates (`ON` / `OFF`), and tab broadcasts.

- [ ] **Step 1: Create `src/utils/storage.js`**

Implement cross-browser `chrome.storage.sync` with `chrome.storage.local` fallback if `sync` throws or `runtime.lastError` occurs. Note: Content scripts and popup can import or load these helpers cleanly.

- [ ] **Step 2: Create `src/background.js`**

Initialize `DEFAULT_SETTINGS` on `chrome.runtime.onInstalled`, sync badge text (`ON` with active theme accent or `#bd93f9`, `OFF` with `#555555`), and forward `SETTINGS_UPDATED` messages to active tabs when storage changes.

---

### Task 5: Early Anti-Flash Script (`src/content/early.js`) & Base Styles (`src/content/styles.css`)

**Files:**
- Create: `src/content/early.js`
- Create: `src/content/styles.css`

**Interfaces:**
- Consumes: Storage (`chrome.storage.sync` / `local`), `THEMES`
- Produces: `<style id="midnight-early-style">` injected at `document_start` into `document.documentElement` when `enabled === true`.

- [ ] **Step 1: Create `src/content/styles.css`**

Define rules for:
- `:root` fallback defaults and `html, body` base background/text/selection/scrollbar colors using `--midnight-*` variables.
- `[data-midnight-bg="surface"]` and `[data-midnight-bg="surfaceAlt"]` rules.
- `[data-midnight-text="primary"]`, `[data-midnight-text="muted"]`, and `a` link color (`var(--midnight-link)`).
- `pre, code, .highlight, .blob-wrapper` styled with `var(--midnight-code-bg)` and `var(--midnight-border)`.
- `img, video, [role="img"]` filter `brightness(var(--midnight-media-dim)) contrast(var(--midnight-contrast))`.
- `html` global filter `brightness(var(--midnight-brightness)) contrast(var(--midnight-contrast))` (carefully scoped so media isn't double-contrasted, or applied via `filter` on `html` and compensated on media).

- [ ] **Step 2: Create `src/content/early.js`**

At `document_start`, read settings from storage; if `enabled` is true, inject `<style id="midnight-early-style">` immediately with the active theme's `--midnight-*` variables and `html, body` background/color so no white flash occurs.

---

### Task 6: Smart Luminance Content Engine (`src/content/engine.js`)

**Files:**
- Create: `src/content/engine.js`

**Interfaces:**
- Consumes: `src/themes.js` (`getTheme`, `themeToCssVars`), `src/utils/color.js` (`parseColor`, `getRelativeLuminance`, `boostContrastForDarkBg`), `src/content/styles.css`
- Produces:
  - Full DOM luminance classification (`data-midnight-bg`, `data-midnight-text`, `data-midnight-code-fg`)
  - `requestAnimationFrame` batching queue
  - Debounced (150ms) `MutationObserver` ignoring Midnight's own style/attribute changes
  - Message listener for `SETTINGS_UPDATED` (instant CSS var update or clean teardown)

- [ ] **Step 1: Implement `src/content/engine.js`**

Include:
1. `applyThemeVars(settings)` — updates `--midnight-*` custom properties on `document.documentElement`.
2. `processBatch()` — processes queued elements via `requestAnimationFrame`:
   - Skips `IMG`, `VIDEO`, `CANVAS`, `SVG`, `IFRAME`, `SCRIPT`, `STYLE`.
   - For `PRE`/`CODE` descendants with non-default colors, calls `boostContrastForDarkBg(fg, theme.codeBg, 3.5)` and sets `data-midnight-code-fg` / inline color override if needed.
   - Evaluates `getComputedStyle(el).backgroundColor`: if alpha > 0 and luminance > 0.40, sets `data-midnight-bg="surface"` (or `"surfaceAlt"` if inside a surface).
   - Evaluates `getComputedStyle(el).color`: if luminance < 0.40 and on a converted/dark surface, sets `data-midnight-text="primary"` (or `"muted"` if `0.25 <= L < 0.40`).
3. `teardown()` — disconnects `MutationObserver`, removes `midnight-early-style` and `midnight-engine-style`, strips all `data-midnight-*` attributes and `--midnight-*` inline properties.

---

### Task 7: Popup UI (`src/popup/popup.html`, `popup.css`, `popup.js`)

**Files:**
- Create: `src/popup/popup.html`
- Create: `src/popup/popup.css`
- Create: `src/popup/popup.js`

**Interfaces:**
- Consumes: `THEMES`, `DEFAULT_SETTINGS`, `getSettings`, `saveSettings`, `resetSettings`
- Produces: Interactive popup with Global On/Off toggle, 7 theme swatch cards, Contrast/Brightness/Media Dim sliders with live percentage readouts, Reset button, and restricted-page banner (`chrome://`, `about:`, `chrome-extension://`, `moz-extension://`).

- [ ] **Step 1: Create `src/popup/popup.html`**

Semantic HTML5 (`<header>`, `<main>`, `<section>`, `<footer>`) with accessible labels, toggle switch (`role="switch"` / checkbox), theme grid container, 3 range inputs, and restricted-page alert banner.

- [ ] **Step 2: Create `src/popup/popup.css`**

Clean, modern dark popup UI (320px width), 44px minimum touch targets on toggle/buttons, crisp focus-visible rings, and swatch previews showing `bg`, `accent`, and `text`.

- [ ] **Step 3: Create `src/popup/popup.js`**

Load current settings on `DOMContentLoaded`, check active tab URL for restricted protocols, render 7 theme swatches, wire live `input` events on sliders and `change` on toggle to `saveSettings(...)`, and wire Reset button to `resetSettings()`.

---

### Task 8: Cross-Browser Build Script (`scripts/build.mjs`) & Test Fixture (`tests/fixture.html`)

**Files:**
- Create: `scripts/build.mjs`
- Create: `tests/fixture.html`

**Interfaces:**
- Consumes: `manifest.common.json`, `src/`
- Produces: `dist/chrome/` (MV3 `service_worker`) and `dist/firefox/` (MV3 `background.scripts` + `browser_specific_settings`).

- [ ] **Step 1: Create `scripts/build.mjs`**

Clean `dist/`, copy `src/` to `dist/chrome/src/` and `dist/firefox/src/`, and write tailored `manifest.json` for Chrome and Firefox.

- [ ] **Step 2: Create `tests/fixture.html`**

Comprehensive light-mode test page containing: white backgrounds, cards, headings, muted captions, buttons, form inputs, links, a `<pre><code>` block with dark-colored syntax spans, an `<img>`, an inline `<svg>`, and a `<video>` placeholder.

- [ ] **Step 3: Run full test suite & build**

Run: `npm test; npm run build`
Expected: All `node:test` tests PASS; `dist/chrome/manifest.json` and `dist/firefox/manifest.json` created without errors.
