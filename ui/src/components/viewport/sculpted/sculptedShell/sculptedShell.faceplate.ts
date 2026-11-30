/**
 * sculptedShell.faceplate.ts -- the faceplate test fit of a sculpted half, made for an export (Print Faceplate for
 * Sizing): the plate stage's solid with every socket's whole GLB unioned into its hole by the export's own join
 * (`sculptedFaceplateSolid`, `sculptedShell.exportSolid.ts`), finished and exact, in the half's own worker.
 *
 * Each half in the viewport registers where its current inputs are read (`registerSculptedFaceplateSource`, the hook:
 * its stamp, its template and its build input, read at the moment of asking); `makeSculptedFaceplate` asks that half's
 * worker for the faceplate as a queued job (`SculptedShellWorkerClient.requestQueued`), which takes no build of the
 * screen's place and is always answered. Nothing is built for the screen and the half's stage cache is untouched.
 *
 * The faceplate is refused, with the reason, when the half is not in the viewport, its socket template is not made, the
 * job throws, an edit moves the half's stamp while it runs, the time limit passes, or the solid fails its tripwire (not
 * one body, or a genus other than the one its sockets and holes make): nothing incomplete or broken is handed back.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { TopologyCheckResult } from '../../shell/shellChecks';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { sculptedShellWorker } from './sculptedShell.workerClient';
import type { SculptedSide, SculptedWireBuildInput } from './sculptedShell.workerProtocol';

/** What a half hands an export that asks for its faceplate: the stamp of its inputs, the template its worker holds and
 * the build input; `null` while it has no inputs or no template made. */
interface SculptedFaceplateInputs {
  stamp: string;
  templateKey: string;
  input: SculptedWireBuildInput;
}

type FaceplateSource = () => SculptedFaceplateInputs | null;

const sources = new Map<SculptedSide, FaceplateSource>();

/** The half's current inputs, read when an export asks (see the header). Returns the release. */
export function registerSculptedFaceplateSource(side: SculptedSide, source: FaceplateSource): () => void {
  sources.set(side, source);
  return () => {
    if (sources.get(side) === source) sources.delete(side);
  };
}

/** How long a half's faceplate may take, ms: the plate and its sockets are a fraction of the whole case's few seconds,
 * so this is many times the longest honest run. */
const FACEPLATE_LIMIT_MS = 90_000;

export type SculptedFaceplateOutcome =
  | { ok: true; mesh: ShellMeshArrays; tripwire: TopologyCheckResult }
  | { ok: false; reason: string };

/** The half's faceplate test fit (see the header), or why it cannot be made. */
export function makeSculptedFaceplate(side: SculptedSide): Promise<SculptedFaceplateOutcome> {
  const asked = sources.get(side)?.() ?? null;
  if (!asked) return Promise.resolve({ ok: false, reason: `the ${side} half is not built in the viewport yet (its socket models are loading)` });
  return new Promise((resolve) => {
    let settled = false;
    function settle(outcome: SculptedFaceplateOutcome): void {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
    }
    const timer = setTimeout(() => settle({ ok: false, reason: `the ${side} faceplate was not made within ${Math.round(FACEPLATE_LIMIT_MS / 1000)} s` }), FACEPLATE_LIMIT_MS);
    sculptedShellWorker().requestQueued(side, asked.templateKey, { kind: 'faceplate', input: asked.input }, {
      done: (result) => {
        if (!result) { settle({ ok: false, reason: `the ${side} half's socket template changed before its faceplate was made` }); return; }
        if (sources.get(side)?.()?.stamp !== asked.stamp) { settle({ ok: false, reason: `an edit of the ${side} half while its faceplate was being made` }); return; }
        const { tripwire } = result;
        if (!tripwire.pass) {
          settle({ ok: false, reason: `the ${side} faceplate is not a sound solid (${tripwire.issues.map((i) => i.message).join('; ')})` });
          return;
        }
        settle({ ok: true, mesh: result.mesh, tripwire });
      },
      fail: (err) => settle({ ok: false, reason: `the ${side} faceplate could not be made: ${err.message.split('\n')[0]}` }),
    });
  });
}
