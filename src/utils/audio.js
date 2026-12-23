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
let sharedAudioCtx = null;
let activeUtterance = null;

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
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore pause errors.
    }
    activeAudio = null;
  }
  cancelActiveUtterance();
}

/**
 * Play a cute synthesized anime chime via a reused Web Audio API context.
 * @param {string} buddyId
 */
export function playAnimeChime(buddyId) {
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

      gain.gain.setValueAtTime(0.06, now + idx * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.05 + 0.32);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.05);
      osc.stop(now + idx * 0.05 + 0.33);
    });
  } catch {
    // Web Audio may be restricted or unsupported; fail gracefully.
  }
}

/**
 * Speak Japanese text using Web Speech Synthesis API.
 * @param {string} text
 * @param {number} pitch
 */
export function speakJapanese(text, pitch = 1.3) {
  try {
    if (!globalThis.speechSynthesis) return;

    cancelActiveUtterance();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.pitch = Math.max(0.7, Math.min(2, pitch));
    utterance.rate = 1.05;
    utterance.volume = 0.85;

    const clearUtterance = () => {
      if (activeUtterance === utterance) activeUtterance = null;
    };
    utterance.onend = clearUtterance;
    utterance.onerror = clearUtterance;

    const voices = globalThis.speechSynthesis.getVoices();
    const jaVoice = voices.find((v) => v.lang === 'ja-JP' || v.lang.startsWith('ja'));
    if (jaVoice) {
      utterance.voice = jaVoice;
    }

    activeUtterance = utterance;
    globalThis.speechSynthesis.speak(utterance);
  } catch {
    activeUtterance = null;
    // Speech synthesis unavailable or voice not ready; fail gracefully.
  }
}

function fallbackSpeech(buddy, quoteIndex) {
  playAnimeChime(buddy.id);
  const jaQuotes = buddy.japanese?.length ? buddy.japanese : [];
  if (jaQuotes.length > 0) {
    const jaText = jaQuotes[quoteIndex % jaQuotes.length];
    const pitch = PITCH_MAP[buddy.id] ?? 1.3;
    speakJapanese(jaText, pitch);
  }
}

/**
 * Play authentic anime seiyuu voice audio clip or synthesized fallback if enabled.
 * Stops previous audio to prevent overlapping.
 * @param {object} buddy
 * @param {number} quoteIndex
 * @param {boolean} voiceEnabled
 */
export function playCompanionAudio(buddy, quoteIndex = 0, voiceEnabled = true) {
  stopCompanionAudio();
  if (!voiceEnabled || !buddy) return;

  // Warm up Chromium's asynchronous voice list lazily when voice playback is requested.
  try {
    globalThis.speechSynthesis?.getVoices?.();
  } catch {
    // Ignore if speechSynthesis is restricted.
  }

  const audioList = buddy.audioList?.length
    ? buddy.audioList
    : (buddy.audio ? [buddy.audio] : []);

  if (audioList.length > 0 && typeof Audio !== 'undefined') {
    const audioPath = audioList[quoteIndex % audioList.length];
    try {
      const getUrl = (globalThis.browser ?? globalThis.chrome)?.runtime?.getURL;
      const audioUrl = getUrl ? getUrl(audioPath) : audioPath;
      const audio = new Audio(audioUrl);
      audio.volume = 0.95;
      activeAudio = audio;
      audio.addEventListener('ended', () => {
        if (activeAudio === audio) activeAudio = null;
      });
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch((err) => {
          if (err?.name === 'AbortError' || activeAudio !== audio) return;
          fallbackSpeech(buddy, quoteIndex);
        });
      }
      return;
    } catch {
      // Audio element playback failed; use speech fallback
    }
  }

  fallbackSpeech(buddy, quoteIndex);
}
