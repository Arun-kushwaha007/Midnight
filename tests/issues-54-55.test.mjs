import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { getTheme, themeToCssVars } from '../src/themes.js';
import { sanitizeStored } from '../src/utils/storage.js';
import { sanitizeSiteRules } from '../src/utils/settings-rules.js';
import { importSettingsJson } from '../src/utils/backup.js';

describe('Issue #54: Security & validation hardening', () => {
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
    const raw = JSON.parse(
      '{"__proto__":{"themeId":"nord"},"constructor":{"themeId":"nord"},"prototype":{"themeId":"nord"},"ok.com":{"themeId":"nord;evil"},"good.com":{"themeId":"nord","mediaDim":80}}',
    );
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

  it('options.js enforces a 512 KB cap on backup JSON imports before reading file text', () => {
    const js = fs.readFileSync('src/options/options.js', 'utf8');
    assert.match(js, /MAX_BACKUP_BYTES\s*=\s*512\s*\*\s*1024/);
    assert.match(js, /file\.size\s*>\s*MAX_BACKUP_BYTES/);
  });
});

describe('Issue #55: Background startup, MV3 alarms & breakMinutes cycle', () => {
  beforeEach(() => {
    delete globalThis.chrome;
    delete globalThis.browser;
  });

  it('handles runtime.onStartup without ReferenceError and preserves existing alarms on wake', async () => {
    let startupListener = null;
    const createdAlarms = [];
    const existingAlarms = new Map([
      ['midnight-study-focus', { name: 'midnight-study-focus', delayInMinutes: 25 }],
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
            companionEnabled: true,
            studyTimerEnabled: true,
            studyMinutes: 25,
            breakMinutes: 5,
          }),
        },
      },
    };

    await import(`../src/background.js?i55_startup=${Date.now()}`);
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(typeof startupListener, 'function');
    await assert.doesNotReject(() => startupListener());
    assert.equal(createdAlarms.length, 0, 'wake/startup must preserve existing active alarms');
  });

  it('alternates focus and break alarms using studyMinutes/breakMinutes and gates on companionEnabled', async () => {
    let alarmListener = null;
    let storageListener = null;
    const sentMessages = [];
    const alarms = new Map();
    const created = [];
    let currentSettings = {
      enabled: true,
      companionEnabled: true,
      studyTimerEnabled: true,
      studyMinutes: 25,
      breakMinutes: 5,
      autoMode: 'manual',
    };

    globalThis.chrome = {
      alarms: {
        get: async (name) => alarms.get(name) ?? null,
        create: (name, info) => {
          const rec = { name, ...info };
          alarms.set(name, rec);
          created.push(rec);
        },
        clear: async (name) => { alarms.delete(name); },
        onAlarm: { addListener: (fn) => { alarmListener = fn; } },
      },
      action: {
        setBadgeText: async () => {},
        setBadgeBackgroundColor: async () => {},
      },
      tabs: {
        query: async () => [{ id: 10, active: true, url: 'https://example.com' }],
        sendMessage: async (tabId, msg) => { sentMessages.push({ tabId, msg }); },
      },
      storage: {
        local: {
          get: async (d) => ({ ...d, ...currentSettings }),
        },
        onChanged: { addListener: (fn) => { storageListener = fn; } },
      },
    };

    await import(`../src/background.js?i55_cycle=${Date.now()}`);
    await new Promise((r) => setTimeout(r, 20));

    assert.equal(alarms.get('midnight-study-focus')?.delayInMinutes, 25);
    assert.equal(alarms.has('midnight-study-break'), false);

    // Focus ends -> send break bubble & schedule break alarm for breakMinutes
    await alarmListener({ name: 'midnight-study-focus' });
    assert.deepEqual(sentMessages.at(-1), { tabId: 10, msg: { type: 'STUDY_TIMER_TICK', phase: 'break' } });
    assert.equal(alarms.get('midnight-study-break')?.delayInMinutes, 5);

    // Break ends -> send focus bubble & schedule focus alarm for studyMinutes
    await alarmListener({ name: 'midnight-study-break' });
    assert.deepEqual(sentMessages.at(-1), { tabId: 10, msg: { type: 'STUDY_TIMER_TICK', phase: 'focus' } });
    assert.equal(alarms.get('midnight-study-focus')?.delayInMinutes, 25);

    // Disabling companion clears study alarms immediately
    currentSettings = { ...currentSettings, companionEnabled: false };
    await storageListener({ companionEnabled: { oldValue: true, newValue: false } }, 'local');
    assert.equal(alarms.has('midnight-study-focus'), false);
    assert.equal(alarms.has('midnight-study-break'), false);

    // Re-enabling companion while on restricted tab still advances timer cleanly without messaging chrome://
    currentSettings = { ...currentSettings, companionEnabled: true };
    globalThis.chrome.tabs.query = async () => [{ id: 11, active: true, url: 'chrome://settings' }];
    await storageListener({ companionEnabled: { oldValue: false, newValue: true } }, 'local');
    assert.equal(alarms.get('midnight-study-focus')?.delayInMinutes, 25);
    const prevSent = sentMessages.length;
    await alarmListener({ name: 'midnight-study-focus' });
    assert.equal(sentMessages.length, prevSent);
    assert.equal(alarms.get('midnight-study-break')?.delayInMinutes, 5);
  });
});
