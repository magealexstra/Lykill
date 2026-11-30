import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

import { copyReferencedAssetsToDist, registerAssetsEndpoint, writeBrotliCopies } from './vite.assets';
import { boardIndexPlugin } from './vite.boardIndex';
import { smidIndexPlugin } from './vite.smidIndex';
import { peripheralCatalogPlugin } from './vite.peripheralCatalog';
import { registerBoardWrite } from './vite.boardWrite';
import { registerPartWrite } from './vite.partWrite';
import { registerSkraWrite } from './vite.skraWrite';
import { registerLykillApi } from './vite.lykillApi';
import { assetCreditsPlugin, noticesPlugins } from './vite.notices';

const assetsDir = path.resolve(__dirname, '../assets');
const keyboardsDir = path.resolve(assetsDir, 'keyboards');
const smidDir = path.resolve(assetsDir, 'smid');
const peripheralsDir = path.resolve(assetsDir, 'peripherals');
const skraDir = path.resolve(assetsDir, 'skra');
let outDir = path.resolve(__dirname, 'dist');

// The third-party notices a build writes (see `vite.notices.ts`): `collector` reads the workers' bundles, `writer` the
// page's, and writes the two files. `notices/` keeps the license text of a package whose npm package leaves it out. Tailwind is no module of a chunk: its base stylesheet is compiled into the CSS.
const notices = noticesPlugins(path.resolve(__dirname, 'node_modules'), path.resolve(__dirname, 'notices'), [
  { name: 'tailwindcss', why: 'its base stylesheet (preflight) is compiled into the built CSS' },
]);

// The two versions are one codebase: `vite build --mode site` (`npm run build:site`) is the site version, every other
// build and the dev server the repository version. The code reads the one constant `__LYKILL_SITE__`
// (`src/vite-env.d.ts`); a site build has it `true`, so the repository-only code (the writers and their buttons) is
// folded out of its bundle.
//
// THE SITE'S SUPPORT LINK is no part of the repository: a site build reads `VITE_SUPPORT_URL` from an untracked env
// file (`ui/.env.site.local`) and hands it to the code as `__LYKILL_SUPPORT_URL__`; every other build has `null`.
// With none the header's Support button is left out, and the build says so; one that is no `https` address stops it.
function supportUrlOf(mode: string): string | null {
  if (mode !== 'site') return null;
  const given = (loadEnv(mode, __dirname, 'VITE_').VITE_SUPPORT_URL ?? '').trim();
  if (given === '') return null;
  let url: URL;
  try {
    url = new URL(given);
  } catch {
    throw new Error(`[support-link] VITE_SUPPORT_URL is not an address: ${given}`);
  }
  if (url.protocol !== 'https:') throw new Error(`[support-link] VITE_SUPPORT_URL must be an https address: ${given}`);
  return url.href;
}

export default defineConfig(({ mode, command }) => {
  const supportUrl = supportUrlOf(mode);
  if (command === 'build' && mode === 'site') {
    console.log(supportUrl === null
      ? '[support-link] no VITE_SUPPORT_URL (ui/.env.site.local): the Support button is LEFT OUT of this site build.'
      : `[support-link] the Support button is in this site build, opening ${new URL(supportUrl).host}.`);
  }
  return {
  define: { __LYKILL_SITE__: JSON.stringify(mode === 'site'), __LYKILL_SUPPORT_URL__: JSON.stringify(supportUrl) },
  plugins: [
    react(),
    // `virtual:board-index`, the board list's records (see the file).
    boardIndexPlugin(keyboardsDir),
    // `virtual:smid-index`, the Craft tab picker's records (see the file).
    smidIndexPlugin(smidDir),
    // `virtual:peripheral-catalog`, the part folders' entries (see the folder).
    peripheralCatalogPlugin(peripheralsDir),
    // `virtual:asset-credits`, the fonts' license texts and Lykill's own license file (see `vite.notices.ts`).
    assetCreditsPlugin(path.resolve(assetsDir, 'fonts'), path.resolve(__dirname, '..')),
    notices.writer,
    {
      name: 'serve-root-assets',
      configureServer(server) {
        // The board save and thumb cluster save endpoints (dev only).
        registerBoardWrite(server, keyboardsDir, smidDir);
        // The Part fit card's save into a part's folder (dev only).
        registerPartWrite(server, peripheralsDir);
        // The hand measurement window's save of a skra profile (dev only).
        registerSkraWrite(server, skraDir);
        // The dev channel a shell drives the running app through (dev only).
        registerLykillApi(server, keyboardsDir);
        registerAssetsEndpoint(server, assetsDir);
      },
    },
    {
      name: 'copy-referenced-assets-to-dist',
      // Build only: otherwise the copy runs whenever any Vite server closes.
      apply: 'build',
      // Into the build's own output folder (`--outDir` included), not always `ui/dist`.
      configResolved(config) {
        outDir = path.resolve(config.root, config.build.outDir);
      },
      async closeBundle() {
        copyReferencedAssetsToDist(assetsDir, path.resolve(__dirname, 'src'), outDir);
        // The site version only: its host leaves a model uncompressed, so each goes up with a brotli copy beside it.
        if (mode === 'site') await writeBrotliCopies(outDir, path.resolve(__dirname, 'node_modules/.cache/lykill-brotli'));
      },
    },
  ],
  // The geometry workers import the catalog's module too; a worker bundle takes its own plugin list.
  worker: { plugins: () => [peripheralCatalogPlugin(peripheralsDir), notices.collector] },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    exclude: ['manifold-3d'],
  },
  assetsInclude: ['**/*.wasm'],
  build: {
    rollupOptions: {
      output: {
        // The libraries in four chunks of their own, so a repeat load after an app-code change
        // takes them from the browser's cache. App code stays in the entry and the lazy chunks. A package that only
        // these ones import (react-reconciler, drei's text and helper libraries) follows its importer.
        manualChunks(id) {
          const packages = [...id.matchAll(/node_modules\/((?:@[^/]+\/)?[^/]+)\//g)];
          const pkg = packages.length > 0 ? packages[packages.length - 1][1] : null;
          if (pkg === null) return undefined;
          if (pkg === 'react' || pkg === 'react-dom' || pkg === 'scheduler') return 'react';
          if (pkg === 'three' || pkg === 'three-stdlib') return 'three';
          if (pkg === '@react-three/fiber' || pkg === '@react-three/drei') return 'r3f';
          if (pkg === 'zustand') return 'zustand';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5174,
    strictPort: true,
    host: true,
    fs: {
      // Allow the dev server to follow the symlink into the project root
      allow: ['..'],
    },
  },
  // The built copy, served by `vite preview` (Verdand/PORT_MAP.md).
  preview: {
    port: 5177,
    strictPort: true,
    host: true,
  },
};
});
