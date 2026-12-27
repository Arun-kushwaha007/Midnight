const SNAP_THRESHOLD_PX = 36;

/**
 * Return the active visual viewport dimensions, preferring layout clientWidth/clientHeight.
 * @returns {{ width: number, height: number }}
 */
export function getViewportSize() {
  const docEl = globalThis.document?.documentElement;
  const width = docEl?.clientWidth || globalThis.window?.innerWidth || 0;
  const height = docEl?.clientHeight || globalThis.window?.innerHeight || 0;
  return { width, height };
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

/**
 * Magnetically snap coordinates near viewport edges/corners (within SNAP_THRESHOLD_PX).
 * @param {number} left
 * @param {number} top
 * @param {number} size
 * @param {number} winW
 * @param {number} winH
 * @returns {{ left: number, top: number }}
 */
export function snapCoordsToEdge(left, top, size, winW, winH) {
  const maxX = Math.max(10, winW - size - 10);
  const maxY = Math.max(10, winH - size - 10);
  let nextX = Math.max(10, Math.min(maxX, left));
  let nextY = Math.max(10, Math.min(maxY, top));
  if (nextX - 10 <= SNAP_THRESHOLD_PX) nextX = 10;
  else if (maxX - nextX <= SNAP_THRESHOLD_PX) nextX = maxX;
  if (nextY - 10 <= SNAP_THRESHOLD_PX) nextY = 10;
  else if (maxY - nextY <= SNAP_THRESHOLD_PX) nextY = maxY;
  return { left: nextX, top: nextY };
}

/**
 * Restore saved fractional coordinates onto the companion host if viewport size is known.
 * @param {HTMLElement} host
 * @param {{ xRatio: number, yRatio: number } | null | undefined} coords
 * @param {number} buddySize
 */
export function applySavedCoords(host, coords, buddySize) {
  if (!coords) return;
  const { width: winW, height: winH } = getViewportSize();
  if (winW <= 0 || winH <= 0) return;
  clampHostPosition(
    host,
    coords.xRatio * Math.max(0, winW - buddySize),
    coords.yRatio * Math.max(0, winH - buddySize),
    buddySize,
  );
}

/**
 * Position the speech bubble and align its arrow tail to the companion center.
 * @param {HTMLElement} host
 * @param {HTMLElement} bubble
 */
export function positionBubble(host, bubble) {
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

  const finalRect = bubble.getBoundingClientRect();
  const centerOffset = rect.left + rect.width / 2 - finalRect.left - 5;
  const maxTail = Math.max(12, (finalRect.width || 120) - 22);
  const clampedTail = Math.max(12, Math.min(maxTail, centerOffset));
  bubble.style.setProperty?.('--midnight-tail-left', `${Math.round(clampedTail)}px`);
  bubble.style.setProperty?.('--midnight-tail-right', 'auto');
}
