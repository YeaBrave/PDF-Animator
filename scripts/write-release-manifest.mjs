// Build latest.json for a release: the exact assets an installed copy may download and install.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: write-release-manifest.mjs <asset-directory>');
  process.exit(2);
}
const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const repository = 'https://github.com/YeaBrave/PDF-Animator';
const tag = `v${pkg.version}`;

const slots = {
  'macos-arm64': `PDF-Animator-macOS-Apple-Silicon-${pkg.version}.zip`,
  'macos-intel': `PDF-Animator-macOS-Intel-${pkg.version}.zip`,
  windows: `PDF-Animator-Windows-x64-Setup-${pkg.version}.exe`,
};

function digest(file) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(file));
  return hash.digest('hex');
}

const assets = {};
for (const [key, name] of Object.entries(slots)) {
  const file = path.join(dir, name);
  if (!fs.existsSync(file)) throw new Error(`missing release asset: ${name}`);
  const size = fs.statSync(file).size;
  assets[key] = {
    url: `${repository}/releases/download/${tag}/${encodeURIComponent(name)}`,
    sha256: digest(file),
    size,
  };
}

const manifest = {version: pkg.version, publishedAt: new Date().toISOString(), repository, assets};
const out = path.join(dir, 'latest.json');
fs.writeFileSync(out, JSON.stringify(manifest, null, 1) + '\n');
console.log(`latest.json: ${pkg.version}, ${Object.keys(assets).length} assets, ${path.basename(out)}`);
