/**
 * Web Audio and Web Speech synthesizer for anime companion interactions.
 */

const PITCH_MAP = {
  demonslayer: 1.4,
  rezero: 1.3,
  zerotwo: 1.25,
  megumin: 1.35,
  dragonmaid: 1.55,
  bunny: 1.2,
  miku: 1.4,
  eva: 1.15,
  sao: 1.3,
  killlakill: 1.1,
  jjk: 0.88,
  spyxfamily: 1.6,
  chainsawman: 1.5,
  ghibli: 0.8,
};

const CHIME_FREQS = {
  kawaii: [523.25, 659.25, 783.99, 1046.5],
  power: [440.0, 554.37, 659.25, 880.0],
  gentle: [392.0, 493.88, 587.33, 783.99],
};

let activeAudio = null;
let cleanupActiveAudio = null;
let sharedAudioCtx = null;
let activeUtterance = null;
let voicesListenerAttached = false;
let cachedVoices = [];
let audioChannel = null;
const tabAudioToken = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function getAudioChannel() {
  if (audioChannel) return audioChannel;
  if (typeof BroadcastChannel !== 'function') return null;
  try {
    audioChannel = new BroadcastChannel('midnight-audio-lock');
    audioChannel.unref?.();
    audioChannel.addEventListener?.('message', (ev) => {
      if (ev?.data?.type === 'CLAIM_AUDIO' && ev.data.token !== tabAudioToken) {
        stopCompanionAudio();
      }
    });
  } catch {
    audioChannel = null;
  }
  return audioChannel;
}

function claimCrossTabAudio() {
  try {
    getAudioChannel()?.postMessage?.({ type: 'CLAIM_AUDIO', token: tabAudioToken });
  } catch {
    // Ignore BroadcastChannel errors in restricted contexts.
  }
}

export function isPageMediaPlaying() {
  try {
    const nodes = globalThis.document?.querySelectorAll?.('video, audio');
    if (!nodes) return false;
    for (const el of nodes) {
      if (!el.paused && !el.ended && !el.muted && (el.volume ?? 1) > 0) return true;
    }
  } catch {
    // Ignore query errors.
  }
  return false;
}

function resolveVolumeFactor(volumePercent = 85) {
  const num = Number(volumePercent);
  const clamped = Number.isFinite(num) ? Math.min(100, Math.max(0, num)) : 85;
  const duck = isPageMediaPlaying() ? 0.25 : 1;
  return (clamped / 100) * duck;
}

function refreshVoices() {
  try {
    cachedVoices = globalThis.speechSynthesis?.getVoices?.() ?? [];
  } catch {
    cachedVoices = [];
  }
  return cachedVoices;
}

function ensureVoicesListener() {
  if (voicesListenerAttached) return;
  try {
    const synth = globalThis.speechSynthesis;
    if (synth?.addEventListener) {
      synth.addEventListener('voiceschanged', refreshVoices);
      voicesListenerAttached = true;
    }
  } catch {
    // Ignore if speechSynthesis is restricted.
  }
}

function cancelActiveUtterance() {
  if (!activeUtterance) return;
  activeUtterance = null;
  try {
    globalThis.speechSynthesis?.cancel?.();
  } catch {
    // Ignore speechSynthesis errors.
  }
}

/**
 * Stop any currently playing companion audio clip or extension-owned speech synthesis.
 */
export function stopCompanionAudio() {
  if (cleanupActiveAudio) {
    cleanupActiveAudio();
    cleanupActiveAudio = null;
  }
  if (activeAudio) {
    const audio = activeAudio;
    activeAudio = null;
    try {
      audio.pause();
      audio.currentTime = 0;
      audio.removeAttribute?.('src');
      audio.load?.();
    } catch {
      // Ignore pause/reset errors.
    }
  }
  cancelActiveUtterance();
}

/**
 * Play a cute synthesized anime chime via a reused Web Audio API context.
 * @param {string} buddyId
 */
export function playAnimeChime(buddyId, opts = {}) {
  const factor = resolveVolumeFactor(opts?.volume ?? 85);
  if (factor <= 0) return;
  try {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new AudioContextClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume?.().catch(() => {});
    }

    const ctx = sharedAudioCtx;
    const now = ctx.currentTime;
    const toneType = ['jjk', 'killlakill', 'megumin'].includes(buddyId)
      ? 'power'
      : ['ghibli', 'eva', 'bunny'].includes(buddyId)
        ? 'gentle'
        : 'kawaii';
    const freqs = CHIME_FREQS[toneType];

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.05);

      gain.gain.setValueAtTime(0.06 * factor, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        try {
          osc.disconnect?.();
          gain.disconnect?.();
        } catch {
          // Ignore disconnect errors.
        }
      };

      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.33);
    });
  } catch {
    // Web Audio may be restricted or unsupported; fail gracefully.
  }
}

/**
 * Speak Japanese text using Web Speech Synthesis API.
 * Skips speech if voices are loaded and no Japanese voice is available.
 * @param {string} text
 * @param {number} pitch
 */
export function speakJapanese(text, pitch = 1.3, opts = {}) {
  const factor = resolveVolumeFactor(opts?.volume ?? 85);
  if (factor <= 0) return;
  try {
    if (!globalThis.speechSynthesis) return;

    ensureVoicesListener();
    const voices = refreshVoices();
    const jaVoice = voices.find((v) => v.lang === 'ja-JP' || v.lang?.startsWith('ja'));
    if (voices.length > 0 && !jaVoice) {
      return;
    }

    cancelActiveUtterance();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.pitch = Math.max(0.7, Math.min(2, pitch));
    utterance.rate = 1.05;
    utterance.volume = 0.85 * factor;
    if (jaVoice) {
      utterance.voice = jaVoice;
    }

    const clearUtterance = () => {
      if (activeUtterance === utterance) activeUtterance = null;
    };
    utterance.onend = clearUtterance;
    utterance.onerror = clearUtterance;

    activeUtterance = utterance;
    globalThis.speechSynthesis.speak(utterance);
  } catch {
    activeUtterance = null;
    // Speech synthesis unavailable or voice not ready; fail gracefully.
  }
}

function fallbackSpeech(buddy, quoteIndex, opts) {
  playAnimeChime(buddy.id, opts);
  const jaQuotes = buddy.japanese?.length ? buddy.japanese : [];
  if (jaQuotes.length > 0) {
    const jaText = jaQuotes[quoteIndex % jaQuotes.length];
    const pitch = PITCH_MAP[buddy.id] ?? 1.3;
    speakJapanese(jaText, pitch, opts);
  }
}

/**
 * Play authentic anime seiyuu voice audio clip or synthesized fallback if enabled.
 * Stops previous audio to prevent overlapping.
 * @param {object} buddy
 * @param {number} quoteIndex
 * @param {boolean} voiceEnabled
 * @param {{ volume?: number }} [opts]
 */
export function playCompanionAudio(buddy, quoteIndex = 0, voiceEnabled = true, opts = {}) {
  stopCompanionAudio();
  if (!voiceEnabled || !buddy) return;
  const factor = resolveVolumeFactor(opts?.volume ?? 85);
  if (factor <= 0) return;
  claimCrossTabAudio();

  // Warm up Chromium's asynchronous voice list lazily when voice playback is requested.
  ensureVoicesListener();
  refreshVoices();

  const audioList = buddy.audioList?.length
    ? buddy.audioList
    : (buddy.audio ? [buddy.audio] : []);

  if (audioList.length > 0 && typeof Audio !== 'undefined') {
    const audioPath = audioList[quoteIndex % audioList.length];
    try {
      const getUrl = (globalThis.browser ?? globalThis.chrome)?.runtime?.getURL;
      const audioUrl = getUrl ? getUrl(audioPath) : audioPath;
      const audio = new Audio(audioUrl);
      audio.volume = 0.95 * factor;
      activeAudio = audio;
      let fellBack = false;

      const onEnded = () => {
        if (activeAudio === audio) {
          cleanupActiveAudio?.();
          cleanupActiveAudio = null;
          activeAudio = null;
        }
      };
      const onError = () => {
        if (activeAudio !== audio || fellBack) return;
        fellBack = true;
        cleanupActiveAudio?.();
        cleanupActiveAudio = null;
        activeAudio = null;
        fallbackSpeech(buddy, quoteIndex, opts);
      };

      audio.addEventListener('ended', onEnded);
      audio.addEventListener('error', onError);
      cleanupActiveAudio = () => {
        audio.removeEventListener?.('ended', onEnded);
        audio.removeEventListener?.('error', onError);
      };

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (err?.name === 'AbortError' || err?.name === 'NotAllowedError' || activeAudio !== audio || fellBack) {
            if (err?.name === 'NotAllowedError' && activeAudio === audio) {
              cleanupActiveAudio?.();
              cleanupActiveAudio = null;
              activeAudio = null;
            }
            return;
          }
          fellBack = true;
          cleanupActiveAudio?.();
          cleanupActiveAudio = null;
          activeAudio = null;
          fallbackSpeech(buddy, quoteIndex, opts);
        });
      }
      return;
    } catch {
      // Audio element playback failed; use speech fallback
    }
  }

  fallbackSpeech(buddy, quoteIndex, opts);
}
