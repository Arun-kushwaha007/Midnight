export const EARLY_STYLE_ID = 'midnight-early-style';
export const ENGINE_STYLE_ID = 'midnight-engine-style';

/**
 * Return true when executing in the top-level browsing context (not an iframe).
 * @returns {boolean}
 */
export function isTopFrame() {
  try {
    return globalThis.window === globalThis.top;
  } catch {
    return false;
  }
}

/**
 * Normalize a hostname by trimming, lowercasing, stripping trailing dots,
 * and removing repeated leading `www.` prefixes.
 * @param {string} host
 * @returns {string}
 */
export function normalizeDomain(host) {
  return typeof host === 'string'
    ? host.trim().toLowerCase().replace(/\.+$/, '').replace(/^(?:www\.)+/, '')
    : '';
}

/**
 * Collect relevant hostnames for the current frame (and top/ancestor frame when in an iframe).
 * Includes `'file://'` for local file documents so per-site toggles work on local files.
 * @returns {string[]}
 */
export function getFrameHostnames() {
  const hosts = new Set();
  if (globalThis.location?.protocol === 'file:') {
    hosts.add('file://');
  }
  const selfHost = normalizeDomain(globalThis.location?.hostname);
  if (selfHost) hosts.add(selfHost);

  try {
    if (globalThis.top?.location?.protocol === 'file:') hosts.add('file://');
    const topHost = normalizeDomain(globalThis.top?.location?.hostname);
    if (topHost) hosts.add(topHost);
  } catch {
    // Cross-origin top frame: fall back to ancestorOrigins / referrer below.
  }

  try {
    const origin = globalThis.location?.ancestorOrigins?.[0];
    if (origin && origin !== 'null') {
      const host = normalizeDomain(new URL(origin).hostname);
      if (host) hosts.add(host);
    } else if (!isTopFrame() && globalThis.document?.referrer) {
      const host = normalizeDomain(new URL(globalThis.document.referrer).hostname);
      if (host) hosts.add(host);
    }
  } catch {
    // Ignore malformed origin/referrer URLs.
  }

  return [...hosts];
}

/**
 * Check whether any hostname for the current frame appears in a domain list (ignoring `www.`).
 * @param {string[] | undefined} list
 * @returns {boolean}
 */
export function isSiteInList(list) {
  if (!Array.isArray(list) || list.length === 0) return false;
  const frameHosts = getFrameHostnames();
  if (frameHosts.length === 0) return false;
  const normalizedList = new Set(
    list.map((item) => (item === 'file://' ? 'file://' : normalizeDomain(item))).filter(Boolean),
  );
  return frameHosts.some((host) => normalizedList.has(host));
}
