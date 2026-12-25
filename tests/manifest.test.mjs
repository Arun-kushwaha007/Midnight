import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REQUIRED_ICON_SIZES = ['16', '32', '48', '128'];

describe('Manifest & Store Readiness', () => {
  const manifest = JSON.parse(fs.readFileSync('manifest.common.json', 'utf8'));

  it('declares required manifest icon sizes and matching files exist', () => {
    assert.ok(manifest.icons, 'manifest.common.json must define icons');
    assert.ok(manifest.action?.default_icon, 'manifest.common.json must define action.default_icon');

    for (const size of REQUIRED_ICON_SIZES) {
      const iconPath = manifest.icons[size];
      assert.ok(iconPath, `icons[${size}] must be defined`);
      assert.equal(manifest.action.default_icon[size], iconPath, `action.default_icon[${size}] should match icons[${size}]`);
      assert.ok(fs.existsSync(path.resolve(iconPath)), `Icon file must exist at ${iconPath}`);
    }
  });

  it('includes LICENSE and PRIVACY.md for public release and store submission', () => {
    assert.ok(fs.existsSync('LICENSE'), 'LICENSE file must exist');
    assert.ok(fs.existsSync('PRIVACY.md'), 'PRIVACY.md file must exist');
    const readme = fs.readFileSync('Readme.md', 'utf8');
    assert.ok(readme.length > 200, 'Readme.md must describe the extension');
  });

  it('declares Firefox data_collection_permissions none and uses deterministic STORE/DEFLATE packaging', () => {
    execFileSync(process.execPath, ['scripts/build.mjs'], { stdio: 'pipe' });
    const ffManifest = JSON.parse(fs.readFileSync('dist/firefox/manifest.json', 'utf8'));
    assert.deepEqual(ffManifest.browser_specific_settings.gecko.data_collection_permissions, {
      required: ['none'],
    });

    const pkgSrc = fs.readFileSync('scripts/package.mjs', 'utf8');
    assert.doesNotMatch(pkgSrc, /localeCompare/);
    assert.match(pkgSrc, /PRECOMPRESSED_EXTS/);

    const buildSrc = fs.readFileSync('scripts/build.mjs', 'utf8');
    assert.match(buildSrc, /assertNoTopLevelCollisions/);
  });
});
