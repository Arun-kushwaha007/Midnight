# Learning Guide — How Midnight Works

Welcome! **Midnight** is designed not just as a daily-driver dark mode extension, but also as a clean, dependency-free codebase for **students and new open-source contributors** in the GitHub Education community to read, modify, and learn from.

---

## 1. Architecture Overview (Manifest V3)

Browser extensions run across three isolated contexts that communicate via `chrome.storage` and `runtime` / `tabs` messaging:

1. **Background Script (`src/background.js`)**
   - Listens for install, startup, and storage changes.
   - Updates the toolbar badge (`ON` / `OFF` + theme accent color) and broadcasts `SETTINGS_UPDATED` to open tabs.
2. **Popup UI (`src/popup/popup.html`, `popup.css`, `popup.js`)**
   - Opens when you click the toolbar icon.
   - Lets you toggle Midnight globally or per-site, pick a palette, tune sliders, and preview changes live.
3. **Content Scripts (`src/content/early.js` & `src/content/engine.js`)**
   - Run directly inside web pages so Midnight can restyle bright websites and inject the optional companion.

---

## 2. Key Engineering Concepts You Can Learn Here

### A. Preventing the "White Flash" (`document_start` vs `document_idle`)
If an extension waits until a page finishes loading before applying dark styles, users see a harsh white flash. Midnight solves this in two stages:
- **Stage 1 (`src/content/early.js`, `run_at: "document_start"`)**: Runs *before* the `<body>` renders, injecting `--midnight-*` CSS custom properties and a base dark surface onto `<html>`.
- **Stage 2 (`src/content/engine.js`, `run_at: "document_idle"`)**: Runs once the DOM is ready to inspect elements, boost low-contrast text, protect code blocks, and attach a `MutationObserver` for single-page apps (SPAs).

### B. WCAG Luminance & Contrast Math (`src/utils/color.js`)
Instead of blindly inverting all colors (which ruins photos and syntax highlighting), `src/utils/color.js` implements:
- Hex / `rgb()` / `rgba()` parsing
- **Relative luminance** and **WCAG contrast ratio** formulas
- **HSL color adjustments** (`boostContrastForDarkBg`) to brighten unreadable dark text against dark surfaces while leaving media intact.

### C. Zero-Dependency Build & Test Tooling (`scripts/` & `tests/`)
Most modern web projects pull hundreds of megabytes into `node_modules/`. Midnight intentionally uses **zero runtime or build dependencies**, relying strictly on Node.js built-ins:
- `scripts/build.mjs`: Bundles ES modules into standalone IIFE scripts for `dist/chrome/` and `dist/firefox/`.
- `scripts/package.mjs`: Implements a pure-Node DEFLATE `.zip` generator using `node:zlib` and CRC-32.
- `tests/*.test.mjs`: Runs fast unit tests via Node's native `node:test` runner (`npm test`).

---

## 3. Beginner-Friendly Ideas to Practice With

If you're exploring the codebase for the first time, try one of these hands-on exercises:
- **Build your own theme**: Add a custom palette in `src/themes.js` and verify its contrast tokens pass `tests/themes.test.mjs`.
- **Write a unit test**: Add edge-case color strings (e.g., `rgba` with decimal alpha) to `tests/color.test.mjs`.
- **Inspect DOM teardown**: Toggle Midnight ON and OFF on a site in DevTools and watch how `teardown()` in `src/content/engine.js` cleans up every attribute and CSS variable.

---

Ready to make your first contribution? Check out [CONTRIBUTING.md](CONTRIBUTING.md)!
