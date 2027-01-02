import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

describe('Issue #58: Package, CI & bundler hygiene', () => {
  it('package.json defines engines and verify:popup, CI hardens permissions/concurrency/package, and dead CSS branch is removed', () => {
    const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
    assert.equal(pkg.engines?.node, '>=22');
    assert.equal(pkg.scripts?.['verify:popup'], 'node scripts/verify_popup.mjs');

    const ci = fs.readFileSync('.github/workflows/ci.yml', 'utf8');
    assert.match(ci, /permissions:\s*\r?\n\s*contents:\s*read/);
    assert.match(ci, /concurrency:/);
    assert.match(ci, /npm run package/);

    const buildSrc = fs.readFileSync('scripts/build.mjs', 'utf8');
    assert.doesNotMatch(buildSrc, /__MIDNIGHT_ENGINE_CSS__/);
    assert.match(buildSrc, /stripBundleCommentsAndIndent/);
  });
});
