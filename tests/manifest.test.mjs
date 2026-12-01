import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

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
});
