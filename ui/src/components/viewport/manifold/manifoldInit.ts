/**
 * The Manifold 3D WebAssembly module: one per context (`getManifold`).
 *
 * Resolves manifold.wasm using Vite URL asset imports (which also work inside a module worker) and
 * configures Emscripten initialization parameters with proper locateFile redirection; under Node the
 * bytes are read off disk.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import Module from 'manifold-3d';
import type { ManifoldToplevel, Manifold } from 'manifold-3d';
import manifoldWasmUrl from 'manifold-3d/manifold.wasm?url';

export type ManifoldModule = ManifoldToplevel;
export type ManifoldInstance = Manifold;

let manifoldPromise: Promise<ManifoldModule> | null = null;

/**
 * True only when a real Node runtime is present (the headless plate check and the other node scripts); a browser
 * bundle never exposes `process.versions.node`. Needed because Vite's `?url` import (`manifoldWasmUrl` below)
 * resolves to a browser-relative dev-server path (e.g. `/node_modules/manifold-3d/manifold.wasm`) that has no meaning
 * to Node's `fs`: handed to `locateFile` it throws `ENOENT` headlessly.
 *
 * Read through `globalThis` (not the bare `process` global), and the Node built-ins below are typed by hand: this
 * browser app has no `@types/node`, so they have no ambient type declarations for `tsc`.
 */
const nodeProcess = (globalThis as unknown as { process?: { versions?: { node?: string } } }).process;
const isNodeRuntime = !!nodeProcess && !!nodeProcess.versions && !!nodeProcess.versions.node;

/** The two Node built-ins `createManifold` loads (no `@types/node` here): just the calls it makes. */
interface NodeFsModule {
  readFileSync(path: string): Uint8Array;
}
interface NodeModuleModule {
  createRequire(url: string): { resolve(id: string): string };
}

/** A handle of the library's that frees its WASM memory on `delete()`. */
interface LibraryHandle {
  delete(): void;
}

/** The corners of the module this file reaches into; the typings do not name the vector classes. */
interface PolygonLibrary {
  Vector_vec2: new (...args: unknown[]) => LibraryHandle;
  CrossSection: object;
  Manifold: { extrude: unknown; revolve: unknown };
}

type PolygonsToSolid = (polygons: unknown, ...rest: unknown[]) => LibraryHandle;
type SectionOf = new (polygons: unknown, fillRule: string) => LibraryHandle & Record<'extrude' | 'revolve', (...args: unknown[]) => LibraryHandle>;

/**
 * Frees what manifold-3d's own JS wrapper leaks on every polygon it is handed. Its `polygons2vec` builds a
 * `Vector_vec2` per polygon, copies it into the outer vector with `push_back` and never deletes it (the same
 * code is in 3.5.4); the handles are not smart pointers, so no finalizer ever runs. The polygon-taking
 * `Manifold.extrude` and `Manifold.revolve` also build a `CrossSection` from the polygons and never delete it.
 *
 * The one place that cannot be avoided is here: the library's calls (`new CrossSection(polygons)`,
 * `CrossSection.ofPolygons`) build the vectors inside themselves. So, around each such call, every `Vector_vec2`
 * constructed during it is recorded and deleted when it returns (safe: `push_back` copied the points; nothing the
 * call returns holds one). `extrude` and `revolve` given polygons make their section here and delete it after.
 * Calls nest (the section's constructor runs inside them), so each call keeps its own record. No fork, no patch.
 * Runs once, at module init.
 */
function freePolygonTemporaries(mf: ManifoldModule): void {
  const lib = mf as unknown as PolygonLibrary;
  let made: LibraryHandle[] | null = null;
  lib.Vector_vec2 = new Proxy(lib.Vector_vec2, {
    construct(target, args, newTarget) {
      const vector = Reflect.construct(target, args, newTarget) as LibraryHandle;
      made?.push(vector);
      return vector;
    },
  });
  const sweeping = <R>(call: () => R): R => {
    const outer = made;
    const mine: LibraryHandle[] = [];
    made = mine;
    try {
      return call();
    } finally {
      made = outer;
      mine.forEach((v) => v.delete());
    }
  };
  const Section = lib.CrossSection as unknown as SectionOf;
  lib.CrossSection = new Proxy(Section, {
    apply: (target, self, args) => sweeping(() => Reflect.apply(target as unknown as () => unknown, self, args)),
    construct: (target, args, newTarget) => sweeping(() => Reflect.construct(target, args, newTarget)),
  });
  for (const name of ['extrude', 'revolve'] as const) {
    const original = lib.Manifold[name] as PolygonsToSolid;
    lib.Manifold[name] = (polygons: unknown, ...rest: unknown[]): LibraryHandle => {
      if (polygons instanceof (lib.CrossSection as unknown as SectionOf)) return original(polygons, ...rest);
      const section = new (lib.CrossSection as unknown as SectionOf)(polygons, 'Positive');
      try {
        return section[name](...rest);
      } finally {
        section.delete();
      }
    };
  }
}

/**
 * A fresh, initialized Manifold WebAssembly module with its own heap: `setup()` called and the polygon
 * temporaries wrapper in place, made once per context by `getManifold`.
 */
async function createManifold(): Promise<ManifoldModule> {
  // Headless Node: read the .wasm bytes straight off disk and hand them to
  // Emscripten via `wasmBinary`, which every module.js load path checks before ever calling
  // `locateFile`/`readAsync` -- bypasses the browser-only `?url` path entirely.
  let wasmBinary: Uint8Array | undefined;
  if (isNodeRuntime) {
    // Non-literal specifiers: keeps `tsc` from resolving these as typed module imports (no `@types/node`) and
    // keeps Vite from trying to bundle real Node built-ins into the browser build.
    const fsSpecifier = 'fs';
    const moduleSpecifier = 'module';
    const fsMod: NodeFsModule = await import(/* @vite-ignore */ fsSpecifier);
    const moduleMod: NodeModuleModule = await import(/* @vite-ignore */ moduleSpecifier);
    const nodeRequire = moduleMod.createRequire(import.meta.url);
    const wasmPath = nodeRequire.resolve('manifold-3d/manifold.wasm');
    wasmBinary = fsMod.readFileSync(wasmPath);
  }

  const mf = await Module({
    ...(wasmBinary ? { wasmBinary } : {}),
    locateFile: (path?: string) => {
      if (path && path.endsWith('.wasm')) {
        return manifoldWasmUrl;
      }
      return path ?? '';
    },
  });
  mf.setup();
  freePolygonTemporaries(mf);
  return mf;
}

/**
 * The context's one Manifold module (the main thread's, or a worker's own: each worker context has its
 * own module scope, so its own instance), made on the first call. A load that failed is not kept: the next call
 * starts a new one, so a caller that asks again is the retry (callers that are in flight share the one load, and
 * nothing here starts a load by itself).
 */
export function getManifold(): Promise<ManifoldModule> {
  if (manifoldPromise) return manifoldPromise;
  const load: Promise<ManifoldModule> = createManifold().catch((err: unknown) => {
    if (manifoldPromise === load) manifoldPromise = null;
    throw err;
  });
  manifoldPromise = load;
  return load;
}
