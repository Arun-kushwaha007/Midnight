import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { THEMES, THEME_CATEGORIES } from '../src/themes.js';

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function createFakeApi({ settings = {}, tabs = [], readDelayMs = 0 } = {}) {
  const memory = { ...settings };
  const listeners = [];
  const badges = [];
  const messages = [];
  const fake = {
    commands: {
      onCommand: { addListener: (fn) => listeners.push(fn) },
    },
    action: {
      setBadgeText: async ({ text }) => { badges.push(text); },
      setBadgeBackgroundColor: async () => {},
    },
    tabs: {
      query: async () => tabs,
      sendMessage: async (tabId, message) => { messages.push({ tabId, message }); },
    },
    storage: {
      sync: {
        get: async (defaults) => {
          if (readDelayMs) await delay(readDelayMs);
          return { ...defaults, ...memory };
        },
        set: async (items) => { Object.assign(memory, items); },
      },
      local: {
        get: async (defaults) => ({ ...defaults }),
        set: async () => {},
      },
    },
  };
  return { fake, memory, listeners, badges, messages };
}

async function loadBackground(fake) {
  globalThis.chrome = fake;
  delete globalThis.browser;
  return import('../src/background.js?t=' + Date.now() + Math.random());
}

const siteTab = (url, id = 1) => [{ id, active: true, url }];

describe('Keyboard shortcut commands in the manifest', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.common.json', 'utf8'));

  it('declares Alt+Shift+M to toggle the site and Alt+Shift+Y to cycle themes', () => {
    assert.equal(manifest.commands?.['toggle-site']?.suggested_key?.default, 'Alt+Shift+M');
    assert.equal(manifest.commands?.['cycle-theme']?.suggested_key?.default, 'Alt+Shift+Y');
    assert.ok(manifest.commands['toggle-site'].description);
    assert.ok(manifest.commands['cycle-theme'].description);
  });
});

describe('Keyboard shortcut commands in the background', () => {
  beforeEach(() => {
    delete globalThis.chrome;
    delete globalThis.browser;
  });

  it('registers the command listener while the background script loads', async () => {
    const { fake, listeners } = createFakeApi();
    await loadBackground(fake);
    assert.equal(listeners.length, 1);
  });

  it('turns Midnight off and back on for the active site, like the popup site button', async () => {
    const { fake, memory, badges } = createFakeApi({
      settings: { enabled: true, themeId: 'nord', disabledSites: ['other.com'], forcedSites: ['example.com'] },
      tabs: siteTab('https://www.Example.com/page'),
    });
    const { handleCommand } = await loadBackground(fake);

    await handleCommand('toggle-site');
    assert.deepEqual(memory.disabledSites, ['other.com', 'example.com']);
    assert.equal(memory.enabled, true);
    assert.deepEqual(memory.forcedSites, ['example.com']);
    assert.equal(badges.at(-1), 'OFF');

    await handleCommand('toggle-site');
    assert.deepEqual(memory.disabledSites, ['other.com']);
    assert.equal(badges.at(-1), 'ON');
  });

  it('uses the tab passed to the command when there is one', async () => {
    const { fake, memory } = createFakeApi({
      settings: { enabled: true, disabledSites: [] },
      tabs: siteTab('https://other.com/', 2),
    });
    const { handleCommand } = await loadBackground(fake);
    await handleCommand('toggle-site', { id: 5, url: 'https://passed.com/' });
    assert.deepEqual(memory.disabledSites, ['passed.com']);
  });

  it('only changes the site list when Midnight is off everywhere, like the popup site button', async () => {
    const { fake, memory } = createFakeApi({
      settings: { enabled: false, disabledSites: [] },
      tabs: siteTab('https://example.com/'),
    });
    const { handleCommand } = await loadBackground(fake);
    await handleCommand('toggle-site');
    assert.deepEqual(memory.disabledSites, ['example.com']);
    assert.equal(memory.enabled, false);
  });

  it('treats all local files as one site', async () => {
    const { fake, memory } = createFakeApi({
      settings: { enabled: true, disabledSites: [] },
      tabs: siteTab('file:///home/demo/page.html'),
    });
    const { handleCommand } = await loadBackground(fake);
    await handleCommand('toggle-site');
    assert.deepEqual(memory.disabledSites, ['file://']);
    await handleCommand('toggle-site');
    assert.deepEqual(memory.disabledSites, []);
  });

  it('does nothing on restricted pages or when there is no active tab', async () => {
    const restricted = [
      'chrome://extensions',
      'about:addons',
      'edge://settings',
      'moz-extension://abc/src/popup/popup.html',
      'view-source:https://example.com',
      'https://chromewebstore.google.com/detail/midnight/abc',
      '',
    ];
    for (const url of restricted) {
      const { fake, memory } = createFakeApi({
        settings: { enabled: true, disabledSites: ['keep.com'] },
        tabs: url ? siteTab(url) : [],
      });
      const { handleCommand } = await loadBackground(fake);
      await handleCommand('toggle-site');
      assert.equal(memory.enabled, true, url);
      assert.deepEqual(memory.disabledSites, ['keep.com'], url);
    }
  });

  it('keeps every press when the shortcut is pressed quickly', async () => {
    const { fake, memory } = createFakeApi({
      settings: { enabled: true, disabledSites: [] },
      tabs: siteTab('https://example.com/'),
      readDelayMs: 5,
    });
    const { handleCommand } = await loadBackground(fake);

    await Promise.all([handleCommand('toggle-site'), handleCommand('toggle-site')]);
    assert.deepEqual(memory.disabledSites, []);

    await Promise.all([
      handleCommand('toggle-site'),
      handleCommand('toggle-site'),
      handleCommand('toggle-site'),
    ]);
    assert.deepEqual(memory.disabledSites, ['example.com']);
  });

  it('cycles themes in popup order and wraps around at the end', async () => {
    const order = THEME_CATEGORIES.flatMap((category) =>
      Object.values(THEMES).filter((theme) => theme.category === category.id).map((theme) => theme.id)
    );
    const { fake, memory, badges } = createFakeApi({
      settings: { enabled: true, themeId: order[0] },
      tabs: siteTab('https://example.com/'),
    });
    const { handleCommand } = await loadBackground(fake);

    const seen = [];
    for (let i = 0; i < order.length; i++) {
      await handleCommand('cycle-theme');
      seen.push(memory.themeId);
    }
    assert.deepEqual(seen, [...order.slice(1), order[0]]);
    assert.equal(badges.at(-1), 'ON');
  });

  it('starts from the default theme when the saved theme is unknown or missing', async () => {
    for (const themeId of ['not-a-theme', undefined]) {
      const { fake, memory } = createFakeApi({
        settings: { enabled: true, ...(themeId ? { themeId } : {}) },
        tabs: [],
      });
      if (!themeId) delete memory.themeId;
      const { handleCommand } = await loadBackground(fake);
      await handleCommand('cycle-theme');
      assert.equal(memory.themeId, 'nord');
    }
  });

  it('keeps every step when the theme shortcut is pressed quickly', async () => {
    const { fake, memory } = createFakeApi({
      settings: { enabled: true, themeId: 'dracula' },
      tabs: siteTab('https://example.com/'),
      readDelayMs: 5,
    });
    const { handleCommand } = await loadBackground(fake);
    await Promise.all([
      handleCommand('cycle-theme'),
      handleCommand('cycle-theme'),
      handleCommand('cycle-theme'),
    ]);
    assert.equal(memory.themeId, 'gruvbox');
  });

  it('ignores unknown commands', async () => {
    const { fake, memory } = createFakeApi({
      settings: { enabled: true, themeId: 'dracula', disabledSites: [] },
      tabs: siteTab('https://example.com/'),
    });
    const { handleCommand } = await loadBackground(fake);
    await handleCommand('something-else');
    assert.equal(memory.themeId, 'dracula');
    assert.deepEqual(memory.disabledSites, []);
  });
});
