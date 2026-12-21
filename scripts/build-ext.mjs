import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distExtDir = path.join(rootDir, 'dist-ext');
const extSrcDir = path.join(rootDir, 'extension');

console.log('[build:ext] Typecheck & Vite build -> dist-ext/...');
execSync('npx tsc --noEmit && npx vite build --outDir dist-ext', {
  cwd: rootDir,
  stdio: 'inherit',
});

// Remove PWA-only files not used by Chrome Extension MV3
for (const pwaFile of ['sw.js', 'manifest.webmanifest']) {
  const target = path.join(distExtDir, pwaFile);
  if (fs.existsSync(target)) fs.unlinkSync(target);
}

// Copy MV3 manifest, service worker, Lot 3 content scripts & icons
const extFiles = [
  'manifest.json',
  'background.js',
  'content-bridge.js',
  'content-boostcamp.js',
  'content-grades.js',
  'content-outlook.js',
];
for (const f of extFiles) {
  fs.copyFileSync(path.join(extSrcDir, f), path.join(distExtDir, f));
}
fs.cpSync(path.join(extSrcDir, 'icons'), path.join(distExtDir, 'icons'), { recursive: true });

// Remove PWA manifest link in extension index.html to keep Chrome console 100% clean
const indexHtmlPath = path.join(distExtDir, 'index.html');
const indexHtml = fs
  .readFileSync(indexHtmlPath, 'utf8')
  .replace(/\s*<link rel="manifest" href="\.\/manifest\.webmanifest" \/>/g, '');
fs.writeFileSync(indexHtmlPath, indexHtml, 'utf8');

// Static MV3 CSP sanity check: no inline <script> blocks in index.html
if (/<script(?![^>]*\bsrc=)[^>]*>/i.test(indexHtml)) {
  throw new Error('[build:ext] ERREUR CSP MV3 : balise <script> inline détectée dans dist-ext/index.html');
}

// Strip any .DS_Store files recursively
function stripDsStore(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) stripDsStore(full);
    else if (entry.name === '.DS_Store') fs.unlinkSync(full);
  }
}
stripDsStore(distExtDir);

console.log('[build:ext] OK — Extension Chrome MV3 Lot 3 prête dans dist-ext/');
