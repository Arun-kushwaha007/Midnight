import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { getTheme, themeToCssVars } from '../src/themes.js';
import { parseColor, hasLightGradient } from '../src/utils/color.js';
import { sanitizeStored } from '../src/utils/storage.js';
import { sanitizeSiteRules, resolveSiteSettings } from '../src/utils/settings-rules.js';
import { importSettingsJson } from '../src/utils/backup.js';
import { detectAlreadyDark, classifyElement } from '../src/content/dom-helpers.js';

describe('Security & validation regressions', () => {
  it('getTheme rejects prototype keys and falls back to dracula', () => {
    for (const key of ['constructor', 'toString', '__proto__', 'valueOf', 'hasOwnProperty']) {
      assert.equal(getTheme(key).id, 'dracula', `getTheme('${key}') must fall back to dracula`);
    }
  });

  it('themeToCssVars rejects injected CSS declarations and non-finite numbers', () => {
    const css = themeToCssVars(
      {
        bg: '#000; background-image: url(https://evil.example)',
        surface: '#111111',
        surfaceAlt: '#222222',
        text: '#ffffff',
        textMuted: '#cccccc',
        border: '#333333',
        accent: 'red; } body { display: none; }',
        link: '#8be9fd',
        codeBg: '#000000',
        selection: '#444444',
      },
      { contrast: '100%); } body { display: none; } /*', brightness: Number.NaN, mediaDim: 200, sepia: -20 },
    );
    assert.doesNotMatch(css, /url\(/i);
    assert.doesNotMatch(css, /display:\s*none/i);
    assert.match(css, /--midnight-bg: #282a36;/);
    assert.match(css, /--midnight-contrast: 100%;/);
    assert.match(css, /--midnight-brightness: 100%;/);
    assert.match(css, /--midnight-media-dim: 1;/);
    assert.match(css, /--midnight-sepia: 0%;/);
  });

  it('sanitizeSiteRules blocks prototype pollution keys and invalid themeId slugs', () => {
    const raw = JSON.parse('{"__proto__":{"themeId":"nord"},"constructor":{"themeId":"nord"},"prototype":{"themeId":"nord"},"ok.com":{"themeId":"nord;evil"},"good.com":{"themeId":"nord","mediaDim":80}}');
    const clean = sanitizeSiteRules(raw);
    assert.equal(Object.getPrototypeOf(clean), Object.prototype);
    assert.equal(clean.themeId, undefined);
    assert.equal(Object.hasOwn(clean, 'constructor'), false);
    assert.equal(Object.hasOwn(clean, 'prototype'), false);
    assert.equal(Object.hasOwn(clean, 'ok.com'), false);
    assert.deepEqual(clean['good.com'], { themeId: 'nord', mediaDim: 80 });
  });

  it('sanitizeStored & importSettingsJson allowlist known keys and validate slugs/position', () => {
    const imported = importSettingsJson(JSON.stringify({
      extraInjectedKey: 'junk',
      themeId: 'nord;background:url(evil)',
      companionId: '../../etc/passwd',
      companionPosition: 'floating-nowhere',
      enabled: true,
    }));
    assert.equal('extraInjectedKey' in imported, false);
    assert.equal(imported.themeId, 'dracula');
    assert.equal(imported.companionId, 'auto');
    assert.equal(imported.companionPosition, 'bottom-right');
    assert.equal(imported.enabled, true);

    const direct = sanitizeStored({ unknownProp: 123, companionPosition: 'bottom-left' });
    assert.equal('unknownProp' in direct, false);
    assert.equal(direct.companionPosition, 'bottom-left');
  });

  it('resolveSiteSettings handles IPv6 host:port fallback to bracketed IPv6 host', () => {
    const settings = {
      themeId: 'dracula',
      siteRules: { '[::1]': { themeId: 'nord' } },
    };
    assert.equal(resolveSiteSettings(settings, 'http://[::1]:3000/app').themeId, 'nord');
  });
});

describe('Color & gradient parser edge cases', () => {
  it('rejects 4 space-separated rgb/hsl tokens without slash separator', () => {
    assert.equal(parseColor('rgb(255 255 255 0.5)'), null);
    assert.equal(parseColor('hsl(180 100% 50% 0.5)'), null);
    assert.deepEqual(parseColor('rgb(255 255 255 / 0.5)'), { r: 255, g: 255, b: 255, a: 0.5 });
  });

  it('rejects multi-layer background-image when trailing layer is a dark color', () => {
    assert.equal(hasLightGradient('linear-gradient(to right, #fff, #eee), #000'), false);
    assert.equal(hasLightGradient('linear-gradient(to right, #fff, #eee), rgba(0, 0, 0, 0.9)'), false);
  });
});

describe('DOM helpers & print stylesheet edge cases', () => {
  it('detectAlreadyDark checks all #app/#root/main shells, not just the first transparent match', () => {
    const prevDoc = globalThis.document;
    try {
      const app = { _computed: { backgroundColor: 'rgba(0, 0, 0, 0)' } };
      const main = { _computed: { backgroundColor: 'rgb(18, 18, 18)' } };
      globalThis.document = {
        documentElement: { _computed: { backgroundColor: 'rgba(0, 0, 0, 0)', colorScheme: 'normal' } },
        body: { _computed: { backgroundColor: 'transparent', colorScheme: '' } },
        defaultView: { getComputedStyle: (el) => el._computed },
        getElementById: () => null,
        querySelectorAll: (sel) => (sel === '#app, #root, main' ? [app, main] : []),
      };
      assert.equal(detectAlreadyDark(), true);
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it('classifyElement marks visible light border on <pre> and <code> containers', () => {
    const prevGcs = globalThis.getComputedStyle;
    try {
      const attrs = new Map();
      const pre = {
        nodeType: 1,
        tagName: 'PRE',
        id: '',
        namespaceURI: null,
        parentElement: null,
        style: { getPropertyValue: () => '', getPropertyPriority: () => '', setProperty() {}, removeProperty() {} },
        _computed: {
          backgroundColor: 'rgb(245, 245, 245)',
          backgroundImage: 'none',
          color: 'rgb(30, 30, 30)',
          borderTopWidth: '1px',
          borderTopStyle: 'solid',
          borderTopColor: 'rgb(220, 220, 220)',
        },
        getAttribute: (k) => attrs.get(k) ?? null,
        setAttribute: (k, v) => attrs.set(k, String(v)),
        hasAttribute: (k) => attrs.has(k),
        removeAttribute: (k) => attrs.delete(k),
        closest: (sel) => (sel.includes('pre') ? pre : null),
        getRootNode: () => null,
      };
      globalThis.getComputedStyle = (el) => el._computed;
      classifyElement(pre, getTheme('dracula'), { mediaDim: 90 });
      assert.equal(pre.getAttribute('data-midnight-border'), '1');
    } finally {
      globalThis.getComputedStyle = prevGcs;
    }
  });

  it('styles.css resets boosted colors, borders, links, and form controls for @media print', () => {
    const css = fs.readFileSync('src/content/styles.css', 'utf8');
    const printBlock = css.slice(css.indexOf('@media print'));
    assert.match(printBlock, /\[data-midnight-code-fg\]/);
    assert.match(printBlock, /\[data-midnight-fg-boosted\]/);
    assert.match(printBlock, /\[data-midnight-border="1"\]/);
    assert.match(printBlock, /input/);
  });
});

describe('Background startup & alarm preservation regressions', () => {
  beforeEach(() => {
    delete globalThis.chrome;
    delete globalThis.browser;
  });

  it('runtime.onStartup does not throw ReferenceError and syncs alarms without resetting matching existing alarms', async () => {
    let startupListener = null;
    const createdAlarms = [];
    const existingAlarms = new Map([
      ['midnight-study-timer', { name: 'midnight-study-timer', periodInMinutes: 25 }],
      ['midnight-schedule-tick', { name: 'midnight-schedule-tick', periodInMinutes: 1 }],
    ]);

    globalThis.chrome = {
      runtime: {
        onStartup: { addListener: (fn) => { startupListener = fn; } },
      },
      alarms: {
        get: async (name) => existingAlarms.get(name) ?? null,
        create: (name, info) => { createdAlarms.push({ name, ...info }); },
        clear: async (name) => { existingAlarms.delete(name); },
      },
      action: {
        setBadgeText: async () => {},
        setBadgeBackgroundColor: async () => {},
      },
      tabs: {
        query: async () => [{ id: 1, active: true, url: 'https://example.com' }],
      },
      storage: {
        local: {
          get: async (d) => ({
            ...d,
            enabled: false,
            autoMode: 'schedule',
            studyTimerEnabled: true,
            studyMinutes: 25,
          }),
        },
      },
    };

    await import(`../src/background.js?startup=${Date.now()}`);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(typeof startupListener, 'function');
    await assert.doesNotReject(() => startupListener());
    assert.equal(createdAlarms.length, 0, 'wake/startup must not overwrite matching active alarms');
  });
});

describe('Engine Auto Mode dark-watch, storage filter & forced status', () => {
  it('engine.js filters storage.onChanged, respects resolveEffectiveEnabled in watchPageDarkMode, and checks alreadyDark on forced active tabs', () => {
    const src = fs.readFileSync('src/content/engine.js', 'utf8');
    assert.match(src, /resolveEffectiveEnabled\(currentSettings\)/);
    assert.match(src, /__midnightUseLocal/);
    assert.match(src, /if\s*\(pageAlreadyDark === null\)/);
  });
});

describe('Firefox manifest strict_min_version, options hygiene & CI', () => {
  it('sets Firefox strict_min_version to 140.0 when data_collection_permissions is declared', () => {
    execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'pipe' });
    const ff = JSON.parse(fs.readFileSync('dist/firefox/manifest.json', 'utf8'));
    assert.equal(ff.browser_specific_settings.gecko.strict_min_version, '140.0');
  });

  it('options.html wires all IDs used by options.js, hides schedule initially, and guards import size', () => {
    const html = fs.readFileSync('src/options/options.html', 'utf8');
    const js = fs.readFileSync('src/options/options.js', 'utf8');
    const css = fs.readFileSync('src/options/options.css', 'utf8');
    for (const m of js.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)) {
      assert.ok(html.includes(`id="${m[1]}"`), `options.html missing #${m[1]}`);
    }
    assert.match(html, /id="schedule-fields"[^>]*hidden/);
    assert.match(js, /file\.size\s*>/);
    assert.match(css, /\.checkbox-label/);
  });

  it('CI workflow declares least-privilege permissions, concurrency, and packages ZIPs', () => {
    const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8');
    assert.match(ci, /permissions:\s*\r?\n\s*contents:\s*read/);
    assert.match(ci, /concurrency:/);
    assert.match(ci, /npm run package/);
  });
});
