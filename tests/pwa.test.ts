import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

describe('PWA Manifest, Icons & Offline Service Worker', () => {
  it('validates manifest.webmanifest and PNG icons', () => {
    const manifestPath = path.join(ROOT, 'public', 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toBe('./');
    expect(manifest.theme_color).toBe('#1B365D');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

    for (const icon of manifest.icons) {
      const iconPath = path.join(ROOT, 'public', icon.src.replace(/^\.\//, ''));
      expect(fs.existsSync(iconPath)).toBe(true);
      const bytes = fs.readFileSync(iconPath);
      expect(bytes[0]).toBe(0x89);
      expect(bytes[1]).toBe(0x50); // 'P'
      expect(bytes[2]).toBe(0x4e); // 'N'
      expect(bytes[3]).toBe(0x47); // 'G'
    }

    const appleIconPath = path.join(
      ROOT,
      'public',
      'icons',
      'apple-touch-icon-180.png',
    );
    expect(fs.existsSync(appleIconPath)).toBe(true);
    const appleBytes = fs.readFileSync(appleIconPath);
    expect(appleBytes[0]).toBe(0x89);
  });

  it('validates public/sw.js and index.html PWA hooks', () => {
    const sw = fs.readFileSync(path.join(ROOT, 'public', 'sw.js'), 'utf8');
    expect(sw).toContain('CACHE_NAME');
    expect(sw).toContain('PRECACHE_URLS');
    expect(sw).toContain("addEventListener('install'");
    expect(sw).toContain("addEventListener('activate'");
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain('firestore.googleapis.com');
    expect(sw).toContain('identitytoolkit.googleapis.com');

    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(html).toContain('./manifest.webmanifest');
    expect(html).toContain('./icons/apple-touch-icon-180.png');
  });
});
