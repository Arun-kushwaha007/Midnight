import { getSiteKey } from '../popup/popup-helpers.js';

const ISSUES_NEW_URL = 'https://github.com/Arun-kushwaha007/Midnight/issues/new';

/**
 * Build a privacy-scrubbed GitHub new-issue draft URL for reporting rendering bugs.
 * Never includes URL paths, query strings, hashes, or page content. Hostname is omitted
 * unless `includeHost === true`, and sanitized via `getSiteKey()` when included.
 *
 * @param {{
 *   version?: string,
 *   themeId?: string,
 *   settings?: Record<string, unknown>,
 *   alreadyDark?: boolean | null,
 *   hostname?: string,
 *   includeHost?: boolean,
 * }} [info]
 * @returns {string}
 */
export function buildBrokenSiteIssueUrl({
  version = 'unknown',
  themeId,
  settings = {},
  alreadyDark = null,
  hostname = '',
  includeHost = false,
} = {}) {
  const safeHost = includeHost && typeof hostname === 'string' && hostname.trim()
    ? (hostname.includes('://') ? getSiteKey(hostname) : getSiteKey(`https://${hostname.trim()}`))
    : '';

  const resolvedTheme = themeId ?? settings?.themeId ?? 'dracula';
  const lines = [
    '## Broken Site Report',
    '',
    `- **Site:** ${safeHost || '_(not shared — add domain if comfortable)_'}`,
    `- **Midnight Version:** ${String(version || 'unknown')}`,
    `- **Theme:** \`${String(resolvedTheme)}\``,
    `- **Auto Mode:** \`${String(settings?.autoMode ?? 'manual')}\``,
    `- **Sliders:** contrast=\`${settings?.contrast ?? 100}%\`, brightness=\`${settings?.brightness ?? 100}%\`, mediaDim=\`${settings?.mediaDim ?? 90}%\`, sepia=\`${settings?.sepia ?? 0}%\``,
    `- **Already Dark Detected:** \`${alreadyDark === null || alreadyDark === undefined ? 'unknown' : String(Boolean(alreadyDark))}\``,
    '',
    '## What looks wrong?',
    '_(Describe the visual or contrast issue here.)_',
  ];

  const params = new URLSearchParams({
    labels: 'bug',
    title: safeHost ? `bug(site): visual issue on ${safeHost}` : 'bug(site): visual issue',
    body: lines.join('\n'),
  });

  return `${ISSUES_NEW_URL}?${params.toString()}`;
}
