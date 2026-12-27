# 🌙 Midnight

[![Install on Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install%20Midnight-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/midnight/booodjooppajdlcgapceolifibbmdalk)
[![License: MIT](https://img.shields.io/badge/License-MIT-purple?style=for-the-badge)](LICENSE)

**Turn any blinding light-mode website into a calm, aesthetic dark-mode experience.**

Midnight is a zero-dependency, privacy-first **Manifest V3** browser extension for **Chrome**, **Edge**, **Brave**, **Arc**, and **Firefox**. Built with pure Vanilla JavaScript and CSS (`~0.64 MB` total bundle), it injects root theme variables at `document_start` to prevent white flashes while preserving images, videos, SVGs, and code block legibility.

---

## 📸 Screenshots

![Midnight Popup & Spy x Family Theme](.github/screenshots/screenshot-1-popup.png)

| Nord Theme (Before / After) | Anime Companion (Before / After) |
| :---: | :---: |
| ![Nord Before After](.github/screenshots/screenshot-2-nord-split.png) | ![Miku Before After](.github/screenshots/screenshot-3-miku-split.png) |

---

## ✨ Features

- **32 Curated Palettes across 4 Categories**:
  - **Coder (10)**: *Dracula*, *Nord*, *Tokyo Night*, *Gruvbox Dark*, *One Dark*, *Catppuccin Mocha*, *Solarized Dark*, *Rosé Pine*, *Omni*, *Everforest*
  - **Anime (14)**: *Demon Slayer*, *Jujutsu Kaisen*, *Spy × Family*, *Chainsaw Man*, *Studio Ghibli*, *Re:Zero Rem*, *Zero Two*, *Megumin*, *Dragon Maid Kanna*, *Bunny Senpai Mai*, *Hatsune Miku*, *Evangelion Rei*, *SAO Asuna*, *Kill la Kill Ryuko*
  - **Cute (4)**: *Sakura Milk*, *Matcha Night*, *Berry Choco*, *Sleepy Cloud*
  - **Cinema (4)**: *The Matrix*, *Blade Runner*, *Arrakis*, *Gotham Noir*
- **Flash-Free & Code-Aware Engine**: Injects CSS custom properties at `document_start`, keeps `<pre>` / `<code>` readable via contrast boosting, and avoids distorting media.
- **Tactile Fine-Tuning Sliders**: Live *Contrast*, *Brightness*, and *Media Dim* adjustments with instant preview inside the popup.
- **Interactive On-Screen Companions**: Draggable transparent anime sticker companions with viewport-clamped Japanese/English speech bubbles, size/corner controls, and short pure-dialogue voice toggle.
- **Per-Site Toggle & Clean Teardown**: Disable Midnight on specific domains in one click. Turning Midnight OFF removes every injected `<style>`, attribute, and inline variable cleanly.
- **100% Offline & Private**: Zero npm runtime dependencies, zero telemetry, zero external network requests. See [PRIVACY.md](PRIVACY.md).

---

## 🚀 Installation

### One-Click Store Install
- **Chrome / Edge / Brave / Arc / Opera**: [Install from Chrome Web Store](https://chromewebstore.google.com/detail/midnight/booodjooppajdlcgapceolifibbmdalk)

### Developer / Sideload Install

1. Clone this repo or download the latest `.zip` from [GitHub Releases](https://github.com/Arun-kushwaha007/Midnight/releases):
   ```bash
   git clone https://github.com/Arun-kushwaha007/Midnight.git
   cd Midnight
   npm run build
   ```
2. **Chrome / Edge / Brave / Arc**:
   - Open `chrome://extensions` (or `edge://extensions`)
   - Enable **Developer mode**
   - Click **Load unpacked** and select `dist/chrome/`
3. **Firefox**:
   - Open `about:debugging#/runtime/this-firefox`
   - Click **Load Temporary Add-on…** and select `dist/firefox/manifest.json`

## ⌨️ Keyboard Shortcuts

- `Alt+Shift+M` turns Midnight on or off for the site in the active tab. It works the same way as the "Site: ON/OFF" button in the popup, so it does nothing on browser pages like `chrome://` or `about:` pages.
- `Alt+Shift+Y` switches to the next theme, in the same order the popup lists them.

To change the keys in Chrome, Edge, Brave or Arc, open `chrome://extensions/shortcuts`. In Firefox, open `about:addons`, click the gear icon and choose **Manage Extension Shortcuts**.

---

## 🛠️ Development, Testing & Store Packaging

Requires **Node.js v18+** (uses zero external npm packages — only `node:test`, `node:assert`, `node:fs`, `node:path`, `node:zlib`):

```bash
# Run all unit & manifest tests
npm test

# Build unpacked Chrome & Firefox bundles into dist/
npm run build

# Build and create store-ready archives:
#   dist/midnight-chrome.zip
#   dist/midnight-firefox.zip
npm run package
```

---

## ⚖️ License & Community

- Extension source code is licensed under the [MIT License](LICENSE).
- New to browser extensions or open source? Read [LEARNING.md](LEARNING.md) to see how Midnight works under the hood, and check [CONTRIBUTING.md](CONTRIBUTING.md) to submit your first PR!
- Anime character stickers and short voice clips are included for non-commercial personal/fan customization. All character copyrights belong to their respective creators and studios.
