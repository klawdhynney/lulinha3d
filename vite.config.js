import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';

function walkDir(dir, baseDir = dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full, baseDir));
    } else {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      if (rel !== 'sw.js') {
        results.push('./' + rel);
      }
    }
  }
  return results;
}

function pwaPrecachePlugin() {
  return {
    name: 'run3d-pwa-precache',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const urls = ['./', ...walkDir(distDir)];
      const version = `run3d-${Date.now().toString(36)}`;
      let swSource = fs.readFileSync(swPath, 'utf8');
      swSource = swSource.replace(
        /'\/\* __CACHE_VERSION__ \*\/run3d-v1'/,
        `'${version}'`
      );
      swSource = swSource.replace(
        /const PRECACHE_URLS = \/\* __PRECACHE_PLACEHOLDER__ \*\/ \[[\s\S]*?\];/,
        `const PRECACHE_URLS = ${JSON.stringify(urls, null, 2)};`
      );
      fs.writeFileSync(swPath, swSource, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [pwaPrecachePlugin()],
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
