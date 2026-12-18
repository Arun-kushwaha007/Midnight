/**
 * Schedule a callback for the next animation frame (with setTimeout fallback for tests).
 * @param {() => void} fn
 * @returns {number}
 */
export function scheduleFrame(fn) {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(fn);
  }
  return globalThis.setTimeout(fn, 0);
}

/**
 * Cancel a previously scheduled animation frame.
 * @param {number | null} id
 */
export function cancelFrame(id) {
  if (id === null) return;
  if (typeof globalThis.cancelAnimationFrame === 'function') {
    globalThis.cancelAnimationFrame(id);
  } else {
    globalThis.clearTimeout(id);
  }
}
