import { getTheme } from '../themes.js';
import { resolveCompanion } from '../utils/buddies.js';
import { resolveEffectiveEnabled } from '../utils/settings-rules.js';
import { isHostInList, applyPopupTheme } from './popup-helpers.js';

/**
 * Safely parse an inline SVG markup string into a 36x36 preview node.
 * @param {string} svg
 * @returns {Element | null}
 */
export function createSvgPreview(svg) {
  if (!svg || typeof DOMParser !== 'function') return null;
  const svgDoc = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const svgRoot = svgDoc?.documentElement;
  if (svgRoot?.tagName?.toLowerCase() !== 'svg') return null;
  const imported = document.importNode(svgRoot, true);
  imported.setAttribute('width', '36');
  imported.setAttribute('height', '36');
  return imported;
}

/**
 * Update the popup's live mini-browser preview card, theme variables, and companion thumbnail.
 */
export function renderPopupPreview({
  settings,
  activeHostname,
  pageStatus,
  defaultMediaNodes,
  els,
}) {
  const { previewViewport, previewMedia, previewThemeName, previewBadge, statusCaption } = els;
  const theme = getTheme(settings.themeId);
  applyPopupTheme(theme);

  const isSettingOn = resolveEffectiveEnabled(settings);
  const isSiteExcluded = Boolean(activeHostname && isHostInList(settings.disabledSites, activeHostname));
  const isPausedDark = Boolean(
    isSettingOn &&
    pageStatus?.alreadyDark &&
    activeHostname &&
    !isSiteExcluded &&
    !isHostInList(settings.forcedSites, activeHostname),
  );
  const isEffectiveOn = Boolean(isSettingOn && !isSiteExcluded && !isPausedDark);

  document.body.classList.toggle('is-enabled', isEffectiveOn);
  previewThemeName.textContent = theme.name;
  previewBadge.textContent = !isSettingOn || isSiteExcluded ? 'OFF' : isPausedDark ? 'PAUSED' : 'ON';
  statusCaption.textContent = !isSettingOn
    ? 'Snoozing in daylight'
    : isSiteExcluded
      ? 'Paused on this site'
      : isPausedDark
        ? 'Already dark · paused'
        : `Cozy ${theme.name} active`;

  const buddy = isEffectiveOn && settings.companionEnabled !== false
    ? resolveCompanion(settings.companionId, theme.id)
    : null;

  const extApi = globalThis.browser ?? globalThis.chrome;
  previewMedia.replaceChildren();
  if (buddy?.asset) {
    const img = document.createElement('img');
    img.src = extApi?.runtime?.getURL ? extApi.runtime.getURL(buddy.asset) : `../../${buddy.asset}`;
    img.alt = buddy.name;
    img.width = 36;
    img.height = 36;
    img.style.objectFit = 'contain';
    img.style.display = 'block';
    img.addEventListener('error', () => {
      if (img.dataset.fallbackApplied === 'true') return;
      img.dataset.fallbackApplied = 'true';
      const fallback = createSvgPreview(buddy.svg);
      if (fallback) img.replaceWith(fallback);
    }, { once: true });
    previewMedia.appendChild(img);
  } else if (buddy?.svg) {
    const fallback = createSvgPreview(buddy.svg);
    if (fallback) previewMedia.appendChild(fallback);
    else defaultMediaNodes.forEach((n) => previewMedia.appendChild(n.cloneNode(true)));
  } else {
    defaultMediaNodes.forEach((n) => previewMedia.appendChild(n.cloneNode(true)));
  }

  if (isEffectiveOn) {
    const sep = settings.sepia ?? 0;
    previewViewport.style.filter = `brightness(${settings.brightness}%) contrast(${settings.contrast}%) sepia(${sep}%)`;
    previewMedia.style.filter = `brightness(${settings.mediaDim / 100})`;
  } else {
    previewViewport.style.filter = 'none';
    previewMedia.style.filter = 'none';
  }
}
