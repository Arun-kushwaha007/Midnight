import { resolveCompanion } from '../utils/buddies.js';
import { playCompanionAudio, stopCompanionAudio } from '../utils/audio.js';
import { BUDDY_ID, isTopFrame } from './dom-helpers.js';
import { COMPANION_CSS } from './companion-styles.js';

let buddyDismissed = false;
let lastCompanionChoice;
let buddyBubbleTimer = null;
let heartTimer = null;
let clickSuppressTimer = null;
let quoteIndex = 0;
let resizeHandler = null;
let activeBuddyContext = null;

function getViewportSize() {
  const docEl = globalThis.document?.documentElement;
  const width = docEl?.clientWidth || globalThis.window?.innerWidth || 0;
  const height = docEl?.clientHeight || globalThis.window?.innerHeight || 0;
  return { width, height };
}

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
  const { width: winW, height: winH } = getViewportSize();
  const width = host.offsetWidth || fallbackSize;
  const height = host.offsetHeight || fallbackSize;
  const maxX = Math.max(10, winW - width - 10);
  const maxY = Math.max(10, winH - height - 10);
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
  if (resizeHandler) {
    globalThis.window?.removeEventListener?.('resize', resizeHandler);
    globalThis.window?.visualViewport?.removeEventListener?.('resize', resizeHandler);
    resizeHandler = null;
  }
  activeBuddyContext = null;
  stopCompanionAudio();
  document.getElementById(BUDDY_ID)?.remove();
}

function positionBubble(host, bubble) {
  bubble.style.left = '';
  bubble.style.right = '';
  bubble.style.setProperty?.('--midnight-tail-left', '');
  bubble.style.setProperty?.('--midnight-tail-right', '');

  const rect = host.getBoundingClientRect();
  const { width: winW } = getViewportSize();
  const onLeft = rect.left + rect.width / 2 < winW / 2;
  host.classList.toggle('bubble-on-left', onLeft);
  host.classList.toggle('bubble-below', rect.top < 120);

  const bRect = bubble.getBoundingClientRect();
  if (bRect.left < 10) {
    bubble.style.left = `${10 - rect.left}px`;
    bubble.style.right = 'auto';
  } else if (bRect.right > winW - 10) {
    bubble.style.right = `${rect.right - (winW - 10)}px`;
    bubble.style.left = 'auto';
  }

  // Keep the bubble arrow pointing at the companion's horizontal center after clamping.
  const finalRect = bubble.getBoundingClientRect();
  const centerOffset = rect.left + rect.width / 2 - finalRect.left - 5;
  const maxTail = Math.max(12, (finalRect.width || 120) - 22);
  const clampedTail = Math.max(12, Math.min(maxTail, centerOffset));
  bubble.style.setProperty?.('--midnight-tail-left', `${Math.round(clampedTail)}px`);
  bubble.style.setProperty?.('--midnight-tail-right', 'auto');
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

  playCompanionAudio(buddy, idx, settings?.companionVoice !== false);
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
    if (host.style.left && host.style.top) {
      clampHostPosition(host, parseFloat(host.style.left), parseFloat(host.style.top), buddySize);
    }
    if (activeBuddyContext) {
      activeBuddyContext.buddy = buddy;
      activeBuddyContext.theme = theme;
      activeBuddyContext.settings = settings;
      activeBuddyContext.buddySize = buddySize;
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
    btn.setPointerCapture?.(e.pointerId);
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
    btn.releasePointerCapture?.(e.pointerId);
    suppressTrailingClick();
    if (!hasMoved) activateBuddy();
  });

  btn.addEventListener('pointercancel', (e) => {
    if (!isDragging) return;
    isDragging = false;
    btn.releasePointerCapture?.(e.pointerId);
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

  mountTarget.appendChild(host);
}
