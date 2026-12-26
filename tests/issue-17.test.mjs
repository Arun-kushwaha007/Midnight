import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseScheduleMinutes,
  isWithinSchedule,
  resolveEffectiveEnabled,
  getHostOverrideKey,
  sanitizeSiteRules,
  resolveSiteSettings,
} from '../src/utils/settings-rules.js';
import { exportSettingsJson, importSettingsJson } from '../src/utils/backup.js';
import { DEFAULT_SETTINGS, sanitizeStored } from '../src/utils/storage.js';

describe('Issue #17 Auto Mode & schedule math', () => {
  it('parses HH:MM and handles overnight and same-day schedules', () => {
    assert.equal(parseScheduleMinutes('20:30'), 1230);
    assert.equal(parseScheduleMinutes('25:00'), null);
    assert.equal(parseScheduleMinutes('bad'), null);

    const lateNight = new Date(2026, 0, 1, 22, 15);
    const earlyMorning = new Date(2026, 0, 1, 6, 30);
    const noon = new Date(2026, 0, 1, 12, 0);

    assert.equal(isWithinSchedule(lateNight, '20:00', '07:00'), true);
    assert.equal(isWithinSchedule(earlyMorning, '20:00', '07:00'), true);
    assert.equal(isWithinSchedule(noon, '20:00', '07:00'), false);
    assert.equal(isWithinSchedule(noon, '09:00', '17:00'), true);
    assert.equal(isWithinSchedule(lateNight, '09:00', '17:00'), false);
  });

  it('resolves enabled state for manual, os, and schedule modes', () => {
    assert.equal(resolveEffectiveEnabled({ autoMode: 'manual', enabled: true }), true);
    assert.equal(resolveEffectiveEnabled({ autoMode: 'manual', enabled: false }), false);
    assert.equal(resolveEffectiveEnabled({ autoMode: 'os', enabled: false }, { prefersDark: true }), true);
    assert.equal(resolveEffectiveEnabled({ autoMode: 'os', enabled: true }, { prefersDark: false }), false);
    assert.equal(
      resolveEffectiveEnabled(
        { autoMode: 'schedule', scheduleStart: '20:00', scheduleEnd: '07:00' },
        { now: new Date(2026, 0, 1, 23, 0) },
      ),
      true,
    );
    assert.equal(
      resolveEffectiveEnabled(
        { autoMode: 'schedule', scheduleStart: '20:00', scheduleEnd: '07:00' },
        { now: new Date(2026, 0, 1, 13, 0) },
      ),
      false,
    );
  });
});

describe('Issue #17 per-site theme/slider overrides & localhost:port', () => {
  it('distinguishes localhost:3000 from localhost:8080 and falls back to portless rule', () => {
    assert.equal(getHostOverrideKey('http://localhost:3000/app'), 'localhost:3000');
    assert.equal(getHostOverrideKey('http://localhost:8080/api'), 'localhost:8080');
    assert.equal(getHostOverrideKey('https://www.GitHub.COM/org/repo'), 'github.com');

    const settings = {
      ...DEFAULT_SETTINGS,
      themeId: 'dracula',
      mediaDim: 90,
      siteRules: {
        'localhost:3000': { themeId: 'nord', mediaDim: 75 },
        localhost: { themeId: 'gruvbox' },
        'github.com': { themeId: 'tokyonight' },
      },
    };

    const app3000 = resolveSiteSettings(settings, 'http://localhost:3000/home');
    assert.equal(app3000.themeId, 'nord');
    assert.equal(app3000.mediaDim, 75);

    const app8080 = resolveSiteSettings(settings, 'http://localhost:8080/docs');
    assert.equal(app8080.themeId, 'gruvbox');
    assert.equal(app8080.mediaDim, 90);

    const gh = resolveSiteSettings(settings, 'https://www.github.com/a/b');
    assert.equal(gh.themeId, 'tokyonight');
  });

  it('sanitizes siteRules and migrates existing disabledSites/forcedSites intact', () => {
    const clean = sanitizeSiteRules({
      'WWW.Example.COM.': { themeId: 'nord', mediaDim: 20, contrast: 999 },
      '': { themeId: 'nord' },
      'bad.com': 'nope',
    });
    assert.deepEqual(clean, {
      'example.com': { themeId: 'nord', mediaDim: 50, contrast: 150 },
    });

    const migrated = sanitizeStored({
      enabled: true,
      disabledSites: ['wikipedia.org'],
      forcedSites: ['docs.example.com'],
    });
    assert.deepEqual(migrated.disabledSites, ['wikipedia.org']);
    assert.deepEqual(migrated.forcedSites, ['docs.example.com']);
    assert.equal(migrated.autoMode, 'manual');
    assert.deepEqual(migrated.siteRules, {});
  });
});

describe('Issue #17 offline JSON backup & manifest', () => {
  it('round-trips settings via JSON export/import and rejects malformed backups', () => {
    const raw = exportSettingsJson({
      ...DEFAULT_SETTINGS,
      enabled: true,
      autoMode: 'schedule',
      scheduleStart: '21:00',
      scheduleEnd: '06:30',
      siteRules: { 'github.com': { themeId: 'nord', mediaDim: 80 } },
      disabledSites: ['example.com'],
    });
    const parsed = importSettingsJson(raw);
    assert.equal(parsed.enabled, true);
    assert.equal(parsed.autoMode, 'schedule');
    assert.equal(parsed.scheduleStart, '21:00');
    assert.deepEqual(parsed.siteRules, { 'github.com': { themeId: 'nord', mediaDim: 80 } });
    assert.deepEqual(parsed.disabledSites, ['example.com']);

    assert.throws(() => importSettingsJson(''), /empty/i);
    assert.throws(() => importSettingsJson('{not json'), /invalid json/i);
    assert.throws(() => importSettingsJson('[]'), /object/i);
  });

  it('declares alarms permission and options_ui in manifest.common.json', () => {
    const manifest = JSON.parse(fs.readFileSync('manifest.common.json', 'utf8'));
    assert.ok(manifest.permissions.includes('alarms'));
    assert.equal(manifest.options_ui?.page, 'src/options/options.html');
  });
});
