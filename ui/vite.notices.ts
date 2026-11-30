/**
 * The third-party notices: what a build carries of other people's packages, written by the build itself. A build
 * minifies the libraries and strips their license comments; most of their licenses ask that the notice travels with
 * the code. So the build lists every package whose code it rendered into a file (the page's chunks, the workers'
 * bundles, a package's wasm), reads each one's name, version and license from its `package.json` and its license and
 * notice files from its folder, and emits two files at the site's root:
 * - `third-party-notices.txt`: every package and the full text of its license files;
 * - `third-party-notices.json`: the list (`LibraryNotice`), which the Credits and licenses window fetches.
 *
 * The list is the bundle's own: the module ids Rollup rendered (`chunk.modules`, rendered length above zero), each
 * traced to the package folder under `node_modules` it sits in. The workers are bundled apart from the page, each
 * with its own plugin list, so the plugin comes as a pair sharing one set of ids: `collector` goes in
 * `worker.plugins`, `writer` in `plugins`. A package that reaches the build some other way than as a module (a
 * stylesheet compiled into the CSS) is named in `alsoShipped`, with why.
 *
 * A package with no license file, or whose `package.json` states no license, is named in the build's log and in both
 * files as it is; no text is made up for it. The dev server bundles nothing, so it writes no list: the window says so.
 *
 * The file also makes `virtual:asset-credits` (`assetCreditsPlugin`): the font folders with their license texts and
 * Lykill's own license file, for the same window.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import fs from 'fs';
import path from 'path';
import type { Plugin } from 'vite';
import {
  NOTICES_LIST_FILE,
  NOTICES_TEXT_FILE,
  type FontCredit,
  type LibraryNotice,
  type LibraryNoticeList,
  type LicenseText,
} from './src/components/studio/credits/credits.libraries';

/** A package that reaches the build without being a module of a chunk, and how. */
interface AlsoShipped {
  name: string;
  why: string;
}

/** A license or notice file by its name: `LICENSE`, `LICENSE.md`, `LICENCE.txt`, `LICENSE-MIT`, `NOTICE`, `COPYING`, a
 * font's `OFL.txt`. */
const LICENSE_FILE = /^(licen[sc]e|notice|copying|unlicense|ofl)([-._].*)?$/i;
/** A file of that name that is code, not a text. */
const CODE_FILE = /\.(js|cjs|mjs|ts|json)$/i;

/** The package folder a module id sits in: the innermost `node_modules/<name>` or `node_modules/@scope/<name>`. */
function packageRootOf(moduleId: string): string | null {
  const file = moduleId.replace(/^\0+/, '').split('?')[0].split(path.sep).join('/');
  const at = file.lastIndexOf('/node_modules/');
  if (at < 0) return null;
  const rest = file.slice(at + '/node_modules/'.length).split('/');
  const name = rest[0].startsWith('@') ? `${rest[0]}/${rest[1]}` : rest[0];
  return `${file.slice(0, at)}/node_modules/${name}`;
}

/** The license a `package.json` states: `license` as a string or `{ type }`, or the old `licenses` list; '' for none. */
function statedLicense(pkg: Record<string, unknown>): string {
  const one = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (value !== null && typeof value === 'object' && typeof (value as { type?: unknown }).type === 'string') return (value as { type: string }).type;
    return '';
  };
  const single = one(pkg.license);
  if (single !== '') return single;
  return Array.isArray(pkg.licenses) ? pkg.licenses.map(one).filter((l) => l !== '').join(' OR ') : '';
}

/** The package's web address as a link: its repository (a git URL made plain https), else its homepage; '' for none. */
function addressOf(pkg: Record<string, unknown>): string {
  const repository = pkg.repository;
  const raw = typeof repository === 'string' ? repository : typeof (repository as { url?: unknown } | undefined)?.url === 'string' ? (repository as { url: string }).url : '';
  const short = /^(?:github:)?([\w.-]+\/[\w.-]+)$/.exec(raw);
  const url = short ? `https://github.com/${short[1]}` : raw.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/^ssh:\/\/git@/, 'https://').replace(/\.git(#.*)?$/, '');
  if (/^https?:\/\//.test(url)) return url;
  return typeof pkg.homepage === 'string' && /^https?:\/\//.test(pkg.homepage) ? pkg.homepage : '';
}

/** One package as the build read it: its row of the list, and its license files' texts. */
interface ReadPackage {
  notice: LibraryNotice;
  texts: LicenseText[];
}

/** The label a kept text carries in the notices: where it came from, since its package does not hold it. */
const KEPT_LABEL = "from the package's repository at this version; its npm package leaves the file out";

/**
 * A package's row and texts. Where the package holds no license file, the text kept for that very version under
 * `keptDir` (`<name>@<version>/`, fetched from the package's own repository) stands in, labelled as such; a package
 * with neither has no text, and the build says so.
 */
function readPackage(root: string, shippedAs: string, keptDir: string): ReadPackage {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
  const own = licenseTextsIn(root);
  const kept = path.join(keptDir, `${String(pkg.name)}@${String(pkg.version)}`);
  const texts = own.length > 0 || !fs.existsSync(kept)
    ? own
    : licenseTextsIn(kept).map((t) => ({ file: `${t.file} (${KEPT_LABEL})`, text: t.text }));
  const files = texts.map((t) => t.file);
  return {
    notice: {
      name: String(pkg.name),
      version: String(pkg.version),
      license: statedLicense(pkg),
      url: addressOf(pkg),
      licenseFiles: files,
      shippedAs,
    },
    texts,
  };
}

const ASSET_CREDITS_ID = 'virtual:asset-credits';
const RESOLVED_ASSET_CREDITS_ID = `\0${ASSET_CREDITS_ID}`;
const FONT_FILE = /\.(ttf|otf|woff2?)$/i;

/** The license and notice texts in `dir`, by file name. */
function licenseTextsIn(dir: string): LicenseText[] {
  return fs.readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && LICENSE_FILE.test(e.name) && !CODE_FILE.test(e.name))
    .map((e) => e.name)
    .sort()
    .map((file) => ({ file, text: fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n').trimEnd() }));
}

/**
 * `virtual:asset-credits`, for the Credits and licenses window (typed in `src/vite-env.d.ts`), read from the files as
 * they stand when Vite makes the module, in a build and on the dev server alike:
 * - `fontCredits`: one record per folder under `fontsDir` that holds a font file, with every license text beside it; a
 *   folder with none is given with none, and the window says so;
 * - `ownLicense`: the license file at the repository's root (`repoDir`), its name and text, or `null` where there is
 *   none.
 */
export function assetCreditsPlugin(fontsDir: string, repoDir: string): Plugin {
  return {
    name: 'asset-credits',
    resolveId(id) {
      return id === ASSET_CREDITS_ID ? RESOLVED_ASSET_CREDITS_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ASSET_CREDITS_ID) return undefined;
      const fontCredits: FontCredit[] = fs.readdirSync(fontsDir, { withFileTypes: true })
        .filter((e) => e.isDirectory())
        .map((e) => e.name)
        .sort()
        .map((folder) => {
          const dir = path.join(fontsDir, folder);
          return { folder, fontFiles: fs.readdirSync(dir).filter((f) => FONT_FILE.test(f)).sort(), licenses: licenseTextsIn(dir) };
        })
        .filter((font) => font.fontFiles.length > 0);
      const ownLicense: LicenseText | null = licenseTextsIn(repoDir)[0] ?? null;
      return `export const fontCredits = ${JSON.stringify(fontCredits)};\nexport const ownLicense = ${JSON.stringify(ownLicense)};`;
    },
  };
}

const RULE = '='.repeat(80);

/** `third-party-notices.txt`: the packages as a list, then each with the full text of its license files. */
function noticesText(packages: ReadPackage[]): string {
  const head = [
    'THIRD-PARTY NOTICES',
    '',
    `The built files of Lykill carry code from the ${packages.length} packages below. Each is listed with the license its`,
    'package.json states, and the license and notice files of its package follow, whole and unchanged.',
    '',
    ...packages.map(({ notice }) => `  ${notice.name} ${notice.version}  (${notice.license || 'no license stated in its package.json'})${notice.shippedAs ? `  [${notice.shippedAs}]` : ''}`),
    '',
  ];
  const bodies = packages.flatMap(({ notice, texts }) => [
    RULE,
    `${notice.name} ${notice.version}`,
    `License: ${notice.license || 'no license stated in its package.json'}`,
    ...(notice.url ? [`Source: ${notice.url}`] : []),
    ...(notice.shippedAs ? [`In the build as: ${notice.shippedAs}`] : []),
    RULE,
    '',
    ...(texts.length === 0
      ? ['No license or notice file was found in this package.', '']
      : texts.flatMap(({ file, text }) => [`--- ${file} ---`, '', text, ''])),
  ]);
  return [...head, ...bodies].join('\n');
}

/**
 * The pair of plugins (see the file's head): `collector` for `worker.plugins`, `writer` for `plugins`. `nodeModulesDir`
 * is where an `alsoShipped` package is looked up by its name.
 */
export function noticesPlugins(nodeModulesDir: string, keptDir: string, alsoShipped: readonly AlsoShipped[]): { collector: Plugin; writer: Plugin } {
  // Every module id a bundle of this build rendered, the workers' bundles and the page's alike.
  const rendered = new Set<string>();
  const collect = (bundle: Record<string, { type: string; modules?: Record<string, { renderedLength: number }> }>): void => {
    for (const output of Object.values(bundle)) {
      if (output.type !== 'chunk' || !output.modules) continue;
      for (const [id, module] of Object.entries(output.modules)) if (module.renderedLength > 0) rendered.add(id);
    }
  };
  return {
    collector: {
      name: 'third-party-notices-collector',
      apply: 'build',
      generateBundle(_options, bundle) {
        collect(bundle);
      },
    },
    writer: {
      name: 'third-party-notices',
      apply: 'build',
      buildStart() {
        rendered.clear();
      },
      generateBundle(_options, bundle) {
        collect(bundle);
        const roots = new Map<string, string>();
        for (const id of rendered) {
          const root = packageRootOf(id);
          if (root !== null) roots.set(root, '');
        }
        for (const { name, why } of alsoShipped) {
          const root = path.join(nodeModulesDir, name).split(path.sep).join('/');
          if (!roots.has(root)) roots.set(root, why);
        }
        // One row per name and version: a package installed twice at one version is one package.
        const byKey = new Map<string, ReadPackage>();
        for (const [root, shippedAs] of roots) {
          const read = readPackage(fs.realpathSync(root), shippedAs, keptDir);
          byKey.set(`${read.notice.name}@${read.notice.version}`, read);
        }
        const packages = [...byKey.values()].sort((a, b) => a.notice.name.localeCompare(b.notice.name) || a.notice.version.localeCompare(b.notice.version));
        for (const { notice } of packages) {
          if (notice.licenseFiles.length === 0) this.warn(`[third-party-notices] ${notice.name} ${notice.version} is in the build and its package holds no license or notice file, and none is kept for it under notices/.`);
          if (notice.license === '') this.warn(`[third-party-notices] ${notice.name} ${notice.version} is in the build and its package.json states no license.`);
        }
        const list: LibraryNoticeList = { textFile: NOTICES_TEXT_FILE, libraries: packages.map((p) => p.notice) };
        this.emitFile({ type: 'asset', fileName: NOTICES_TEXT_FILE, source: noticesText(packages) });
        this.emitFile({ type: 'asset', fileName: NOTICES_LIST_FILE, source: JSON.stringify(list) });
        console.log(`[third-party-notices] ${packages.length} packages in the build, written to ${NOTICES_TEXT_FILE} and ${NOTICES_LIST_FILE}.`);
      },
    },
  };
}
