import fs from 'node:fs';

const PAIRS = [
  { name: 'popup', jsPath: 'src/popup/popup.js', htmlPath: 'src/popup/popup.html' },
  { name: 'options', jsPath: 'src/options/options.js', htmlPath: 'src/options/options.html' },
];

const regex = /getElementById\((['"])(.*?)\1\)/g;
let hasErrors = false;

for (const { name, jsPath, htmlPath } of PAIRS) {
  const js = fs.readFileSync(jsPath, 'utf8');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const checked = new Set();
  let m;

  while ((m = regex.exec(js)) !== null) {
    const id = m[2];
    if (checked.has(id)) continue;
    checked.add(id);
    const found = html.includes(`id="${id}"`);
    console.log(`[${name}] ${id} : ${found ? 'OK' : 'MISSING!!'}`);
    if (!found) hasErrors = true;
  }
}

if (hasErrors) {
  process.exit(1);
} else {
  console.log('All popup and options IDs verified successfully!');
}
