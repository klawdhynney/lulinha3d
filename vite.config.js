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

// Chunks dinâmicos opcionais do Babylon.js (formatos de textura/debug/OpenPBR/OIT não usados em runtime)
// Continuam disponíveis no dist/ e entram no cache sob demanda caso venham a ser requisitados.
const PRECACHE_EXCLUDE_PATTERNS = [
  /\/assets\/openpbr/i,
  /\/assets\/pbrDebug/i,
  /\/assets\/oitFragment/i,
  /\/assets\/(exr|hdr|ies|tga|ktx|basis|dds|env)TextureLoader/i,
  /\/assets\/dds\.pure/i,
  /\/assets\/dumpTools/i,
  /\/assets\/textureProcessor/i,
  /\/assets\/rgbd(Encode|Decode)/i,
  /\/assets\/(pass|postprocess|procedural)\./i,
  /\/assets\/geometry\./i,
  /\/assets\/logDepth/i,
  /\/assets\/clipPlane/i,
  /\/assets\/renderTargetTexture/i,
];

function shouldPrecache(relUrl) {
  return !PRECACHE_EXCLUDE_PATTERNS.some((re) => re.test(relUrl));
}

function pwaPrecachePlugin() {
  return {
    name: 'run3d-pwa-precache',
    apply: 'build',
    closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const swPath = path.join(distDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const urls = ['./', ...walkDir(distDir).filter(shouldPrecache)];
      const version = `pedrinho3d-${Date.now().toString(36)}`;
      let swSource = fs.readFileSync(swPath, 'utf8');
      swSource = swSource.replace(
        /['"]\/\* __CACHE_VERSION__ \*\/[^'"]+['"]/,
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
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@babylonjs/')) {
            return 'babylon';
          }
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
