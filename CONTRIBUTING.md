# Contributing to Midnight

Thank you for your interest in contributing to **Midnight**! Whether you are a student making your first open-source PR or an experienced extension developer, you are very welcome here.

---

## Project Philosophy

- **Zero Runtime Dependencies**: Pure Vanilla JavaScript (ES Modules) and Vanilla CSS only. Build, test, and packaging scripts use Node.js v18+ built-ins (`node:fs`, `node:path`, `node:test`, `node:assert`, `node:zlib`).
- **Privacy-First**: Zero telemetry, zero external network requests, and zero tracking.
- **Clean & Focused Files**: Keep every JS, CSS, and HTML file concise and under **500 lines**.
- **Clean Teardown**: Turning Midnight OFF must remove injected `<style>` tags, `data-midnight-*` attributes, and root `--midnight-*` CSS variables cleanly.

---

## Getting Started

1. **Fork & Clone** the repository:
   ```bash
   git clone https://github.com/<your-username>/Midnight.git
   cd Midnight
   ```
2. **Verify Tests & Build** (requires Node.js v18+):
   ```bash
   npm test
   npm run build
   ```
3. **Load Unpacked in Your Browser**:
   - **Chrome / Edge / Brave / Arc**: Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `dist/chrome/`.
   - **Firefox**: Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select `dist/firefox/manifest.json`.

---

## Project Structure

```text
├── manifest.common.json     # Shared Manifest V3 configuration
├── scripts/
│   ├── build.mjs            # Builds dist/chrome/ and dist/firefox/
│   └── package.mjs          # Creates store-ready .zip archives
├── src/
│   ├── background.js        # Badge state, keyboard shortcuts & settings sync
│   ├── themes.js            # 32 curated color palettes & CSS token mapper
│   ├── content/
│   │   ├── adapt.js         # Surface, border, filter & mutation helpers
│   │   ├── companion.js     # Interactive anime companion Shadow DOM UI
│   │   ├── dom-helpers.js   # Classification, dark-site detection & teardown
│   │   ├── early.js         # document_start anti-flash token injection
│   │   ├── engine.js        # Observer loop, Shadow DOM & lifecycle controller
│   │   └── styles.css       # Core injected dark-mode & print/a11y styles
│   ├── popup/               # Extension popup UI (popup.html/css/js, helpers, persistence)
│   ├── utils/
│   │   ├── audio.js         # Companion voice & chime playback helper
│   │   ├── buddies.js       # Companion registry & quote metadata
│   │   ├── color.js         # CSS Color 4 parsing, WCAG luminance & contrast math
│   │   ├── frame-utils.js   # Lightweight frame/domain helpers shared with early.js
│   │   ├── storage.js       # chrome.storage.sync / local wrapper & validation
│   │   └── themes-community.js # Community-contributed palettes
│   └── assets/              # Bundled icons, stickers & short voice clips
└── tests/                   # Node.js built-in unit tests & visual fixture.html
```

---

## Common Ways to Contribute

### 1. Add a New Color Palette
1. Open [src/themes.js](src/themes.js) and add your theme entry under `THEMES` with a valid category (`coder`, `anime`, `cute`, or `cinema`) and 6-digit hex color tokens.
2. Update [tests/themes.test.mjs](tests/themes.test.mjs) to cover the new theme ID and count.
3. Run `npm test` and `npm run build` to verify.

### 2. Fix a Website Contrast or Layout Edge Case
1. Test the target site with `dist/chrome/` loaded unpacked.
2. Make minimal, targeted CSS or engine adjustments in `src/content/styles.css` or `src/content/engine.js` without breaking media (`<img>`, `<video>`, `<svg>`) or code blocks (`<pre>`, `<code>`).

### 3. Improve Accessibility or Tests
- Popup UI must stay semantic and keyboard-accessible (visible focus rings, proper `<label>` / `aria-*` attributes).
- Add unit tests in `tests/*.test.mjs` using `node:test` and `node:assert/strict`.

---

## Submitting a Pull Request

1. Create a descriptive branch (`feat/catppuccin-latte` or `fix/code-block-contrast`).
2. Run `npm test` and `npm run build` — ensure all tests pass with zero warnings.
3. Keep your PR focused and include a short description (plus before/after screenshots for UI or theme changes).
