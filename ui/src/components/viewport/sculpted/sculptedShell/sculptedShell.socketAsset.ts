/**
 * sculptedShell.socketAsset.ts -- a sculpted half's socket assets: every socket file the half's keys mount, each once
 * (`socketBodyPaths`), which the full case unions whole (`sculptedShell.composite.ts`), and the selected socket's URL
 * for the half, which the stamp names (the plate is built from placeholders, each socket's scanned band from the
 * registry, `sculptedPlate.band.ts`). The bytes are fetched here, on the main thread; the template is made from them in
 * the build's worker (`sculptedShell.workerJobs.ts`), which the hook hands them to. While a GLB of the current URLs
 * loads, no set is handed out; a set that fails to load is a red line in the collisions bar, since the half's case is
 * never built without it.
 *
 * The set is named twice: `assetKey`, the GLBs and the switch (the worker reads it once per set), and the template's
 * `key`, which adds the variant and the LED orientation. The registry depth the GLB carries is informational and not
 * in either key.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo, useState } from 'react';
import { fetchSocketGlbBytes, type SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SculptedGlb, SculptedTemplateGlbs, SculptedTemplateSpec } from './sculptedShell.workerProtocol';
import { resolveSocketModelPath } from '../../keyModels/keyModels.socketPaths';
import { socketBodyPaths, type UnresolvedSocket } from './sculptedShell.composite';
import type { SwitchType } from '@/types/keyboardTypes';
import { errorText, plainReason, setBuildFailures } from '../../validation/caseFailures';
import { halfName } from '../../validation/halfName';
import type { CaseFailure } from '../../validation/types';

/** The collisions bar's slot for a half's socket models. */
const SOCKET_GLB_SLOT = 'socketGlbs';

/** The bar's slot for the sockets whose part resolves no scanned band. */
const SOCKET_UNRESOLVED_SLOT = 'socketUnresolved';

/** The sockets with no scanned band, as the bar's lines: each an error naming its key, counted and blocking the
 * export, since its file is not fetched and the plate cannot be built without it. */
function socketUnresolvedLines(side: 'left' | 'right', unresolved: readonly UnresolvedSocket[]): CaseFailure[] {
  return unresolved.map(({ keyId, reason }) => ({
    kind: 'build_failed',
    message: `${halfName(side)}: the socket of ${keyId} resolves no scanned band, so its model is not loaded: ${reason}`,
    keyIds: [keyId],
    recommendation: 'Choose a socket that has a scanned band, or scan this one (npm run sockets:measure -- --bands).',
  }));
}

/** A half's socket models that did not load, as the bar's line: an error, counted and blocking the export, since the
 * half's case is never built without them. The files are named by their own names; the cause's words when plain. */
function socketGlbFailureLine(side: 'left' | 'right', urls: readonly string[], err: unknown): CaseFailure {
  // The fetch names its URL first (`fetchSocketGlbBytes`); the line names the files already.
  const reason = plainReason(urls.reduce((text, url) => text.split(`${url}: `).join(''), errorText(err)));
  const files = urls.map((url) => url.split('/').pop() ?? url).join(', ');
  return {
    kind: 'build_failed',
    message: `${halfName(side)}: the socket models (${files}) did not load, so the case is not built${reason === null ? '' : `: ${reason}`}`,
    keyIds: [],
    recommendation: 'Put the socket GLB its path names in the sockets folder, or choose another socket.',
  };
}

/** The bytes of every URL in `urls` (`|`-joined). A set that fails to load is the half's line in the collisions bar
 * (`socketGlbFailureLine`); a set that loads clears it; a load the half has stopped asking for (`isCurrent` false when it
 * ends) writes nothing. Rejects as the load did. */
async function loadSocketGlbSet(urls: string, side: 'left' | 'right', isCurrent: () => boolean = () => true): Promise<SculptedGlb[]> {
  const list = urls ? urls.split('|') : [];
  try {
    const glbs = await Promise.all(list.map(async (url) => ({ url, buffer: await fetchSocketGlbBytes(url) })));
    if (isCurrent()) setBuildFailures(side, SOCKET_GLB_SLOT, []);
    return glbs;
  } catch (err) {
    if (isCurrent()) setBuildFailures(side, SOCKET_GLB_SLOT, [socketGlbFailureLine(side, list, err)]);
    throw err;
  }
}

/** The bytes of every URL in `urls` (one string, `|`-joined, so a re-render with the same files asks for nothing), or
 * `null` while any loads and after a failure, which the bar names (`loadSocketGlbSet`) until the files change. */
function useSocketGlbSet(urls: string, side: 'left' | 'right'): SculptedGlb[] | null {
  const [set, setSet] = useState<{ urls: string; glbs: SculptedGlb[] } | null>(null);
  useEffect(() => {
    let alive = true;
    loadSocketGlbSet(urls, side, () => alive)
      .then((glbs) => { if (alive) setSet({ urls, glbs }); })
      .catch(() => { if (alive) setSet(null); });
    return () => {
      alive = false;
      setBuildFailures(side, SOCKET_GLB_SLOT, []);
    };
  }, [urls, side]);
  return set && set.urls === urls ? set.glbs : null;
}

export interface SculptedSocketAssets {
  /** The selected socket's GLB for this half (the stamp names it). */
  socketUrl: string;
  /** The template the worker is to make, and its GLBs: `null` while an asset of the current URLs loads. */
  spec: SculptedTemplateSpec | null;
  glbs: SculptedTemplateGlbs | null;
}

export function useSculptedSocketAssets(args: {
  side: 'left' | 'right';
  switchType: SwitchType;
  socketVariant: string;
  ledOrientation: 'auto_hand' | 'north' | 'south';
  /** The registry's socket height, carried in the parsed bodies (informational). */
  socketDepthMm: number;
  /** The half's sockets: which socket each mounts (the placeholders' key). */
  sockets: readonly SocketCriticalPoints3D[];
}): SculptedSocketAssets {
  const { side, switchType, socketVariant, ledOrientation, socketDepthMm, sockets } = args;
  const socketUrl = useMemo(
    () => resolveSocketModelPath(socketVariant, switchType, side, ledOrientation),
    [socketVariant, switchType, side, ledOrientation],
  );

  // Every socket file the keys mount, each once (a pose change names the same files).
  const bodyPaths = useMemo(
    () => socketBodyPaths(sockets, { switchType, socketVariant, side, ledOrientation }),
    [sockets, switchType, socketVariant, side, ledOrientation],
  );
  const bodyUrls = useMemo(() => bodyPaths.paths.join('|'), [bodyPaths]);
  useEffect(() => {
    setBuildFailures(side, SOCKET_UNRESOLVED_SLOT, socketUnresolvedLines(side, bodyPaths.unresolved));
    return () => setBuildFailures(side, SOCKET_UNRESOLVED_SLOT, []);
  }, [bodyPaths, side]);
  const bodyGlbs = useSocketGlbSet(bodyUrls, side);
  const glbs = useMemo<SculptedTemplateGlbs | null>(() => (bodyGlbs ? { bodies: bodyGlbs } : null), [bodyGlbs]);
  const spec = useMemo<SculptedTemplateSpec | null>(() => {
    if (!glbs) return null;
    const assetKey = [side, switchType, ...glbs.bodies.map((g) => g.url)].join('|');
    return {
      key: `${assetKey}|${socketVariant}|${ledOrientation}`, assetKey, switchType, socketVariant, ledOrientation, socketDepthMm,
    };
  }, [glbs, side, switchType, socketVariant, ledOrientation, socketDepthMm]);
  return { socketUrl, spec, glbs };
}
