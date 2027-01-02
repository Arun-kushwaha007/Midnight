import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DIST_DIR = path.join(ROOT, 'dist');
const TARGETS = ['chrome', 'firefox'];

const STATIC_COPY_ENTRIES = [
  { from: 'src/popup', to: 'src/popup' },
  { from: 'src/options', to: 'src/options' },
  { from: 'src/themes.js', to: 'src/themes.js' },
  { from: 'src/utils', to: 'src/utils' },
  { from: 'src/assets', to: 'src/assets' },
];

const BUNDLE_ENTRIES = [
  'src/content/early.js',
  'src/content/engine.js',
  'src/background.js',
];

const IMPORT_RE = /^import\s+(?:[^;]*?\s+from\s+)?['"]([^'"]+)['"]\s*;?\s*$/gm;
const TOP_LEVEL_DECL_RE = /^(?:async\s+)?(?:function|const|let|var|class)\s+([A-Za-z_$][\w$]*)\b/gm;
const EXPORT_DECL_RE = /^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm;
const EXPORT_LIST_RE = /^export\s*\{[^}]*\}\s*;?\s*$/gm;
const EXPORT_DEFAULT_RE = /^export\s+default\s+/gm;

/**
 * Resolve and inline relative ES module imports into a single IIFE script.
 * @param {string} entryRelPath
 * @returns {string}
 */
function bundleToIife(entryRelPath) {
  const visited = new Set();
  const moduleChunks = [];

  /**
   * @param {string} absPath
   * @returns {string}
   */
  function collect(absPath) {
    const resolved = path.resolve(absPath);
    if (visited.has(resolved)) {
      return '';
    }
    visited.add(resolved);

    const raw = fs.readFileSync(resolved, 'utf8');
    const deps = [];

    for (const match of raw.matchAll(IMPORT_RE)) {
      const specifier = match[1];
      if (specifier.startsWith('.')) {
        const depPath = path.resolve(path.dirname(resolved), specifier);
        const depCode = collect(depPath);
        if (depCode) {
          deps.push(depCode);
        }
      }
    }

    const stripped = raw
      .replace(IMPORT_RE, '')
      .replace(EXPORT_DECL_RE, '')
      .replace(EXPORT_LIST_RE, '')
      .replace(EXPORT_DEFAULT_RE, '')
      .trim();

    moduleChunks.push({ file: path.relative(ROOT, resolved), code: stripped });
    return [...deps, stripped].filter(Boolean).join('\n\n');
  }

  let bundled = collect(path.join(ROOT, entryRelPath));
  assertNoTopLevelCollisions(moduleChunks, entryRelPath);

  if (bundled.includes('/* @midnight-css */')) {
    const cssPath = path.join(ROOT, 'src/content/styles.css');
    const cssLiteral = JSON.stringify(fs.readFileSync(cssPath, 'utf8'));
    bundled = bundled.replace("/* @midnight-css */ ''", () => cssLiteral);
  }

  // Strip standalone line/JSDoc comments and leading indent ONLY outside string/template literals.
  bundled = stripBundleCommentsAndIndent(bundled);

  const output = `(() => {\n'use strict';\n${bundled}\n})();\n`;
  new vm.Script(output, { filename: entryRelPath });
  return output;
}

/**
 * Strip full-line // comments, standalone block comments, and leading indentation outside
 * single-quoted, double-quoted, and template literals so embedded SVGs/CSS/strings stay intact.
 * @param {string} source
 * @returns {string}
 */
function stripBundleCommentsAndIndent(source) {
  let out = '';
  let i = 0;
  let state = 'code';
  let lineStart = true;
  const tplBraces = [];

  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === 'single' || state === 'double') {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"')) {
        state = 'code';
      }
      lineStart = ch === '\n';
      i += 1;
      continue;
    }

    if (state === 'template') {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '`') {
        state = 'code';
      } else if (ch === '$' && next === '{') {
        out += '{';
        tplBraces.push(1);
        state = 'code';
        i += 2;
        lineStart = false;
        continue;
      }
      lineStart = ch === '\n';
      i += 1;
      continue;
    }

    if (lineStart) {
      let j = i;
      while (j < source.length && (source[j] === ' ' || source[j] === '\t')) j += 1;
      if (source[j] === '/' && source[j + 1] === '/') {
        while (j < source.length && source[j] !== '\n') j += 1;
        i = source[j] === '\n' ? j + 1 : j;
        lineStart = true;
        continue;
      }
      if (source[j] === '/' && source[j + 1] === '*') {
        const end = source.indexOf('*/', j + 2);
        if (end !== -1) {
          let k = end + 2;
          while (k < source.length && (source[k] === ' ' || source[k] === '\t')) k += 1;
          if (source[k] === '\r') k += 1;
          if (source[k] === '\n') {
            i = k + 1;
            lineStart = true;
            continue;
          }
        }
      }
      i = j;
    }

    const c = source[i];
    if (c === undefined) break;
    if (c === "'") {
      state = 'single';
    } else if (c === '"') {
      state = 'double';
    } else if (c === '`') {
      state = 'template';
    } else if (tplBraces.length > 0 && c === '{') {
      tplBraces[tplBraces.length - 1] += 1;
    } else if (tplBraces.length > 0 && c === '}') {
      tplBraces[tplBraces.length - 1] -= 1;
      if (tplBraces[tplBraces.length - 1] === 0) {
        tplBraces.pop();
        state = 'template';
      }
    }
    out += c;
    lineStart = c === '\n';
    i += 1;
  }

  return out.replace(/\n{3,}/g, '\n\n').trim();
}

function assertNoTopLevelCollisions(moduleChunks, entryRelPath) {
  const owners = new Map();
  for (const { file, code } of moduleChunks) {
    for (const match of code.matchAll(TOP_LEVEL_DECL_RE)) {
      const name = match[1];
      if (owners.has(name) && owners.get(name) !== file) {
        throw new Error(`Bundle collision in ${entryRelPath}: "${name}" declared in both ${owners.get(name)} and ${file}`);
      }
      owners.set(name, file);
    }
  }
}

/**
 * Build browser-specific manifest.json from manifest.common.json.
 * @param {Record<string, unknown>} commonManifest
 * @param {'chrome' | 'firefox'} target
 * @returns {Record<string, unknown>}
 */
function createManifest(commonManifest, target) {
  if (target === 'chrome') {
    const war = Array.isArray(commonManifest.web_accessible_resources)
      ? commonManifest.web_accessible_resources.map((entry) => ({
          ...entry,
          use_dynamic_url: true,
        }))
      : undefined;
    const contentScripts = Array.isArray(commonManifest.content_scripts)
      ? commonManifest.content_scripts.map((entry) => ({
          ...entry,
          match_origin_as_fallback: true,
        }))
      : undefined;

    return {
      ...commonManifest,
      ...(contentScripts ? { content_scripts: contentScripts } : {}),
      ...(war ? { web_accessible_resources: war } : {}),
      background: {
        service_worker: 'src/background.js',
      },
    };
  }

  return {
    ...commonManifest,
    background: {
      scripts: ['src/background.js'],
    },
    browser_specific_settings: {
      gecko: {
        id: 'midnight@ak.project',
        strict_min_version: '140.0',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  };
}

/**
 * Build Chrome and Firefox extension bundles into dist/.
 */
function build() {
  const commonManifestPath = path.join(ROOT, 'manifest.common.json');
  const commonManifest = JSON.parse(fs.readFileSync(commonManifestPath, 'utf8'));

  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  const bundledOutputs = new Map();
  for (const entry of BUNDLE_ENTRIES) {
    bundledOutputs.set(entry, bundleToIife(entry));
  }

  const summary = [];

  for (const target of TARGETS) {
    const targetDir = path.join(DIST_DIR, target);
    fs.mkdirSync(targetDir, { recursive: true });

    for (const { from, to } of STATIC_COPY_ENTRIES) {
      const srcPath = path.join(ROOT, from);
      const destPath = path.join(targetDir, to);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.cpSync(srcPath, destPath, { recursive: true });
    }

    for (const [entry, code] of bundledOutputs.entries()) {
      const destPath = path.join(targetDir, entry);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.writeFileSync(destPath, code, 'utf8');
    }

    const manifest = createManifest(commonManifest, target);
    const manifestPath = path.join(targetDir, 'manifest.json');
    fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

    summary.push(`  - ${target}: ${path.relative(ROOT, targetDir)} (manifest.json, ${BUNDLE_ENTRIES.length} bundles, ${STATIC_COPY_ENTRIES.length} static entries)`);
  }

  console.log('Midnight build complete:');
  for (const line of summary) {
    console.log(line);
  }
}

build();
