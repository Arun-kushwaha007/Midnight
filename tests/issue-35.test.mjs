import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_SETTINGS, sanitizeStored } from '../src/utils/storage.js';
import { playCompanionAudio, playAnimeChime, isPageMediaPlaying } from '../src/utils/audio.js';
import { snapCoordsToEdge } from '../src/content/companion.js';

describe('Issue #35 storage defaults & sanitization', () => {
  it('exposes and clamps volume, coordinates, and study timer settings', () => {
    assert.equal(DEFAULT_SETTINGS.companionVolume, 85);
    assert.equal(DEFAULT_SETTINGS.companionCoords, null);
    assert.equal(DEFAULT_SETTINGS.studyTimerEnabled, false);
    assert.equal(DEFAULT_SETTINGS.studyMinutes, 25);
    assert.equal(DEFAULT_SETTINGS.breakMinutes, 5);

    const sanitized = sanitizeStored({
      companionVolume: 150,
      companionCoords: { xRatio: 1.5, yRatio: -0.2 },
      studyTimerEnabled: true,
      studyMinutes: 2,
      breakMinutes: 99,
    });
    assert.equal(sanitized.companionVolume, 100);
    assert.deepEqual(sanitized.companionCoords, { xRatio: 1, yRatio: 0 });
    assert.equal(sanitized.studyTimerEnabled, true);
    assert.equal(sanitized.studyMinutes, 5);
    assert.equal(sanitized.breakMinutes, 30);

    assert.equal(sanitizeStored({ companionCoords: { xRatio: 'bad', yRatio: 0.5 } }).companionCoords, null);
  });
});

describe('Issue #35 audio volume, auto-duck & BroadcastChannel lock', () => {
  it('scales volume, mutes at 0%, ducks when unmuted media plays, and claims cross-tab BroadcastChannel', () => {
    const messages = [];
    const gains = [];
    let audioVolume = null;
    const prevBC = globalThis.BroadcastChannel;
    const prevAudio = globalThis.Audio;
    const prevCtx = globalThis.AudioContext;
    const prevDoc = globalThis.document;

    try {
      globalThis.BroadcastChannel = class {
        constructor() {}
        addEventListener() {}
        postMessage(msg) { messages.push(msg); }
      };
      globalThis.AudioContext = class {
        constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
        createOscillator() { return { type: '', frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
        createGain() {
          return {
            gain: {
              setValueAtTime: (v) => gains.push(v),
              exponentialRampToValueAtTime() {},
            },
            connect() {},
          };
        }
      };
      globalThis.Audio = class {
        constructor() { this.volume = 1; }
        addEventListener() {}
        removeEventListener() {}
        pause() {}
        play() { audioVolume = this.volume; return Promise.resolve(); }
      };

      // 0% volume mutes completely
      globalThis.document = { querySelectorAll: () => [] };
      playCompanionAudio({ id: 'miku', audioList: ['a.mp3'] }, 0, true, { volume: 0 });
      assert.equal(audioVolume, null);

      // 50% volume with no playing media
      playCompanionAudio({ id: 'miku', audioList: ['a.mp3'] }, 0, true, { volume: 50 });
      assert.ok(Math.abs(audioVolume - 0.95 * 0.5) < 0.001);
      assert.equal(messages[0]?.type, 'CLAIM_AUDIO');

      // Playing unmuted video triggers 0.25x auto-duck
      globalThis.document = {
        querySelectorAll: () => [{ paused: false, ended: false, muted: false, volume: 0.8 }],
      };
      assert.equal(isPageMediaPlaying(), true);
      playAnimeChime('miku', { volume: 100 });
      assert.ok(Math.abs(gains[0] - 0.06 * 0.25) < 0.0001);
    } finally {
      globalThis.BroadcastChannel = prevBC;
      globalThis.Audio = prevAudio;
      globalThis.AudioContext = prevCtx;
      globalThis.document = prevDoc;
    }
  });
});

describe('Issue #35 magnetic snap, fullscreen auto-hide & idle dim', () => {
  it('snaps coordinates within 36px of edges/corners', () => {
    assert.deepEqual(snapCoordsToEdge(32, 30, 68, 1000, 800), { left: 10, top: 10 });
    assert.deepEqual(snapCoordsToEdge(900, 700, 68, 1000, 800), { left: 922, top: 722 });
    assert.deepEqual(snapCoordsToEdge(400, 300, 68, 1000, 800), { left: 400, top: 300 });
  });

  it('defines fullscreen auto-hide and sleep/idle CSS rules', () => {
    const css = fs.readFileSync('src/content/companion-styles.js', 'utf8');
    assert.match(css, /:host\(\.is-fullscreen-hidden\)\s*\{\s*display:\s*none\s*!important;/);
    assert.match(css, /:host\(\.is-sleeping\)/);
  });
});
