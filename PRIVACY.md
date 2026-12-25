# Privacy Policy — Midnight

**Last updated:** November 30, 2026  
**Repository:** https://github.com/Arun-kushwaha007/Midnight

Midnight is built on a **privacy-by-design** architecture. It runs completely locally inside your browser with **zero telemetry, zero analytics, zero ads, and zero external network requests**.

---

## 1. Data Collection

Midnight **does not collect, store, transmit, sell, or share** any personal data, browsing history, page contents, keystrokes, IP addresses, or usage analytics.

---

## 2. Local Settings Storage

Midnight saves only your visual preferences inside your browser's built-in extension storage (`chrome.storage.sync`, with `chrome.storage.local` fallback):
- Master dark-mode toggle (`enabled`)
- Selected color palette (`themeId`)
- Visual tuning sliders (`contrast`, `brightness`, `mediaDim`, `sepia`)
- Per-site override hostnames (`disabledSites`, `forcedSites`)
- Companion preferences (`companionEnabled`, `companionId`, `companionPosition`, `companionSize`, `companionVoice`)

This data stays strictly inside your browser profile (or your browser's own encrypted profile sync if you sign into Chrome/Firefox Sync) and is never sent to any developer-controlled server.

---

## 3. Permissions Explained

- **`<all_urls>` (Host permissions):** Needed only to inject Midnight's local dark-mode stylesheet and root `--midnight-*` CSS variables onto websites you visit, with zero white-flash at `document_start`.
- **`storage`:** Stores your theme, slider, and per-site preferences locally.
- **`activeTab` & `scripting`:** Allows toggling Midnight ON/OFF cleanly on the active tab immediately from the popup without requiring a page reload.

---

## 4. Offline Bundled Assets

All companion stickers and short voice clips are bundled locally inside the extension package. No remote media fetches or external CDN calls are made when browsing websites.

---

## 5. Contact

If you have questions about this policy, open an issue at:  
https://github.com/Arun-kushwaha007/Midnight/issues
