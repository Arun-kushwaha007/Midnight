import { resolveCompanion } from '../utils/buddies.js';
import { playCompanionAudio, stopCompanionAudio } from '../utils/audio.js';
import { BUDDY_ID, isTopFrame } from './dom-helpers.js';

const COMPANION_CSS = `
:host {
  position: fixed;
  right: 20px;
  bottom: 20px;
  width: var(--midnight-buddy-size, 68px);
  height: var(--midnight-buddy-size, 68px);
  z-index: 2147483647;
  pointer-events: none;
  font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif;
}
:host(.is-bottom-left) { right: auto; left: 20px; }
.midnight-buddy-wrapper {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: auto;
}
.midnight-buddy-btn {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: 0;
  border: none;
  border-radius: 16px;
  background: transparent;
  cursor: grab;
  user-select: none;
  touch-action: none;
  pointer-events: auto;
  filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.5));
  transition: transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.2s ease;
  opacity: 0.95;
  animation: midnight-float 3.4s ease-in-out infinite;
}
.midnight-buddy-btn:active { cursor: grabbing; }
.midnight-buddy-btn:hover { transform: scale(1.1); opacity: 1; }
.midnight-buddy-btn:focus-visible,
.midnight-buddy-close:focus-visible {
  outline: 2px solid var(--midnight-link, #8be9fd);
  outline-offset: 2px;
}
.midnight-buddy-img {
  filter: none !important;
  width: 100%;
  height: 100%;
  object-fit: contain;
  pointer-events: none;
  display: block;
}
.midnight-buddy-heart {
  position: absolute;
  top: -8px;
  right: 18px;
  font-size: 20px;
  pointer-events: none;
  user-select: none;
  animation: midnight-heart-float 1.2s cubic-bezier(0.2, 0.8, 0.4, 1) forwards;
}
.midnight-buddy-bubble {
  position: absolute;
  bottom: calc(100% + 10px);
  right: 0;
  width: max-content;
  max-width: min(280px, calc(100vw - 28px));
  min-width: 120px;
  padding: 8px 12px;
  border-radius: 14px;
  background-color: var(--midnight-surface, #242142);
  color: var(--midnight-text, #fdf4ff);
  border: 1.5px solid var(--midnight-accent, #f472b6);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  pointer-events: auto;
  white-space: normal;
  word-break: break-word;
  overflow-wrap: break-word;
  box-sizing: border-box;
  z-index: 10;
  transform-origin: bottom right;
}
.midnight-buddy-bubble.is-animated {
  animation: midnight-bubble-pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
}
:host(.bubble-on-left) .midnight-buddy-bubble,
:host(.is-bottom-left) .midnight-buddy-bubble {
  right: auto;
  left: 0;
  transform-origin: bottom left;
}
:host(.bubble-below) .midnight-buddy-bubble {
  bottom: auto;
  top: calc(100% + 10px);
  transform-origin: top right;
}
:host(.bubble-below.bubble-on-left) .midnight-buddy-bubble,
:host(.bubble-below.is-bottom-left) .midnight-buddy-bubble {
  transform-origin: top left;
}
.midnight-bubble-ja {
  font-size: 13px;
  font-weight: 700;
  color: var(--midnight-accent, #f472b6);
  margin-bottom: 3px;
  line-height: 1.35;
  letter-spacing: 0.02em;
  font-family: 'Hiragino Sans', 'Meiryo', 'Segoe UI', sans-serif;
}
.midnight-bubble-en {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--midnight-text, #fdf4ff);
  opacity: 0.95;
  line-height: 1.3;
}
.midnight-buddy-bubble::after {
  content: '';
  position: absolute;
  bottom: -6px;
  right: 22px;
  width: 10px;
  height: 10px;
  background-color: var(--midnight-surface, #242142);
  border-right: 1.5px solid var(--midnight-accent, #f472b6);
  border-bottom: 1.5px solid var(--midnight-accent, #f472b6);
  transform: rotate(45deg);
}
:host(.bubble-on-left) .midnight-buddy-bubble::after,
:host(.is-bottom-left) .midnight-buddy-bubble::after {
  right: auto;
  left: 22px;
}
:host(.bubble-below) .midnight-buddy-bubble::after {
  bottom: auto;
  top: -6px;
  border-right: none;
  border-bottom: none;
  border-left: 1.5px solid var(--midnight-accent, #f472b6);
  border-top: 1.5px solid var(--midnight-accent, #f472b6);
}
.midnight-buddy-close {
  position: absolute;
  top: -6px;
  right: -6px;
  width: 24px;
  height: 24px;
  padding: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--midnight-border, #44475a);
  background-color: var(--midnight-surface, #242142);
  color: var(--midnight-text, #fdf4ff);
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
  opacity: 0;
  pointer-events: auto;
  transition: opacity 0.15s ease;
}
:host(:hover) .midnight-buddy-close,
:host(:focus-within) .midnight-buddy-close,
.midnight-buddy-close:focus-visible {
  opacity: 1;
}
@keyframes midnight-heart-float {
  0% { transform: translateY(0) scale(0.6); opacity: 0; }
  20% { transform: translateY(-8px) scale(1.2); opacity: 1; }
  100% { transform: translateY(-36px) scale(0.85); opacity: 0; }
}
@keyframes midnight-bubble-pop {
  0% { transform: scale(0.85); opacity: 0; }
  100% { transform: scale(1); opacity: 1; }
}
@keyframes midnight-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-5px); }
}
`;

let buddyDismissed = false;
let lastCompanionChoice;
let buddyBubbleTimer = null;
let quoteIndex = 0;
let resizeHandler = null;
let activeBuddyContext = null;

/**
 * Reset companion dismissed state (used on full engine teardown).
 */
export function resetBuddyDismissed() {
  buddyDismissed = false;
}

/**
 * Clamp a dragged companion host within the current viewport bounds.
 * @param {HTMLElement} host
 * @param {number} left
 * @param {number} top
 * @param {number} fallbackSize
 */
export function clampHostPosition(host, left, top, fallbackSize = 68) {
  const width = host.offsetWidth || fallbackSize;
  const height = host.offsetHeight || fallbackSize;
  const maxX = Math.max(10, window.innerWidth - width - 10);
  const maxY = Math.max(10, window.innerHeight - height - 10);
  host.style.left = `${Math.max(10, Math.min(maxX, left))}px`;
  host.style.top = `${Math.max(10, Math.min(maxY, top))}px`;
  host.style.right = 'auto';
  host.style.bottom = 'auto';
}

function parseSvgNode(svgMarkup) {
  if (typeof DOMParser !== 'function') return null;
  const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
  const root = doc?.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'svg') return null;
  return document.importNode(root, true);
}

/**
 * Remove the on-page anime companion, cancel timers/listeners, and stop audio.
 */
export function removeAnimeBuddy() {
  if (buddyBubbleTimer !== null) {
    globalThis.clearTimeout(buddyBubbleTimer);
    buddyBubbleTimer = null;
  }
  if (resizeHandler) {
    globalThis.window?.removeEventListener?.('resize', resizeHandler);
    resizeHandler = null;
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

  bubble.style.left = '';
  bubble.style.right = '';
  const rect = host.getBoundingClientRect();
  const winW = window.innerWidth;
  host.classList.toggle('bubble-on-left', rect.left + rect.width / 2 < winW / 2);
  host.classList.toggle('bubble-below', rect.top < 120);

  const bRect = bubble.getBoundingClientRect();
  if (bRect.left < 10) {
    bubble.style.left = `${10 - rect.left}px`;
    bubble.style.right = 'auto';
  } else if (bRect.right > winW - 10) {
    bubble.style.right = `${rect.right - (winW - 10)}px`;
    bubble.style.left = 'auto';
  }
  bubble.classList.add('is-animated');

  playCompanionAudio(buddy, idx, settings?.companionVoice !== false);
  quoteIndex += 1;

  root.querySelectorAll('.midnight-buddy-heart').forEach((h) => h.remove());
  const heart = document.createElement('span');
  heart.className = 'midnight-buddy-heart';
  const symbols = ['💖', '✨', '⭐', '🌸', '🍭'];
  heart.textContent = symbols[Math.floor(Math.random() * symbols.length)];
  root.appendChild(heart);
  globalThis.setTimeout(() => heart.remove(), 1200);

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

  const buddy = resolveCompanion(settings?.companionId, theme?.id);
  if (!isActive || buddyDismissed || !buddy || !document.body) {
    removeAnimeBuddy();
    return;
  }

  let host = document.getElementById(BUDDY_ID);
  const buddySize = Number(settings?.companionSize) || 68;
  const buddyKey = `${buddy.id}-${settings?.companionPosition}`;
  if (host?.dataset.buddyKey === buddyKey) {
    host.style.setProperty('--midnight-buddy-size', `${buddySize}px`);
    if (host.style.left && host.style.top) {
      clampHostPosition(host, parseFloat(host.style.left), parseFloat(host.style.top), buddySize);
    }
    if (activeBuddyContext) {
      activeBuddyContext.buddy = buddy;
      activeBuddyContext.theme = theme;
      activeBuddyContext.settings = settings;
    }
    return;
  }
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
  activeBuddyContext = { host, shadowRoot, buddy, theme, settings };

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
    globalThis.setTimeout(() => { skipNextClick = false; }, 50);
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
    btn.setPointerCapture?.(e.pointerId);
  });

  btn.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) hasMoved = true;
    if (hasMoved) {
      clampHostPosition(host, origX + dx, origY + dy, buddySize);
    }
  });

  btn.addEventListener('pointerup', (e) => {
    if (!isDragging) return;
    isDragging = false;
    btn.releasePointerCapture?.(e.pointerId);
    suppressTrailingClick();
    if (!hasMoved) {
      activateBuddy();
    }
  });

  btn.addEventListener('pointercancel', (e) => {
    if (!isDragging) return;
    isDragging = false;
    btn.releasePointerCapture?.(e.pointerId);
  });

  btn.addEventListener('keydown', (e) => {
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
    if (host.style.left && host.style.top) {
      clampHostPosition(host, parseFloat(host.style.left), parseFloat(host.style.top), buddySize);
    }
  };
  globalThis.window?.addEventListener?.('resize', resizeHandler);

  document.body.appendChild(host);
}
