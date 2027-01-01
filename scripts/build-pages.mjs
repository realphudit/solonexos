import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const appDist = path.join(ROOT, 'dist');
const docsDist = path.join(ROOT, 'docs', '.vitepress', 'dist');
const targetDocsDir = path.join(appDist, 'docs');

function run(cmd) {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

// 1. Build React SPA first (stamps dist/sw.js with app-only precache entries)
run('npm run build');

// 2. Build VitePress documentation site into docs/.vitepress/dist
run('npm run docs:build');

if (!fs.existsSync(docsDist)) {
  throw new Error(`VitePress build output missing: ${docsDist}`);
}

// 3. Copy built docs into dist/docs so one GitHub Pages artifact serves App + Docs
if (fs.existsSync(targetDocsDir)) {
  fs.rmSync(targetDocsDir, { recursive: true, force: true });
}
fs.cpSync(docsDist, targetDocsDir, { recursive: true });

// 4. Disable Jekyll processing on GitHub Pages
fs.writeFileSync(path.join(appDist, '.nojekyll'), '', 'utf8');

// 5. Verify key entry points exist
const appIndex = path.join(appDist, 'index.html');
const docsIndex = path.join(targetDocsDir, 'index.html');
if (!fs.existsSync(appIndex) || !fs.existsSync(docsIndex)) {
  throw new Error('Unified Pages verification failed: missing dist/index.html or dist/docs/index.html');
}

console.log('\nUnified GitHub Pages build completed successfully:');
console.log(` - App  : ${appIndex}`);
console.log(` - Docs : ${docsIndex}`);
console.log(` - Flag : ${path.join(appDist, '.nojekyll')}`);
