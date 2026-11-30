/**
 * The repo's `assets/` folder as the app sees it: in dev, `serveAssetsMiddleware` answers `/assets/*` from
 * `<repo>/assets` and never falls through to the SPA index; in a build, `copyReferencedAssetsToDist` copies the
 * files the app can ask for at run time into `dist/assets` (`copyReferencedAssetsToDist`), each folder's license
 * files with them, and nothing else. A site build then writes a brotli copy beside each model (`writeBrotliCopies`).
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import type { ViteDevServer } from 'vite';
import { makeCatalog } from './vite.peripheralCatalog/vite.peripheralCatalog.entry';

const MIME_TYPES: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.step': 'application/step',
  '.stp': 'application/step',
  '.stl': 'model/stl',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.md': 'text/markdown',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

/** Registers `/assets/*` on the dev server: the file from `assetsDir` with its type, or a plain 404. */
export function registerAssetsEndpoint(server: ViteDevServer, assetsDir: string): void {
  server.middlewares.use('/assets', (req, res) => {
    const rawUrl = req.url ? req.url.split('?')[0] : '';
    const filePath = path.resolve(assetsDir, '.' + rawUrl);
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const mimeType = MIME_TYPES[path.extname(filePath).toLowerCase()];
      if (mimeType) res.setHeader('Content-Type', mimeType);
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    // Strict 404 asset guard: never fall through to the SPA index.html.
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/plain');
    res.end(`Asset not found: ${req.url}`);
  });
}

/** A file under `dir` and its folders whose name passes `keep`, as paths relative to `dir`. */
function filesUnder(dir: string, keep: (name: string) => boolean): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) out.push(...filesUnder(path.join(dir, entry.name), keep).map((f) => path.join(entry.name, f)));
    else if (keep(entry.name)) out.push(entry.name);
  }
  return out;
}

/** Every string inside `value`, however deep. */
function stringsIn(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(stringsIn);
  if (value !== null && typeof value === 'object') return Object.values(value).flatMap(stringsIn);
  return [];
}

/** The kinds of file the app fetches: models, fonts and the part pickers' pictures. */
const FETCHED = /\.(glb|gltf|ttf|woff2|png)$/i;

/** A fixed `/assets/...` path written in the app's code or its styles (a font, a model), in quotes. */
const CODE_ASSET_PATH = /['"`](\/assets\/[^'"`$]+)['"`]/g;

/**
 * THE FILES THE APP CAN ASK FOR, as `/assets/...` paths, each named by something the app reads:
 * - each board file's meshes (`assets.left`, `right`, `center`: `glbPath`);
 * - each part's catalog entry (`makeCatalog`, the module the page imports): its `glbPath`, `glbPaths` and `thumbPath`,
 *   and every file in its folder its `part` block names (its model, a mount's file and cap, a picture), of a fetched
 *   kind; and beside each of its models the picture named after it (`<model>.thumb.png`), where the folder has one;
 * - the keycaps, whose paths the page builds from the profile, the row and the width
 *   (`keyModels.keycapLoader.tsx`): every model in a profile's `caps` folder;
 * - every fixed `/assets/...` path in the app's code and its style sheets (the fonts: the viewport's in the code, the
 *   page's in the `@font-face` rules).
 * The boards' and parts' JSON, the njosn and the hand and craft files are built into the bundle and are not here; nor
 * is anything the app never asks for (STL, STEP, KiCad, datasheets, notes).
 */
export function referencedAssetPaths(assetsDir: string, srcDir: string): Set<string> {
  const paths = new Set<string>();
  const keyboardsDir = path.join(assetsDir, 'keyboards');
  for (const rel of filesUnder(keyboardsDir, (name) => name === 'lykill-board.json')) {
    const board = JSON.parse(fs.readFileSync(path.join(keyboardsDir, rel), 'utf8')) as { assets?: Record<string, { glbPath?: unknown } | unknown> };
    for (const side of ['left', 'right', 'center']) {
      const glb = (board.assets?.[side] as { glbPath?: unknown } | undefined)?.glbPath;
      if (typeof glb === 'string' && glb !== '') paths.add(glb);
    }
  }
  const peripheralsDir = path.join(assetsDir, 'peripherals');
  for (const entry of Object.values(makeCatalog(peripheralsDir))) {
    const base = `/assets/peripherals/${entry.relPath}/`;
    for (const p of [entry.glbPath, entry.thumbPath, ...(entry.glbPaths ?? [])]) if (p !== '') paths.add(p);
    for (const name of stringsIn(entry.part)) {
      if (FETCHED.test(name) && fs.existsSync(path.join(peripheralsDir, entry.relPath, name))) paths.add(`${base}${name}`);
    }
  }
  // A model's picture is found by name beside it: the part picker shows a mount as its model's `.thumb.png`
  // (`partPicker.sockets.ts`), so every part model shipped brings the picture its folder holds for it.
  for (const p of [...paths]) {
    if (!p.startsWith('/assets/peripherals/') || !/\.glb$/i.test(p)) continue;
    const thumb = p.replace(/\.glb$/i, '.thumb.png');
    if (fs.existsSync(path.join(assetsDir, thumb.replace(/^\/assets\//, '')))) paths.add(thumb);
  }
  const keycapsDir = path.join(peripheralsDir, 'keycaps');
  for (const profile of fs.existsSync(keycapsDir) ? fs.readdirSync(keycapsDir) : []) {
    for (const rel of filesUnder(path.join(keycapsDir, profile, 'caps'), (name) => FETCHED.test(name))) {
      paths.add(`/assets/peripherals/keycaps/${profile}/caps/${rel.split(path.sep).join('/')}`);
    }
  }
  for (const rel of filesUnder(srcDir, (name) => /\.(tsx?|css)$/.test(name))) {
    for (const match of fs.readFileSync(path.join(srcDir, rel), 'utf8').matchAll(CODE_ASSET_PATH)) {
      if (FETCHED.test(match[1])) paths.add(match[1]);
    }
  }
  return paths;
}

/** A license file by its name: `LICENSE`, `LICENSE.txt`, `LICENSE-CC-BY-SA.md`, `NOTICE`, `COPYING`, a font's `OFL.txt`. */
const LICENSE_FILE = /^(licen[sc]e|notice|copying|ofl)([-._].*)?$/i;

/**
 * THE LICENSE FILES THAT TRAVEL WITH `paths`: every license file (`LICENSE_FILE`) in a folder a shipped file sits in,
 * as `/assets/...` paths. A board's mesh must have one: `unlicensed` names each folder under `keyboards/` that ships a
 * mesh and holds no license file.
 */
export function licensePathsBeside(assetsDir: string, paths: string[]): { licenses: string[]; unlicensed: string[] } {
  const licenses: string[] = [];
  const unlicensed: string[] = [];
  for (const folder of [...new Set(paths.map((p) => path.posix.dirname(p)))].sort()) {
    const dir = path.join(assetsDir, folder.replace(/^\/assets\/?/, ''));
    const found = fs.existsSync(dir)
      ? fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && LICENSE_FILE.test(e.name)).map((e) => e.name)
      : [];
    licenses.push(...found.map((name) => `${folder}/${name}`));
    if (found.length === 0 && folder.startsWith('/assets/keyboards/')) unlicensed.push(folder);
  }
  return { licenses, unlicensed };
}

/**
 * Copies every file the app can ask for (`referencedAssetPaths`) from `assetsDir` to `<distDir>/assets`, the license
 * files of their folders with them (`licensePathsBeside`), and nothing else. A file named and not there stops the
 * build, every one named: a site that would answer 404 is not built. So does a board's mesh with no license file in
 * its folder: a board is not published without its license.
 */
export function copyReferencedAssetsToDist(assetsDir: string, srcDir: string, distDir: string): void {
  const asked = [...referencedAssetPaths(assetsDir, srcDir)].sort();
  const missing = asked.filter((p) => !fs.existsSync(path.join(assetsDir, p.replace(/^\/assets\//, ''))));
  if (missing.length > 0) {
    throw new Error(`[copy-referenced-assets] ${missing.length} file(s) the app asks for are not in assets/:\n${missing.join('\n')}`);
  }
  const { licenses, unlicensed } = licensePathsBeside(assetsDir, asked);
  if (unlicensed.length > 0) {
    throw new Error(
      `[copy-referenced-assets] ${unlicensed.length} board folder(s) ship a mesh with no license file (LICENSE, NOTICE) beside it:\n${unlicensed.join('\n')}`,
    );
  }
  let bytes = 0;
  for (const p of [...asked, ...licenses]) {
    const rel = p.replace(/^\/assets\//, '');
    const dest = path.join(distDir, 'assets', rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(path.join(assetsDir, rel), dest);
    bytes += fs.statSync(dest).size;
  }
  console.log(
    `[copy-referenced-assets] ${asked.length} files and ${licenses.length} license files, ${(bytes / 1048576).toFixed(1)} MB copied into assets/.`,
  );
}

/** How many models are compressed at once: Node's own pool for `zlib` work is four threads wide. */
const BROTLI_AT_ONCE = 4;

/**
 * Writes `<model>.glb.br`, a brotli copy at the top quality, beside every `.glb` under `<distDir>/assets`. The site's
 * host compresses scripts, fonts and WebAssembly itself and leaves a model as it is, at about five times the bytes;
 * `.htaccess` serves the copy in the model's place (see `public/.htaccess`).
 *
 * The top quality is slow (about a megabyte a second), so a copy is kept in `cacheDir` under the SHA-256 of the model
 * it was made from, and a model that has not changed is not compressed again. A copy is written to a `.part` name and
 * then renamed, so a build stopped halfway leaves no short copy under a real name.
 */
export async function writeBrotliCopies(distDir: string, cacheDir: string): Promise<void> {
  const root = path.join(distDir, 'assets');
  const models = filesUnder(root, (name) => /\.glb$/i.test(name)).sort();
  fs.mkdirSync(cacheDir, { recursive: true });
  let rawBytes = 0;
  let brotliBytes = 0;
  let compressed = 0;
  const one = async (rel: string): Promise<void> => {
    const file = path.join(root, rel);
    const raw = await fs.promises.readFile(file);
    const cached = path.join(cacheDir, `${crypto.createHash('sha256').update(raw).digest('hex')}.br`);
    if (!fs.existsSync(cached)) {
      const packed = await new Promise<Buffer>((resolve, reject) => {
        zlib.brotliCompress(
          raw,
          { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: zlib.constants.BROTLI_MAX_QUALITY, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } },
          (error, result) => (error ? reject(error) : resolve(result)),
        );
      });
      const part = `${cached}.${process.pid}.part`;
      await fs.promises.writeFile(part, packed);
      await fs.promises.rename(part, cached);
      compressed++;
    }
    await fs.promises.copyFile(cached, `${file}.br`);
    rawBytes += raw.length;
    brotliBytes += fs.statSync(`${file}.br`).size;
  };
  const queue = [...models];
  await Promise.all(
    Array.from({ length: BROTLI_AT_ONCE }, async () => {
      for (let rel = queue.shift(); rel !== undefined; rel = queue.shift()) await one(rel);
    }),
  );
  console.log(
    `[brotli-models] ${models.length} models, ${(rawBytes / 1048576).toFixed(1)} MB as ${(brotliBytes / 1048576).toFixed(1)} MB of brotli copies (${compressed} compressed now, ${models.length - compressed} from the cache).`,
  );
}
