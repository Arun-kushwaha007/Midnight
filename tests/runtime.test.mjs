import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { getTheme } from '../src/themes.js';
import { parseColor, getContrastRatio } from '../src/utils/color.js';
import {
  isRestrictedUrl,
  getSiteKey,
  isHostInList,
  applyPopupTheme,
} from '../src/popup/popup-helpers.js';
import {
  playAnimeChime,
  playCompanionAudio,
  stopCompanionAudio,
} from '../src/utils/audio.js';
import { clampHostPosition } from '../src/content/companion.js';

describe('Popup helpers & accessibility', () => {
  it('detects extended restricted URLs and normalizes site keys', () => {
    assert.equal(isRestrictedUrl('https://chromewebstore.google.com/detail/foo'), true);
    assert.equal(isRestrictedUrl('https://addons.mozilla.org/en-US/firefox/'), true);
    assert.equal(isRestrictedUrl('view-source:https://example.com'), true);
    assert.equal(isRestrictedUrl('devtools://devtools/bundled/inspector.html'), true);
    assert.equal(isRestrictedUrl('brave://settings'), true);
    assert.equal(isRestrictedUrl('https://www.Example.COM/docs'), false);

    assert.equal(getSiteKey('https://www.Example.COM/docs'), 'example.com');
    assert.equal(getSiteKey('file:///C:/Users/demo/index.html'), 'file://');
    assert.equal(getSiteKey('chrome://extensions'), '');
    assert.equal(isHostInList(['www.example.com'], 'example.com'), true);
    assert.equal(isHostInList(['file://'], 'file://'), true);
  });

  it('boosts --ui-text-muted to WCAG AA (>= 4.5:1) against popup surface', () => {
    const props = new Map();
    globalThis.document = {
      documentElement: {
        style: { setProperty: (k, v) => props.set(k, v) },
      },
    };
    const dracula = getTheme('dracula');
    applyPopupTheme(dracula);
    const muted = parseColor(props.get('--ui-text-muted'));
    const surface = parseColor(dracula.surface);
    assert.ok(muted && surface);
    assert.ok(getContrastRatio(muted, surface) >= 4.5);
    delete globalThis.document;
  });
});

describe('Background badge & deduplicated sync', () => {
  beforeEach(() => {
    delete globalThis.chrome;
    delete globalThis.browser;
  });

  it('updates badge OFF on disabledSites and does not redundantly broadcast on storage.onChanged', async () => {
    let badgeText = '';
    let badgeColor = '';
    let sentMessages = 0;
    let storageListener = null;

    globalThis.chrome = {
      action: {
        setBadgeText: async ({ text }) => { badgeText = text; },
        setBadgeBackgroundColor: async ({ color }) => { badgeColor = color; },
      },
      tabs: {
        query: async () => [{ id: 1, active: true, url: 'https://www.github.com/org/repo' }],
        sendMessage: async () => { sentMessages += 1; },
      },
      storage: {
        local: {
          get: async (d) => ({ ...d, enabled: true, themeId: 'dracula', disabledSites: ['github.com'] }),
        },
        onChanged: { addListener: (fn) => { storageListener = fn; } },
      },
    };

    const { updateBadge } = await import(`../src/background.js?t=${Date.now()}`);
    await updateBadge({ enabled: true, themeId: 'dracula', disabledSites: ['github.com'] });
    assert.equal(badgeText, 'OFF');
    assert.equal(badgeColor, '#555555');

    await updateBadge(
      { enabled: true, themeId: 'dracula', disabledSites: ['github.com'] },
      'https://wikipedia.org',
    );
    assert.equal(badgeText, 'ON');
    assert.equal(badgeColor, '#bd93f9');

    await storageListener();
    assert.equal(sentMessages, 0);
  });
});

describe('Audio & companion viewport clamping', () => {
  it('reuses a single AudioContext across chime calls and ignores AbortError', async () => {
    let ctxCreated = 0;
    let speechSpoken = 0;
    let speechCancelled = 0;

    globalThis.AudioContext = class {
      constructor() {
        ctxCreated += 1;
        this.state = 'running';
        this.currentTime = 0;
        this.destination = {};
      }
      createOscillator() {
        return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} };
      }
      createGain() {
        return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} };
      }
    };
    globalThis.speechSynthesis = {
      getVoices: () => [],
      cancel: () => { speechCancelled += 1; },
      speak: () => { speechSpoken += 1; },
    };
    globalThis.SpeechSynthesisUtterance = class {
      constructor(t) { this.text = t; }
    };

    playAnimeChime('miku');
    playAnimeChime('rezero');
    assert.equal(ctxCreated, 1);

    globalThis.Audio = class {
      addEventListener() {}
      pause() {}
      play() {
        const err = new Error('Interrupted');
        err.name = 'AbortError';
        return Promise.reject(err);
      }
    };

    playCompanionAudio({ id: 'miku', audioList: ['a.mp3'], japanese: ['ミク'] }, 0, true);
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(speechSpoken, 0);

    stopCompanionAudio();
    assert.ok(speechCancelled >= 1);

    delete globalThis.AudioContext;
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.Audio;
  });

  it('clamps 96px companion drag coordinates strictly inside viewport bounds', () => {
    globalThis.window = { innerWidth: 800, innerHeight: 600 };
    const host = { offsetWidth: 96, offsetHeight: 96, style: {} };
    clampHostPosition(host, 900, 700, 96);
    assert.equal(host.style.left, '694px');
    assert.equal(host.style.top, '494px');
    clampHostPosition(host, -50, -10, 96);
    assert.equal(host.style.left, '10px');
    assert.equal(host.style.top, '10px');
    delete globalThis.window;
  });
});

describe('Build output integrity', () => {
  it('embeds styles.css only once in dist engine.js and sets use_dynamic_url for Chrome', () => {
    execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'pipe' });
    const engineCode = fs.readFileSync('dist/chrome/src/content/engine.js', 'utf8');
    const occurrences = engineCode.split('#midnight-filter-overlay').length - 1;
    assert.equal(occurrences, 1);

    const chromeManifest = JSON.parse(fs.readFileSync('dist/chrome/manifest.json', 'utf8'));
    assert.equal(chromeManifest.web_accessible_resources[0].use_dynamic_url, true);

    const firefoxManifest = JSON.parse(fs.readFileSync('dist/firefox/manifest.json', 'utf8'));
    assert.equal(firefoxManifest.web_accessible_resources[0].use_dynamic_url, undefined);
  });
});
