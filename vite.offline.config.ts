import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

function stripPwaTagsForOfflinePlugin(): Plugin {
  return {
    name: 'solonexos-offline-html-clean',
    transformIndexHtml(html) {
      return html
        .replace(/<link[^>]*rel=["']manifest["'][^>]*>\s*/gi, '')
        .replace(/<link[^>]*rel=["']apple-touch-icon["'][^>]*>\s*/gi, '');
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: false,
  plugins: [
    react(),
    stripPwaTagsForOfflinePlugin(),
    viteSingleFile({ removeViteModuleLoader: true }),
  ],
  build: {
    outDir: 'dist-offline',
    sourcemap: false,
    assetsInlineLimit: 100_000_000,
    cssCodeSplit: false,
  },
});
