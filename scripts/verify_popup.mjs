import fs from 'node:fs';

const js = fs.readFileSync('src/popup/popup.js', 'utf8');
const html = fs.readFileSync('src/popup/popup.html', 'utf8');

const regex = /getElementById\((['"])(.*?)\1\)/g;
let m;
const checked = new Set();
let hasErrors = false;

while ((m = regex.exec(js)) !== null) {
  const id = m[2];
  if (checked.has(id)) continue;
  checked.add(id);
  const found = html.includes(`id="${id}"`);
  console.log(id, ':', found ? 'OK' : 'MISSING!!');
  if (!found) hasErrors = true;
}

if (hasErrors) {
  process.exit(1);
} else {
  console.log('All IDs verified successfully!');
}
