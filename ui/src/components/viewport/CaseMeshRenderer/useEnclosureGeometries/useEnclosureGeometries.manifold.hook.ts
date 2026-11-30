/**
 * useEnclosureGeometries.manifold.hook -- the WASM readiness stage.
 */
import { useEffect, useState } from 'react';
import { useBoardStore } from '@/stores/boardStore';
import { ENGINE_FAILURES, useCraftStore } from '@/stores/craftStore';
import { appendLog } from '@/stores/logStore';
import { getManifold, type ManifoldModule } from '../../manifold';
import { errorText, setBuildFailures, withheldStageLine } from '../../validation/caseFailures';

/** The waits before each new try after a failed load, ms: three tries more, then it waits for the board to change. */
const RETRY_DELAYS_MS: readonly number[] = [2000, 6000, 15000];

/** The mounted hooks whose load stands failed; the bar carries the line while any does. */
const failing = new Set<symbol>();

/** What to do while the engine has not loaded: the line's own, since nothing in the app fixes it. */
const ENGINE_RECOMMENDATION = 'The load is tried again; if the line stays, reload the page.';

/** The engine's failure as the bar's line on each half (the engine is the app's, not a half's): a case that cannot be
 * built, with the engine named as the reason, and no fix (an undo takes back nothing that caused it). While a craft is
 * open the same failure is the craft's line too, a counted error naming no part (`CraftFailure.kind`); the craft store
 * drops it when the craft closes. */
function publishEngineLoad(): void {
  for (const side of ['left', 'right'] as const) {
    setBuildFailures(side, 'engineLoad', failing.size === 0 ? [] : [{
      ...withheldStageLine(side, 'the case', 'the 3D engine could not be loaded'),
      recommendation: ENGINE_RECOMMENDATION,
      fix: { kind: 'none' },
    }]);
  }
  const craft = useCraftStore.getState();
  if (craft.open === null) return;
  craft.setFailures(ENGINE_FAILURES, failing.size === 0 ? [] : [{
    message: 'The craft could not be built: the 3D engine could not be loaded',
    kind: 'component_withheld',
    recommendation: ENGINE_RECOMMENDATION,
    fix: { kind: 'none' },
  }]);
}

/**
 * The WASM readiness flag, in place of publishing derived geometry into the store: a memo that needs
 * `manifold-3d` is gated on this state, which a `useEffect` populates once the module resolves.
 * It sits above the memos that read it, because both the flat outline and the baseplate drilling
 * are gated on the same flag. A load that fails is named in the bar and tried again after a wait, three times, and
 * again whenever the active board changes; the line clears when a load succeeds.
 */
export function useManifoldModule(): ManifoldModule | null {
  const [mfModule, setMfModule] = useState<ManifoldModule | null>(null);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);

  useEffect(() => {
    let isMounted = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const token = Symbol('manifoldLoad');
    const attempt = (n: number): void => {
      getManifold().then((m) => {
        if (!isMounted) return;
        if (failing.delete(token)) publishEngineLoad();
        setMfModule(m);
      }).catch((err: unknown) => {
        if (!isMounted) return;
        appendLog({ level: 'error', source: 'app', message: `The 3D engine could not be loaded (try ${n + 1}): ${errorText(err).replace(/\s*\n\s*/g, ' ')}` });
        failing.add(token);
        publishEngineLoad();
        if (n < RETRY_DELAYS_MS.length) timer = setTimeout(() => attempt(n + 1), RETRY_DELAYS_MS[n]);
      });
    };
    attempt(0);
    return () => {
      isMounted = false;
      if (timer !== undefined) clearTimeout(timer);
      if (failing.delete(token)) publishEngineLoad();
    };
  }, [activeBoardId]);

  return mfModule;
}
