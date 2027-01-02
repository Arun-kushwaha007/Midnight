import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildBrokenSiteIssueUrl } from '../src/utils/issue-report.js';

describe('Issue #66: Privacy-scrubbed Report Broken Site URL builder', () => {
  it('omits hostname by default and never leaks URL paths, queries, or hashes', () => {
    const raw = buildBrokenSiteIssueUrl({
      version: '1.1.0',
      themeId: 'nord',
      settings: { contrast: 110, brightness: 95, mediaDim: 80, sepia: 10, autoMode: 'schedule' },
      alreadyDark: false,
      hostname: 'https://secret.example.com/private/path?token=supersecret#section',
      includeHost: false,
    });

    const parsed = new URL(raw);
    assert.equal(parsed.origin + parsed.pathname, 'https://github.com/Arun-kushwaha007/Midnight/issues/new');
    assert.equal(parsed.searchParams.get('labels'), 'bug');
    const body = parsed.searchParams.get('body') ?? '';
    assert.doesNotMatch(body, /secret\.example\.com/);
    assert.doesNotMatch(body, /private\/path/);
    assert.doesNotMatch(body, /supersecret/);
    assert.doesNotMatch(body, /#section/);
    assert.match(body, /1\.1\.0/);
    assert.match(body, /nord/);
    assert.match(body, /contrast=`110%`/);
    assert.match(body, /schedule/);
    assert.match(body, /`false`/);
  });

  it('sanitizes full URL down to bare normalized hostname when includeHost is true', () => {
    const raw = buildBrokenSiteIssueUrl({
      version: '1.1.0',
      settings: { themeId: 'dracula' },
      alreadyDark: true,
      hostname: 'https://www.Docs.Example.COM/secret/page?apiKey=123#top',
      includeHost: true,
    });

    const parsed = new URL(raw);
    assert.equal(parsed.searchParams.get('title'), 'bug(site): visual issue on docs.example.com');
    const body = parsed.searchParams.get('body') ?? '';
    assert.match(body, /docs\.example\.com/);
    assert.doesNotMatch(body, /secret\/page/);
    assert.doesNotMatch(body, /apiKey/);
    assert.doesNotMatch(body, /#top/);
  });

  it('wires #link-report-site with rel="noopener noreferrer" in popup.html and keeps report-link.js under 50 lines', () => {
    const html = fs.readFileSync('src/popup/popup.html', 'utf8');
    assert.match(html, /id="link-report-site"[\s\S]*?rel="noopener noreferrer"/);
    assert.match(html, /src="report-link\.js"/);

    const js = fs.readFileSync('src/popup/report-link.js', 'utf8');
    assert.match(js, /includeHost:\s*false/);
    assert.ok(js.split(/\r?\n/).length < 50);
  });
});
