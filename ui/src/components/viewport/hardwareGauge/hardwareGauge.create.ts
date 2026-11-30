/**
 * hardwareGauge.create.ts -- the picker's Create: build the gauge for the selection and download it as a binary STL.
 * A gauge that fails a check of its solid (one closed body, no self-intersection, the switch envelopes, the thin
 * wall) is not written, and why is named. A measured clearance that misses its rule does not stop it: the gauge is
 * written as built and each miss is named in the collisions bar (`hardwareGauge.misses.ts`).
 *
 * Browser-side: the font and the socket models are fetched from the app's assets. The font is
 * fetched once and kept; each socket body is parsed per Create and deleted after it, so no Manifold
 * outlives the build it was made for.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { getManifold } from '../manifold/manifoldInit';
import { fetchSocketGlbBytes, parseSocketGlb } from '../shell/socketSolid';
import { downloadBlob, exportBufferGeometryToBinarySTL } from '@/services/exportService';
import { buildHardwareGauge } from './hardwareGauge.build';
import { listGaugeItems } from './hardwareGauge.catalog';
import { describeGaugeVerdict } from './hardwareGauge.checks';
import { GaugeBedError } from './hardwareGauge.layout';
import { GAUGE_FONT_URL, parseGaugeFont, type GaugeFont } from './hardwareGauge.font';
import { publishGaugeMisses } from './hardwareGauge.misses';
import type { GaugeBuild, GaugeSocketBody, GaugeTolerances } from './hardwareGauge.types';

export interface GaugeCreateResult {
  ok: boolean;
  message: string;
}

let fontPromise: Promise<GaugeFont> | null = null;

async function fetchFont(): Promise<GaugeFont> {
  const response = await fetch(GAUGE_FONT_URL);
  if (!response.ok) throw new Error(`${GAUGE_FONT_URL}: fetch failed (${response.status})`);
  return parseGaugeFont(await response.arrayBuffer());
}

/** The font, fetched once; a failed fetch is forgotten so the next Create tries again. */
function loadFont(): Promise<GaugeFont> {
  if (!fontPromise) {
    fontPromise = fetchFont();
    fontPromise.catch(() => { fontPromise = null; });
  }
  return fontPromise;
}

/** Builds, checks and downloads the gauge holding the items whose ids are in `selectedIds`, its insert bores and magnet
 * seats at the Export tab's `tolerances` (as the case cuts them). */
export async function createHardwareGauge(selectedIds: ReadonlySet<string>, tolerances: GaugeTolerances): Promise<GaugeCreateResult> {
  const all = listGaugeItems();
  const items = all.filter((i) => selectedIds.has(i.id));
  if (items.length === 0) return { ok: false, message: 'Nothing selected.' };
  publishGaugeMisses(null);

  const [mf, font] = await Promise.all([getManifold(), loadFont()]);
  const sockets = new Map<string, GaugeSocketBody>();
  try {
    for (const item of items) {
      if (item.kind !== 'socket') continue;
      const bytes = await fetchSocketGlbBytes(item.modelPath);
      sockets.set(item.id, { item, body: parseSocketGlb(bytes, mf, item.modelHeightMm, item.modelPath) });
    }
    let build: GaugeBuild;
    try {
      build = buildHardwareGauge({ mf, font, items, sockets, allItems: all, tolerances });
    } catch (err) {
      if (err instanceof GaugeBedError) return { ok: false, message: err.message };
      throw err;
    }
    try {
      if (!build.verdict.pass) {
        return { ok: false, message: `${build.fileName} was not written: ${describeGaugeVerdict(build.verdict)}` };
      }
      const bytes = exportBufferGeometryToBinarySTL(build.geometry, `Lykill ${build.fileName}`);
      downloadBlob(new Blob([bytes as BlobPart], { type: 'model/stl' }), build.fileName);
      publishGaugeMisses({ fileName: build.fileName, misses: build.measureFailures });
      const { lengthMm, depthMm, maxThicknessMm } = build.layout;
      const missed = build.measureFailures.length;
      return {
        ok: true,
        message: `${build.fileName}: ${items.length} gauge${items.length === 1 ? '' : 's'}, `
          + `${lengthMm.toFixed(1)} x ${depthMm.toFixed(1)} x ${maxThicknessMm.toFixed(1)} mm, prints face down; checks passed`
          + (missed === 0 ? '.' : `; ${missed} measured clearance${missed === 1 ? '' : 's'} miss the rule, named in the collisions bar.`),
      };
    } finally {
      build.geometry.dispose();
    }
  } finally {
    for (const s of sockets.values()) s.body.manifold.delete();
  }
}
