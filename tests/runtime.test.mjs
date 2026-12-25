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
  speakJapanese,
  stopCompanionAudio,
} from '../src/utils/audio.js';
import { clampHostPosition, syncAnimeBuddy, removeAnimeBuddy } from '../src/content/companion.js';

describe('Popup helpers & accessibility', () => {
  it('detects extended restricted URLs and normalizes site keys', () => {
    assert.equal(isRestrictedUrl('https://chromewebstore.google.com/detail/foo'), true);
    assert.equal(isRestrictedUrl('https://addons.mozilla.org/en-US/firefox/'), true);
    assert.equal(isRestrictedUrl('view-source:https://example.com'), true);
    assert.equal(isRestrictedUrl('devtools://devtools/bundled/inspector.html'), true);
    assert.equal(isRestrictedUrl('brave://settings'), true);
    assert.equal(isRestrictedUrl('CHROME://settings'), true);
    assert.equal(isRestrictedUrl('  Edge://flags '), true);
    assert.equal(isRestrictedUrl('data:text/html,hi'), true);
    assert.equal(isRestrictedUrl('blob:https://example.com/1'), true);
    assert.equal(isRestrictedUrl('safari-extension://abc'), true);
    assert.equal(isRestrictedUrl('safari-web-extension://abc'), true);
    assert.equal(isRestrictedUrl('safari://settings'), true);
    assert.equal(isRestrictedUrl('https://addons.opera.com/en/'), true);
    assert.equal(isRestrictedUrl('https://microsoftedge.microsoft.com/addons/'), true);
    assert.equal(isRestrictedUrl('javascript:void(0)'), true);
    assert.equal(isRestrictedUrl('ftp://files.example.com'), true);
    assert.equal(isRestrictedUrl('https://www.Example.COM/docs'), false);

    assert.equal(getSiteKey('https://www.www.Example.COM./docs'), 'example.com');
    assert.equal(getSiteKey('file:///C:/Users/demo/index.html'), 'file://');
    assert.equal(getSiteKey('CHROME://extensions'), '');
    assert.equal(isHostInList(['www.www.example.com.'], 'example.com'), true);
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
    assert.equal(badgeColor, getTheme('dracula').accent);

    await storageListener();
    assert.equal(sentMessages, 0);
  });

  it('targets tabId, handles restricted URLs, sets badge text color, guards onInstalled, and filters storage.onChanged', async () => {
    const badgeCalls = { text: [], bg: [], fg: [] };
    let syncSetCalls = 0;
    let localSetCalls = 0;
    let installedListener = null;
    let storageListener = null;
    let activatedListener = null;
    let updatedListener = null;

    globalThis.chrome = {
      action: {
        setBadgeText: async (payload) => { badgeCalls.text.push(payload); },
        setBadgeBackgroundColor: async (payload) => { badgeCalls.bg.push(payload); },
        setBadgeTextColor: async (payload) => { badgeCalls.fg.push(payload); },
      },
      runtime: {
        onInstalled: { addListener: (fn) => { installedListener = fn; } },
      },
      tabs: {
        query: async () => [{ id: 7, active: true, url: 'https://example.com' }],
        get: async (id) => ({ id, url: 'https://activated.example' }),
        sendMessage: async () => {},
      },
      storage: {
        sync: {
          get: async (d) => ({ ...d, enabled: true, themeId: 'dracula', disabledSites: [] }),
          set: async () => { syncSetCalls += 1; },
        },
        local: {
          get: async (d) => ({ ...d }),
          set: async () => { localSetCalls += 1; },
        },
        onChanged: { addListener: (fn) => { storageListener = fn; } },
      },
    };
    globalThis.chrome.tabs.onActivated = { addListener: (fn) => { activatedListener = fn; } };
    globalThis.chrome.tabs.onUpdated = { addListener: (fn) => { updatedListener = fn; } };

    const { updateBadge } = await import(`../src/background.js?t=${Date.now()}_badge`);

    await updateBadge({ enabled: true, themeId: 'dracula', disabledSites: [] }, 'chrome://settings', 42);
    assert.deepEqual(badgeCalls.text.at(-1), { text: 'OFF', tabId: 42 });
    assert.deepEqual(badgeCalls.fg.at(-1), { color: '#ffffff', tabId: 42 });

    await updateBadge({ enabled: true, themeId: 'dracula', disabledSites: [] }, 'https://example.com', 42);
    assert.deepEqual(badgeCalls.text.at(-1), { text: 'ON', tabId: 42 });
    assert.deepEqual(badgeCalls.fg.at(-1), { color: '#000000', tabId: 42 });

    await activatedListener({ tabId: 9 });
    assert.deepEqual(badgeCalls.text.at(-1), { text: 'ON', tabId: 9 });

    await updatedListener(11, { status: 'complete' }, { active: true, url: 'https://updated.example' });
    assert.deepEqual(badgeCalls.text.at(-1), { text: 'ON', tabId: 11 });

    await installedListener({ reason: 'update' });
    assert.equal(syncSetCalls, 0);
    assert.equal(localSetCalls, 0);

    await installedListener({ reason: 'install' });
    assert.equal(syncSetCalls, 1);

    const beforeFiltered = badgeCalls.text.length;
    await storageListener({ foo: { newValue: 1 } }, 'session');
    await storageListener({ __midnightUseLocal: { newValue: true } }, 'local');
    assert.equal(badgeCalls.text.length, beforeFiltered);

    await storageListener({ enabled: { newValue: true } }, 'sync');
    assert.equal(badgeCalls.text.length, beforeFiltered + 1);
  });

  it('does not tag stale tabId when tabs.get rejects in tabs.onActivated', async () => {
    const badgeCalls = [];
    let activatedListener = null;

    globalThis.chrome = {
      action: {
        setBadgeText: async (payload) => { badgeCalls.push(payload); },
        setBadgeBackgroundColor: async () => {},
      },
      tabs: {
        query: async () => [{ id: 7, active: true, url: 'https://example.com' }],
        get: async (id) => {
          throw new Error(`No tab with id: ${id}`);
        },
        onActivated: { addListener: (fn) => { activatedListener = fn; } },
      },
      storage: {
        local: {
          get: async (d) => ({ ...d, enabled: true, themeId: 'dracula', disabledSites: [] }),
        },
      },
    };

    await import(`../src/background.js?t=${Date.now()}_stale_tab`);
    assert.equal(typeof activatedListener, 'function');

    const staleId = 999;
    await activatedListener({ tabId: staleId });

    assert.ok(badgeCalls.length > 0);
    assert.equal(badgeCalls.some((call) => call.tabId === staleId), false);
    assert.deepEqual(badgeCalls.at(-1), { text: 'ON', tabId: 7 });
  });

  it('filters early.js storage.onChanged to sync/local and ignores __midnightUseLocal-only changes', async () => {
    let storageListener = null;
    let syncGetCalls = 0;

    globalThis.chrome = {
      storage: {
        sync: {
          get: async (d) => {
            syncGetCalls += 1;
            return { ...d, enabled: false };
          },
        },
        local: {
          get: async (d) => ({ ...d, __midnightUseLocal: false }),
        },
        onChanged: { addListener: (fn) => { storageListener = fn; } },
      },
      runtime: { onMessage: { addListener: () => {} } },
    };
    delete globalThis.document;

    await import(`../src/content/early.js?t=${Date.now()}_filter`);
    assert.equal(typeof storageListener, 'function');

    storageListener({ enabled: { newValue: true } }, 'session');
    storageListener({ __midnightUseLocal: { newValue: true } }, 'local');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(syncGetCalls, 0);

    storageListener({ enabled: { newValue: true } }, 'sync');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(syncGetCalls, 1);
  });
});

describe('Audio & companion viewport clamping', () => {
  it('does not call speechSynthesis.getVoices() at module load', async () => {
    let getVoicesCalls = 0;
    globalThis.speechSynthesis = {
      getVoices: () => {
        getVoicesCalls += 1;
        return [];
      },
      cancel: () => {},
      speak: () => {},
    };
    globalThis.SpeechSynthesisUtterance = class {
      constructor(t) { this.text = t; }
    };

    const audioMod = await import(`../src/utils/audio.js?t=${Date.now()}_lazy`);
    assert.equal(getVoicesCalls, 0);

    // Calling with voiceEnabled=false must not warm voices either.
    audioMod.playCompanionAudio({ id: 'miku' }, 0, false);
    assert.equal(getVoicesCalls, 0);

    // Calling with voiceEnabled=true and a buddy warms lazily.
    audioMod.playCompanionAudio({ id: 'miku', japanese: [] }, 0, true);
    assert.equal(getVoicesCalls, 1);

    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
  });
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

    // Stopping when no extension speech utterance is active must NOT cancel unrelated page speech.
    stopCompanionAudio();
    assert.equal(speechCancelled, 0);

    // Speaking via extension utterance and then stopping MUST cancel only our active utterance.
    speakJapanese('ミクだよ！');
    assert.equal(speechSpoken, 1);
    stopCompanionAudio();
    assert.equal(speechCancelled, 1);

    delete globalThis.AudioContext;
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.Audio;
  });

  it('uses closed shadow root and refreshes voice setting on existing companion host', () => {
    let shadowMode = '';
    let spokenCount = 0;
    let pointerHandlers = {};
    const byId = new Map();

    const makeMockNode = (tag) => {
      const children = [];
      const listeners = new Map();
      const node = {
        tagName: tag.toUpperCase(),
        id: '',
        dataset: {},
        classList: { add() {}, remove() {}, toggle() {} },
        style: { setProperty() {} },
        setAttribute() {},
        appendChild: (c) => { children.push(c); return c; },
        addEventListener: (ev, fn) => {
          listeners.set(ev, fn);
          if (tag === 'button') pointerHandlers[ev] = fn;
        },
        replaceChildren: () => {},
        querySelector: () => null,
        querySelectorAll: () => [],
        getBoundingClientRect: () => ({ left: 100, top: 100, right: 168, bottom: 168, width: 68, height: 68 }),
        remove: () => byId.delete(node.id),
      };
      return node;
    };

    const shadowRoot = makeMockNode('shadow');
    globalThis.window = globalThis;
    globalThis.top = globalThis;
    globalThis.document = {
      body: { appendChild: (n) => { if (n.id) byId.set(n.id, n); } },
      getElementById: (id) => byId.get(id) ?? null,
      createElement: (tag) => {
        const node = makeMockNode(tag);
        if (tag === 'div') {
          node.attachShadow = ({ mode }) => {
            shadowMode = mode;
            return shadowRoot;
          };
        }
        return node;
      },
    };
    globalThis.speechSynthesis = {
      getVoices: () => [],
      cancel: () => {},
      speak: () => { spokenCount += 1; },
    };
    globalThis.SpeechSynthesisUtterance = class {
      constructor(t) { this.text = t; }
    };

    const theme = getTheme('dracula');
    syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'miku', companionVoice: true });
    assert.equal(shadowMode, 'closed');
    const savedKeydown = pointerHandlers.keydown;
    assert.equal(typeof savedKeydown, 'function');

    // Toggle voice off without changing buddyKey fields: existing button must respect updated voice=false.
    pointerHandlers = {};
    syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'miku', companionVoice: false });
    assert.equal(Object.keys(pointerHandlers).length, 0);

    savedKeydown({ key: 'Enter', preventDefault() {} });
    assert.equal(spokenCount, 0);

    // Re-enable voice on the same mounted host and verify Enter speaks immediately.
    syncAnimeBuddy(true, theme, { companionEnabled: true, companionId: 'miku', companionVoice: true });
    savedKeydown({ key: 'Enter', preventDefault() {} });
    assert.equal(spokenCount, 1);

    removeAnimeBuddy();
    delete globalThis.speechSynthesis;
    delete globalThis.SpeechSynthesisUtterance;
    delete globalThis.document;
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
    const rawStyles = fs.readFileSync('src/content/styles.css', 'utf8');
    const occurrences = engineCode.split(JSON.stringify(rawStyles)).length - 1;
    assert.equal(occurrences, 1);

    const earlyCode = fs.readFileSync('dist/chrome/src/content/early.js', 'utf8');
    assert.ok(Buffer.byteLength(earlyCode, 'utf8') < 25000);
    assert.equal(earlyCode.includes('classifyElement'), false);
    assert.equal(earlyCode.includes('hasLightGradient'), false);

    const chromeManifest = JSON.parse(fs.readFileSync('dist/chrome/manifest.json', 'utf8'));
    assert.equal(chromeManifest.web_accessible_resources[0].use_dynamic_url, true);
    assert.ok(chromeManifest.content_scripts.every((entry) => entry.match_origin_as_fallback === true));

    const firefoxManifest = JSON.parse(fs.readFileSync('dist/firefox/manifest.json', 'utf8'));
    for (const built of [chromeManifest, firefoxManifest]) {
      assert.deepEqual(Object.keys(built.commands), ['toggle-site', 'cycle-theme']);
    }
    assert.equal(firefoxManifest.web_accessible_resources[0].use_dynamic_url, undefined);
    assert.ok(firefoxManifest.content_scripts.every((entry) => entry.match_origin_as_fallback === undefined));
  });
});
