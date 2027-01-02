import { getSettings } from '../utils/storage.js';
import { buildBrokenSiteIssueUrl } from '../utils/issue-report.js';

document.addEventListener('DOMContentLoaded', async () => {
  const link = document.getElementById('link-report-site');
  if (!link) return;

  try {
    const settings = await getSettings();
    const version = (globalThis.browser ?? globalThis.chrome)?.runtime?.getManifest?.()?.version ?? 'unknown';
    link.href = buildBrokenSiteIssueUrl({
      version,
      themeId: settings.themeId,
      settings,
      includeHost: false,
    });
  } catch {
    // Keep the static GitHub issues URL fallback on error.
  }
});
