import { resolveCompanion } from '../utils/buddies.js';
import { playCompanionAudio, playAnimeChime, stopCompanionAudio } from '../utils/audio.js';
import { saveSettings } from '../utils/storage.js';
import { BUDDY_ID, isTopFrame } from './dom-helpers.js';
import { COMPANION_CSS } from './companion-styles.js';
import {
  getViewportSize,
  clampHostPosition,
  snapCoordsToEdge,
  applySavedCoords,
  positionBubble,
} from './companion-position.js';

export { clampHostPosition, snapCoordsToEdge };

const IDLE_SLEEP_MS = 45000;

let buddyDismissed = false;
let lastCompanionChoice;
let lastCompanionCoords;
let buddyBubbleTimer = null;
let heartTimer = null;
let clickSuppressTimer = null;
let idleSleepTimer = null;
let quoteIndex = 0;
let resizeHandler = null;
let fullscreenHandler = null;
let activeBuddyContext = null;

/**
 * Reset companion dismissed state (used on full engine teardown).
 */
export function resetBuddyDismissed() {
  buddyDismissed = false;
}

function resetIdleSleep(host) {
  if (idleSleepTimer !== null) {
    globalThis.clearTimeout(idleSleepTimer);
    idleSleepTimer = null;
  }
  host?.classList?.remove('is-sleeping');
  idleSleepTimer = globalThis.setTimeout(() => {
    host?.classList?.add('is-sleeping');
    idleSleepTimer = null;
  }, IDLE_SLEEP_MS);
}

function syncFullscreenState(host) {
  host?.classList?.toggle('is-fullscreen-hidden', Boolean(globalThis.document?.fullscreenElement));
}

/**
 * Show a gentle study/break reminder bubble on the active companion.
 * @param {'break' | 'focus'} [phase='break']
 */
export function showStudyBreakBubble(phase = 'break') {
  const ctx = activeBuddyContext;
  if (!ctx?.host || !ctx?.shadowRoot) return;
  const root = ctx.shadowRoot;
  let bubble = root.querySelector('.midnight-buddy-bubble');
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'midnight-buddy-bubble';
    bubble.setAttribute('role', 'status');
    bubble.setAttribute('aria-live', 'polite');
    root.appendChild(bubble);
  }
  bubble.replaceChildren();
  const titleEl = document.createElement('div');
  titleEl.className = 'midnight-bubble-ja';
  titleEl.textContent = phase === 'focus' ? 'Study Time' : 'Break Time';
  const msgEl = document.createElement('div');
  msgEl.className = 'midnight-bubble-en';
  msgEl.textContent = phase === 'focus'
    ? 'Ready for another focused session?'
    : 'Stretch your eyes and drink some water.';
  bubble.append(titleEl, msgEl);
  positionBubble(ctx.host, bubble);
  resetIdleSleep(ctx.host);
  if (ctx.settings?.companionVoice !== false) {
    playAnimeChime(ctx.buddy?.id, { volume: ctx.settings?.companionVolume ?? 85 });
  }
  if (buddyBubbleTimer !== null) globalThis.clearTimeout(buddyBubbleTimer);
  buddyBubbleTimer = globalThis.setTimeout(() => {
    bubble?.remove();
    buddyBubbleTimer = null;
  }, 6000);
}

function parseSvgNode(svgMarkup) {
  if (typeof DOMParser !== 'function') return null;
  const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
  const root = doc?.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') return null;
  return document.importNode(root, true);
}

function clearBubble() {
  if (buddyBubbleTimer !== null) {
    globalThis.clearTimeout(buddyBubbleTimer);
    buddyBubbleTimer = null;
  }
  activeBuddyContext?.shadowRoot?.querySelector?.('.midnight-buddy-bubble')?.remove?.();
}

/**
 * Remove the on-page anime companion, cancel timers/listeners, and stop audio.
 */
export function removeAnimeBuddy() {
  clearBubble();
  if (heartTimer !== null) {
    globalThis.clearTimeout(heartTimer);
    heartTimer = null;
  }
  if (clickSuppressTimer !== null) {
    globalThis.clearTimeout(clickSuppressTimer);
    clickSuppressTimer = null;
  }
  if (idleSleepTimer !== null) {
    globalThis.clearTimeout(idleSleepTimer);
    idleSleepTimer = null;
  }
  if (resizeHandler) {
    globalThis.window?.removeEventListener?.('resize', resizeHandler);
    globalThis.window?.visualViewport?.removeEventListener?.('resize', resizeHandler);
    resizeHandler = null;
  }
  if (fullscreenHandler) {
    globalThis.document?.removeEventListener?.('fullscreenchange', fullscreenHandler);
    fullscreenHandler = null;
  }
  activeBuddyContext = null;
  stopCompanionAudio();
  document.getElementById(BUDDY_ID)?.remove();
}

function triggerBuddyInteraction(host, root, buddy, theme, settings) {
  let bubble = root.querySelector('.midnight-buddy-bubble');
  if (!bubble) {
    bubble = document.createElement('div');
    bubble.className = 'midnight-buddy-bubble';
    bubble.setAttribute('role', 'status');
    bubble.setAttribute('aria-live', 'polite');
    root.appendChild(bubble);
  }
  bubble.classList.remove('is-animated');

  const quotes = buddy.quotes?.length ? buddy.quotes : [buddy.quote ?? `${theme.name} ✨`];
  const jaQuotes = buddy.japanese?.length ? buddy.japanese : [];
  const idx = quoteIndex;
  const quote = quotes[idx % quotes.length];
  const ja = jaQuotes.length ? jaQuotes[idx % jaQuotes.length] : '';

  bubble.replaceChildren();
  if (ja) {
    const jaEl = document.createElement('div');
    jaEl.className = 'midnight-bubble-ja';
    jaEl.textContent = ja;
    bubble.appendChild(jaEl);
  }
  const enEl = document.createElement('div');
  enEl.className = 'midnight-bubble-en';
  enEl.textContent = quote;
  bubble.appendChild(enEl);

  positionBubble(host, bubble);
  bubble.classList.add('is-animated');

  playCompanionAudio(buddy, idx, settings?.companionVoice !== false, { volume: settings?.companionVolume ?? 85 });
  resetIdleSleep(host);
  quoteIndex += 1;

  if (heartTimer !== null) {
    globalThis.clearTimeout(heartTimer);
    heartTimer = null;
  }
  root.querySelectorAll('.midnight-buddy-heart').forEach((h) => h.remove());
  const heart = document.createElement('span');
  heart.className = 'midnight-buddy-heart';
  heart.setAttribute('aria-hidden', 'true');
  const symbols = ['💖', '✨', '⭐', '🌸', '🍭'];
  heart.textContent = symbols[Math.floor(Math.random() * symbols.length)];
  root.appendChild(heart);
  heartTimer = globalThis.setTimeout(() => {
    heart.remove();
    heartTimer = null;
  }, 1200);

  if (buddyBubbleTimer !== null) globalThis.clearTimeout(buddyBubbleTimer);
  buddyBubbleTimer = globalThis.setTimeout(() => {
    bubble?.remove();
    buddyBubbleTimer = null;
  }, 3200);
}

/**
 * Mount, update, or remove the interactive anime companion inside an isolated Shadow DOM host.
 * @param {boolean} isActive
 * @param {ReturnType<import('../themes.js').getTheme>} theme
 * @param {object | null} settings
 */
export function syncAnimeBuddy(isActive, theme, settings) {
  if (!isTopFrame() || settings?.companionEnabled === false) {
    resetBuddyDismissed();
    lastCompanionChoice = settings?.companionId;
    removeAnimeBuddy();
    return;
  }
  const nextChoice = settings?.companionId ?? 'auto';
  if (lastCompanionChoice !== undefined && nextChoice !== lastCompanionChoice) {
    resetBuddyDismissed();
  }
  lastCompanionChoice = nextChoice;

  const mountTarget = document.documentElement ?? document.body;
  const buddy = resolveCompanion(settings?.companionId, theme?.id);
  if (!isActive || buddyDismissed || !buddy || !mountTarget) {
    removeAnimeBuddy();
    return;
  }

  let host = document.getElementById(BUDDY_ID);
  const buddySize = Number(settings?.companionSize) || 68;
  const buddyKey = `${buddy.id}-${settings?.companionPosition}`;
  if (host?.dataset.buddyKey === buddyKey) {
    host.style.setProperty('--midnight-buddy-size', `${buddySize}px`);
    if (settings?.companionCoords === null && lastCompanionCoords) {
      host.style.left = '';
      host.style.top = '';
      host.style.right = '';
      host.style.bottom = '';
    } else if (host.style.left && host.style.top) {
      clampHostPosition(host, parseFloat(host.style.left), parseFloat(host.style.top), buddySize);
    } else {
      applySavedCoords(host, settings?.companionCoords, buddySize);
    }
    lastCompanionCoords = settings?.companionCoords ?? null;
    if (activeBuddyContext) {
      activeBuddyContext.buddy = buddy;
      activeBuddyContext.theme = theme;
      activeBuddyContext.settings = settings;
      activeBuddyContext.buddySize = buddySize;
    }
    return;
  }
  lastCompanionCoords = settings?.companionCoords ?? null;
  removeAnimeBuddy();

  host = document.createElement('div');
  host.id = BUDDY_ID;
  host.dataset.buddyKey = buddyKey;
  if (settings?.companionPosition === 'bottom-left') {
    host.classList.add('is-bottom-left');
  }
  host.style.setProperty('--midnight-buddy-size', `${buddySize}px`);

  const shadowRoot = typeof host.attachShadow === 'function'
    ? host.attachShadow({ mode: 'closed' })
    : host;
  activeBuddyContext = { host, shadowRoot, buddy, theme, settings, buddySize };

  const styleEl = document.createElement('style');
  styleEl.textContent = COMPANION_CSS;
  shadowRoot.appendChild(styleEl);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'midnight-buddy-btn';
  btn.setAttribute('aria-label', `${buddy.name} companion`);

  const extApi = globalThis.browser ?? globalThis.chrome;
  if (buddy.asset) {
    const img = document.createElement('img');
    img.src = extApi?.runtime?.getURL ? extApi.runtime.getURL(buddy.asset) : buddy.asset;
    img.alt = buddy.name;
    img.className = 'midnight-buddy-img';
    if (buddy.svg) {
      img.addEventListener('error', () => {
        const svgNode = parseSvgNode(buddy.svg);
        if (svgNode) img.replaceWith(svgNode);
      }, { once: true });
    }
    btn.appendChild(img);
  } else if (buddy.svg) {
    const svgNode = parseSvgNode(buddy.svg);
    if (svgNode) btn.appendChild(svgNode);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'midnight-buddy-close';
  closeBtn.setAttribute('aria-label', 'Hide anime companion');
  closeBtn.textContent = '×';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    buddyDismissed = true;
    removeAnimeBuddy();
  });

  let isDragging = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;
  let hasMoved = false;
  let skipNextClick = false;

  const activateBuddy = () => {
    const ctx = activeBuddyContext ?? { host, shadowRoot, buddy, theme, settings };
    triggerBuddyInteraction(ctx.host, ctx.shadowRoot, ctx.buddy, ctx.theme, ctx.settings);
  };

  const suppressTrailingClick = () => {
    skipNextClick = true;
    if (clickSuppressTimer !== null) globalThis.clearTimeout(clickSuppressTimer);
    clickSuppressTimer = globalThis.setTimeout(() => {
      skipNextClick = false;
      clickSuppressTimer = null;
    }, 120);
  };

  btn.addEventListener('pointerdown', (e) => {
    if (e.target === closeBtn) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    skipNextClick = false;
    isDragging = true;
    hasMoved = false;
    startX = e.clientX;
    startY = e.clientY;
    const rect = host.getBoundingClientRect();
    origX = rect.left;
    origY = rect.top;
    try {
      btn.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic or inactive pointers.
    }
  });

  btn.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMoved = true;
    if (hasMoved) {
      const liveSize = activeBuddyContext?.buddySize ?? buddySize;
      clampHostPosition(host, origX + dx, origY + dy, liveSize);
      const openBubble = shadowRoot.querySelector('.midnight-buddy-bubble');
      if (openBubble) positionBubble(host, openBubble);
    }
  });

  btn.addEventListener('pointerup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    try {
      if (btn.hasPointerCapture?.(e.pointerId) !== false) {
        btn.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // Ignore pointer release errors if capture was already lost.
    }
    suppressTrailingClick();
    if (!hasMoved) {
      activateBuddy();
      return;
    }
    const liveSize = activeBuddyContext?.buddySize ?? buddySize;
    const { width: winW, height: winH } = getViewportSize();
    const rect = host.getBoundingClientRect();
    const snapped = snapCoordsToEdge(rect.left, rect.top, liveSize, winW, winH);
    clampHostPosition(host, snapped.left, snapped.top, liveSize);
    const openBubble = shadowRoot.querySelector('.midnight-buddy-bubble');
    if (openBubble) positionBubble(host, openBubble);
    const denomX = Math.max(1, winW - liveSize);
    const denomY = Math.max(1, winH - liveSize);
    void saveSettings({
      companionCoords: {
        xRatio: Number(Math.min(1, Math.max(0, snapped.left / denomX)).toFixed(4)),
        yRatio: Number(Math.min(1, Math.max(0, snapped.top / denomY)).toFixed(4)),
      },
    }).catch(() => {});
  });

  btn.addEventListener('pointercancel', (e) => {
    if (!isDragging) return;
    isDragging = false;
    try {
      if (btn.hasPointerCapture?.(e.pointerId) !== false) {
        btn.releasePointerCapture?.(e.pointerId);
      }
    } catch {
      // Ignore pointer release errors if capture was already lost.
    }
  });

  btn.addEventListener('lostpointercapture', () => {
    isDragging = false;
  });

  btn.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      clearBubble();
      return;
    }
    if (e.repeat) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      suppressTrailingClick();
      activateBuddy();
    }
  });

  btn.addEventListener('click', (e) => {
    if (e.target === closeBtn) return;
    if (skipNextClick) {
      skipNextClick = false;
      return;
    }
    activateBuddy();
  });

  const wrapper = document.createElement('div');
  wrapper.className = 'midnight-buddy-wrapper';
  wrapper.appendChild(btn);
  wrapper.appendChild(closeBtn);
  shadowRoot.appendChild(wrapper);

  resizeHandler = () => {
    const liveSize = activeBuddyContext?.buddySize ?? buddySize;
    if (host.style.left && host.style.top) {
      clampHostPosition(host, parseFloat(host.style.left), parseFloat(host.style.top), liveSize);
    }
    const openBubble = shadowRoot.querySelector('.midnight-buddy-bubble');
    if (openBubble) positionBubble(host, openBubble);
  };
  globalThis.window?.addEventListener?.('resize', resizeHandler);
  globalThis.window?.visualViewport?.addEventListener?.('resize', resizeHandler);

  applySavedCoords(host, settings?.companionCoords, buddySize);
  syncFullscreenState(host);
  fullscreenHandler = () => syncFullscreenState(host);
  globalThis.document?.addEventListener?.('fullscreenchange', fullscreenHandler);
  resetIdleSleep(host);

  mountTarget.appendChild(host);
}
