/**
 * craftBox.hook.ts -- the open box's baseplate built off the render, beside the panels (`craftPanel.hook.ts`, where the
 * front and back carry the corner blocks). The baseplate keeps its solid under a key of what it reads (the screw, the footprint
 * and the project's bump-on cut), so the Height slider leaves it. Its solid also goes into the craft store (`builtBaseplate`), which the
 * export writes. Whatever its build refused, a baseplate that is not one whole solid, and a box whose joinery does not
 * fit go to the collisions bar through the store's failures. A baseplate that cannot be built has no solid: nothing
 * stands in for it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useRef, useState } from 'react';
import type * as THREE from 'three';
import { BOX_FAILURES, useCraftStore, type CraftFailure } from '@/stores/craftStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { smidBlockFitLines } from '@/data/smidLoader.blocks';
import type { LykillSmid } from '@/types/lykillSmid';
import { useManifoldModule } from '../CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.manifold.hook';
import { buildCraftBaseplate, type CraftBaseplateBuild } from './craftBox.baseplate';
import { brokenSolidLine } from './craftPanel.build';

/** The baseplate as built: the key of what it read, its solid (null where it could not be built) and the bar's lines. */
interface BaseplateBuilt {
  key: string;
  build: CraftBaseplateBuild | null;
  lines: CraftFailure[];
}

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The project's bump-on cut the feet's pockets take. */
type BumponFigure = { bumponDiameterMm?: number; bumponDepthMm?: number };

/** What the baseplate reads: the screw and its head, the footprint and the bump-on cut. */
const baseplateKeyOf = (craft: LykillSmid, cut: BumponFigure): string => JSON.stringify([
  craft.screwSize, craft.size.lengthMm, craft.size.widthMm, craft.kind === 'box' ? [craft.screwHeadStyle, cut.bumponDiameterMm, cut.bumponDepthMm] : null,
]);

/**
 * Builds the open box's baseplate and publishes its lines and the joinery's (see the header). Returns the baseplate's
 * solid, which the scene draws; null for a Panel, and while it is not built.
 */
export function useCraftBoxBuild(file: LykillSmid | null): THREE.BufferGeometry | null {
  const mf = useManifoldModule();
  const bumponDiameterMm = useKeyboardStore((s) => s.bumponDiameterMm);
  const bumponDepthMm = useKeyboardStore((s) => s.bumponDepthMm);
  const cache = useRef<BaseplateBuilt | null>(null);
  const [built, setBuilt] = useState<BaseplateBuilt | null>(null);

  useEffect(() => {
    const publish = (next: BaseplateBuilt | null, lines: CraftFailure[]): void => {
      cache.current = next;
      setBuilt(next);
      const solid = next?.build ?? null;
      useCraftStore.getState().setBuiltBaseplate(solid === null ? null : { geometry: solid.geometry, expectedGenus: solid.expectedGenus });
      useCraftStore.getState().setFailures(BOX_FAILURES, lines);
    };
    if (file === null || file.kind !== 'box' || mf === null) {
      publish(null, []);
      return;
    }
    const cut = { bumponDiameterMm, bumponDepthMm };
    const key = baseplateKeyOf(file, cut);
    let baseplate = cache.current;
    if (baseplate === null || baseplate.key !== key) {
      try {
        const build = buildCraftBaseplate(mf, file, cut);
        const broken = brokenSolidLine(mf, `The baseplate of ${file.name}`, build);
        baseplate = {
          key, build,
          lines: [...(broken === null ? [] : [broken]), ...build.lines.map((line) => `The baseplate of ${file.name}: ${line}.`)].map((message) => ({ message })),
        };
      } catch (err) {
        console.debug(`craft baseplate (${file.id}) failed:`, err);
        baseplate = { key, build: null, lines: [{ message: `The baseplate of ${file.name} could not be built: ${errorText(err)}` }] };
      }
    }
    const fitLines = smidBlockFitLines(file).map((line) => ({ message: `The joinery of ${file.name}: ${line}.` }));
    publish(baseplate, [...fitLines, ...baseplate.lines]);
  }, [mf, file, bumponDiameterMm, bumponDepthMm]);

  useEffect(() => () => {
    useCraftStore.getState().setBuiltBaseplate(null);
    useCraftStore.getState().setFailures(BOX_FAILURES, []);
  }, []);

  return built?.build?.geometry ?? null;
}
