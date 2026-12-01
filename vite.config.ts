import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function walkRelFiles(rootDir: string, currentDir = rootDir): string[] {
  if (!fs.existsSync(currentDir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkRelFiles(rootDir, full));
    } else {
      const rel = path.relative(rootDir, full).split(path.sep).join('/');
      if (rel !== 'sw.js') {
        results.push(rel);
      }
    }
  }
  return results.sort();
}

function solonexPwaPrecachePlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'solonexos-pwa-precache',
    configResolved(config) {
      outDir = config.build.outDir;
    },
    closeBundle() {
      const distDir = path.resolve(process.cwd(), outDir);
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const relFiles = walkRelFiles(distDir);
      const hashInput = relFiles
        .map((rel) => {
          const stat = fs.statSync(path.join(distDir, rel));
          return `${rel}:${stat.size}`;
        })
        .join('|');
      const shortHash = crypto
        .createHash('sha256')
        .update(hashInput)
        .digest('hex')
        .slice(0, 10);
      const cacheName = `solonexos-shell-${shortHash}`;
      const precacheUrls = ['./', ...relFiles.map((f) => `./${f}`)];

      const rawSw = fs.readFileSync(swPath, 'utf8');
      const stampedSw = rawSw
        .replace('__SOLONEXOS_CACHE__', cacheName)
        .replace(
          '__SOLONEXOS_PRECACHE__',
          JSON.stringify(precacheUrls, null, 2),
        );
      fs.writeFileSync(swPath, stampedSw, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), solonexPwaPrecachePlugin()],
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom'],
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          charts: ['chart.js', 'react-chartjs-2'],
        },
      },
    },
  },
});
