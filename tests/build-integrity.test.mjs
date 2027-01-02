import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

describe('Build output integrity (single serialized run)', () => {
  it('builds Chrome & Firefox manifests cleanly with single styles.css embed, slim early.js, AMO declaration, and collision guard', () => {
    execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'pipe' });

    const engineCode = fs.readFileSync('dist/chrome/src/content/engine.js', 'utf8');
    const rawStyles = fs.readFileSync('src/content/styles.css', 'utf8');
    assert.equal(engineCode.split(JSON.stringify(rawStyles)).length - 1, 1);

    const earlyCode = fs.readFileSync('dist/chrome/src/content/early.js', 'utf8');
    assert.ok(Buffer.byteLength(earlyCode, 'utf8') < 23500);
    assert.equal(earlyCode.includes('classifyElement'), false);
    assert.equal(earlyCode.includes('hasLightGradient'), false);
    assert.equal(engineCode.includes('    <path d='), true, 'bundler must preserve SVG template literal indentation');

    const chromeManifest = JSON.parse(fs.readFileSync('dist/chrome/manifest.json', 'utf8'));
    assert.equal(chromeManifest.web_accessible_resources[0].use_dynamic_url, true);
    assert.ok(chromeManifest.content_scripts.every((entry) => entry.match_origin_as_fallback === true));

    const firefoxManifest = JSON.parse(fs.readFileSync('dist/firefox/manifest.json', 'utf8'));
    assert.equal(firefoxManifest.browser_specific_settings.gecko.strict_min_version, '140.0');
    for (const built of [chromeManifest, firefoxManifest]) {
      assert.deepEqual(Object.keys(built.commands), ['toggle-site', 'cycle-theme']);
    }
    assert.equal(firefoxManifest.web_accessible_resources[0].use_dynamic_url, undefined);
    assert.ok(firefoxManifest.content_scripts.every((entry) => entry.match_origin_as_fallback === undefined));
    assert.deepEqual(firefoxManifest.browser_specific_settings.gecko.data_collection_permissions, {
      required: ['none'],
    });

    const pkgSrc = fs.readFileSync('scripts/package.mjs', 'utf8');
    assert.doesNotMatch(pkgSrc, /localeCompare/);
    assert.match(pkgSrc, /PRECOMPRESSED_EXTS/);

    const buildSrc = fs.readFileSync('scripts/build.mjs', 'utf8');
    assert.match(buildSrc, /assertNoTopLevelCollisions/);
  });
});
