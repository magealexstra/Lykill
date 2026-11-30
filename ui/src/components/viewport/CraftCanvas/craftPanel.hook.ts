/**
 * craftPanel.hook.ts -- the open craft's panels built off the render: a Panel's one, a Box's five (the top and the four
 * sides). Each panel is resolved against the catalog, its socket models fetched, and `buildCraftPanel` run, one build for
 * every face. A face keeps its solid under a key of what it reads (the craft's id, screw size and head style, its
 * rectangle, its screw holes, its own panel, and for a face whether it carries its corner blocks), so an edit rebuilds only the
 * faces it changes: the Height slider rebuilds the four sides and leaves the top, the header's Hardware pill the front and
 * the back, which carry the corner blocks at that stage.
 * Every face's solid also goes into the craft store (`builtFaces`, with the stage it was built at), which the export
 * writes; whatever a build refused goes to the collisions bar through the store's failures, a part whose socket stands
 * where a face's corner block is among them (`craftBlockStripLines`), and a part whose socket reaches into one of the
 * face's screw holes, or the recess of their heads, another (`craftScrewHoleLines`), and a corner part's
 * (`craftCornerLines`). Parts that meet each other are the pair solver's to name (`craftBox.clearance.ts`).
 * A face's key holds the corner cuts other panels' parts make through it and the corners joined panels meet at. The panels a corner mount links are drawn each
 * at its own frame and checked each as its own panel, and the store holds them as the one piece they print as
 * (`craftCornerJoinsOf`, `joinedCornerPiece`), under the first panel's face; that piece is checked again as one solid.
 * A panel a part line names carries no
 * tripwire line of its own: the part line says why it is not one whole solid; the tripwire's line stays for a panel no
 * check names. A panel that cannot be built has no solid: nothing stands in for it.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import type * as THREE from 'three';
import type { ManifoldToplevel } from 'manifold-3d';
import { BUILD_FAILURES, useCraftStore, type BuiltFaces, type BuiltPanel, type CraftFailure, type CraftStage } from '@/stores/craftStore';
import { useKeyboardStore } from '@/stores/keyboardStore';
import type { InsertBoreTolerances } from '@/types/keyboardTypes.fastenerMode';
import type { LykillSmid, SmidBoxFace, SmidPanel } from '@/types/lykillSmid';
import { facePanelsOf } from '@/components/studio/craft/craftPartEdits';
import { smidFaceExtentOf } from '@/data/smidLoader.extent';
import { smidFaceCarriesBlocks } from '@/data/smidLoader.blocks';
import { fetchSocketGlbBytes } from '../shell/socketSolid';
import { useManifoldModule } from '../CaseMeshRenderer/useEnclosureGeometries/useEnclosureGeometries.manifold.hook';
import { brokenSolidLine, buildCraftPanel, joinedCornerPiece, PartsOffPanelError, type CraftPanelBuild } from './craftPanel.build';
import {
  craftBlockStripLines, craftScrewHoleLines, craftSocketPathsOf, resolveCraftParts, type CraftPartPlacement,
} from './craftPanel.parts';
import { craftCornerCutsOn, craftCornerJoinsOf, craftCornerLines, craftJoinedCornersOf, craftScrewHolesOf, type CraftCornerJoin } from './craftPanel.corner';

/** What a craft's panel build calls the panel of `face` in its lines: a box's by its face, a panel's by the craft. The
 * one rule; the Cutter's craft-hole dots read their panel's line by it too. */
export const craftPanelNameOf = (craft: { kind: string; name: string }, face: string): string =>
  craft.kind === 'box' ? `${craft.name}'s ${face}` : craft.name;

/** One face of the craft as the scene draws it: its parts as placed, and its solid once built. */
export interface CraftFaceDrawn {
  face: SmidBoxFace;
  placed: readonly CraftPartPlacement[];
  geometry: THREE.BufferGeometry | null;
}

/** A face as built: the key of what it read, its solid (null where it could not be built) and the bar's lines. */
interface FaceBuilt {
  key: string;
  build: CraftPanelBuild | null;
  lines: CraftFailure[];
}

const NO_BUILDS: ReadonlyMap<SmidBoxFace, FaceBuilt> = new Map();

/** A piece of joined panels as built: the key of its panels' keys, and its solid (null where a panel of it did not build). */
interface JoinBuilt {
  key: string;
  piece: BuiltPanel | null;
}

/** The faces that built, as the store keeps them for the export: a piece of joined panels under its owner's face, its
 * other panels not on their own. */
function builtFacesOf(builds: ReadonlyMap<SmidBoxFace, FaceBuilt>, joins: ReadonlyMap<SmidBoxFace, JoinBuilt & { members: readonly SmidBoxFace[] }>, stage: CraftStage): BuiltFaces {
  const faces: Partial<Record<SmidBoxFace, BuiltPanel>> = {};
  const joined = new Set([...joins.values()].flatMap((j) => j.members));
  for (const [face, { build }] of builds) {
    const join = joins.get(face);
    if (join !== undefined) {
      if (join.piece !== null) faces[face] = join.piece;
    } else if (build !== null && !joined.has(face)) faces[face] = { geometry: build.geometry, expectedGenus: build.expectedGenus };
  }
  return { stage, faces };
}

/** The pieces `joins` of `craft` joined from `builds`, each kept from `kept` while its panels' keys stand (a piece is
 * never drawn, so it holds nothing on the GPU to free). Returns the pieces by owner and the line of each that is not one whole solid. */
function joinPieces(
  mf: ManifoldToplevel, craft: LykillSmid, joins: readonly CraftCornerJoin[], builds: ReadonlyMap<SmidBoxFace, FaceBuilt>,
  kept: ReadonlyMap<SmidBoxFace, JoinBuilt>,
): { pieces: Map<SmidBoxFace, JoinBuilt & { members: readonly SmidBoxFace[] }>; lines: CraftFailure[] } {
  const pieces = new Map<SmidBoxFace, JoinBuilt & { members: readonly SmidBoxFace[] }>();
  const lines: CraftFailure[] = [];
  for (const join of joins) {
    const faces = [join.owner, ...join.members];
    const key = JSON.stringify(faces.map((f) => builds.get(f)?.key ?? null));
    const before = kept.get(join.owner);
    let piece: BuiltPanel | null;
    if (before !== undefined && before.key === key) {
      piece = before.piece;
    } else {
      const panels = new Map(faces.flatMap((f) => {
        const build = builds.get(f)?.build;
        return build === undefined || build === null ? [] : [[f, build] as const];
      }));
      try {
        piece = panels.size === faces.length ? joinedCornerPiece(mf, craft, join, panels) : null;
      } catch (err) {
        piece = null;
        lines.push({ message: `The ${faces.join(' and ')} of ${craft.name} could not be joined into one piece: ${errorText(err)}` });
      }
    }
    pieces.set(join.owner, { key, piece, members: join.members });
    const broken = piece === null ? null : brokenSolidLine(mf, `The ${faces.join(' and ')} of ${craft.name}, one piece`, piece);
    if (broken !== null) lines.push({ message: broken });
  }
  return { pieces, lines };
}

const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));

/** The socket models of `paths` fetched, by path, once per set of paths; or the line of why they did not come. */
function useSocketBytes(paths: readonly string[]): { bytes: ReadonlyMap<string, ArrayBuffer> | null; failure: string | null } {
  const key = paths.join('|');
  const [loaded, setLoaded] = useState<{ key: string; bytes: ReadonlyMap<string, ArrayBuffer> | null; failure: string | null } | null>(null);
  useEffect(() => {
    let isMounted = true;
    Promise.all(paths.map(async (path) => [path, await fetchSocketGlbBytes(path)] as const))
      .then((entries) => { if (isMounted) setLoaded({ key, bytes: new Map(entries), failure: null }); })
      .catch((err: unknown) => {
        console.debug(`craft socket models (${key}) failed:`, err);
        if (isMounted) setLoaded({ key, bytes: null, failure: `The socket models did not load: ${errorText(err)}` });
      });
    return () => { isMounted = false; };
    // `key` is `paths`' value identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return loaded !== null && loaded.key === key ? loaded : { bytes: null, failure: null };
}

/** Whether `face` of `craft` carries corner blocks at the craft's stage: a box's carrying faces, at the Hardware stage. */
function carriesBlocks(craft: LykillSmid, face: SmidBoxFace, isHardware: boolean): boolean {
  return craft.kind === 'box' && isHardware && smidFaceCarriesBlocks(face);
}

/** What a face reads: the same key, the same solid. Its parts are read where they stand (`placed`), a corner part's place
 * its corner's on the box as it is. */
function faceKeyOf(
  craft: LykillSmid, face: SmidBoxFace, panel: SmidPanel, placed: readonly CraftPartPlacement[], withBlocks: boolean,
  insertBoreToleranceMm: InsertBoreTolerances | undefined,
): string {
  return JSON.stringify([
    craft.id, craft.screwSize, craft.kind === 'box' ? craft.screwHeadStyle : null, smidFaceExtentOf(craft, face),
    craftScrewHolesOf(craft, face), panel, placed.map((p) => [p.part.id, p.place]), withBlocks, insertBoreToleranceMm ?? null,
    craftCornerCutsOn(craft, face), craftJoinedCornersOf(craft),
  ]);
}

/** One face built, or the lines of why it was not. A panel that is not the solid it was built to be is kept and named;
 * the export refuses it. */
function buildFace(input: {
  mf: ManifoldToplevel; craft: LykillSmid; face: SmidBoxFace; panel: SmidPanel;
  placed: readonly CraftPartPlacement[]; socketBytes: ReadonlyMap<string, ArrayBuffer>; withBlocks: boolean;
  insertBoreToleranceMm: InsertBoreTolerances | undefined;
}): FaceBuilt {
  const { craft, face } = input;
  const key = faceKeyOf(craft, face, input.panel, input.placed, input.withBlocks, input.insertBoreToleranceMm);
  const name = craftPanelNameOf(craft, face);
  try {
    const build = buildCraftPanel(input);
    const broken = brokenSolidLine(input.mf, `The panel of ${name}`, build);
    // A hole that cuts nothing is named on the panel's line, as a part off its panel is.
    const holeLines = build.holeLines.map((line) => ({ message: `The panel of ${name}: ${line}` }));
    return { key, build, lines: [...holeLines, ...(broken === null ? [] : [{ message: broken }])] };
  } catch (err) {
    console.debug(`craft panel build (${craft.id} ${face}) failed:`, err);
    // A part off the panel is named, one line each, so the bar lists it and the scene lights it.
    const lines = err instanceof PartsOffPanelError
      ? err.parts.map(({ partId, text }) => ({ partId, message: `The panel of ${name} could not be built: ${text}` }))
      : [{ message: `The panel of ${name} could not be built: ${errorText(err)}` }];
    return { key, build: null, lines };
  }
}

/**
 * Builds the open craft's panels and publishes them (see the header). Returns each face with its parts as placed and its
 * solid, which the scene draws. The panels are rebuilt whenever the file or the Manifold module changes.
 */
export function useCraftPanelBuild(file: LykillSmid | null): CraftFaceDrawn[] {
  const mf = useManifoldModule();
  const isHardware = useCraftStore((s) => s.stage === 'hardware');
  const insertBoreToleranceMm = useKeyboardStore((s) => s.insertBoreToleranceMm);
  // A corner part stands where the box's size puts its corner, so the parts resolve against the whole file.
  const resolved = useMemo(
    () => (file === null ? [] : facePanelsOf(file.panels).map(({ face, panel }) => ({ face, panel, ...resolveCraftParts(file, face, panel.parts, insertBoreToleranceMm) }))),
    [file, insertBoreToleranceMm],
  );
  const paths = useMemo(() => [...new Set(resolved.flatMap((f) => craftSocketPathsOf(f.placed)))], [resolved]);
  const { bytes, failure: loadFailure } = useSocketBytes(paths);
  const cache = useRef<ReadonlyMap<SmidBoxFace, FaceBuilt>>(NO_BUILDS);
  const joinCache = useRef<ReadonlyMap<SmidBoxFace, JoinBuilt>>(new Map());
  const [faceBuilds, setFaceBuilds] = useState<ReadonlyMap<SmidBoxFace, FaceBuilt>>(NO_BUILDS);

  useEffect(() => {
    const { setBuiltFaces, setFailures } = useCraftStore.getState();
    const publish = (
      builds: ReadonlyMap<SmidBoxFace, FaceBuilt>, joins: ReadonlyMap<SmidBoxFace, JoinBuilt & { members: readonly SmidBoxFace[] }>,
      lines: CraftFailure[],
    ): void => {
      cache.current = builds;
      joinCache.current = joins;
      setFaceBuilds(builds);
      setBuiltFaces(builtFacesOf(builds, joins, isHardware ? 'hardware' : 'plate'));
      setFailures(BUILD_FAILURES, lines);
    };
    if (file === null || mf === null) {
      publish(NO_BUILDS, new Map(), []);
      return;
    }
    // A box's blocks and screw holes are fixed by its size and screw size, so a part's strip and holes are read the same at every stage.
    const partLinesOf = new Map(resolved.map((f) => [f.face, [
      ...f.failures, ...craftBlockStripLines(file, f.face, f.placed), ...craftScrewHoleLines(file, f.face, f.placed),
      ...craftCornerLines(file, f.face, f.panel.parts),
    ]]));
    const partLines = [...partLinesOf.values()].flat();
    if (loadFailure !== null) {
      publish(NO_BUILDS, new Map(), [{ message: loadFailure }, ...partLines]);
      return;
    }
    if (bytes === null) return;
    const builds = new Map<SmidBoxFace, FaceBuilt>();
    for (const { face, panel, placed } of resolved) {
      const kept = cache.current.get(face);
      const withBlocks = carriesBlocks(file, face, isHardware);
      builds.set(face, kept !== undefined && kept.key === faceKeyOf(file, face, panel, placed, withBlocks, insertBoreToleranceMm)
        ? kept
        : buildFace({ mf, craft: file, face, panel, placed, socketBytes: bytes, withBlocks, insertBoreToleranceMm }));
    }
    // A panel a part line names is named by that line: the tripwire's line for it drops, the one for a panel no check names stays.
    const buildLines = [...builds].flatMap(([face, b]) => (partLinesOf.get(face)?.some((l) => l.partId !== undefined) ? [] : b.lines));
    const joined = joinPieces(mf, file, craftCornerJoinsOf(file), builds, joinCache.current);
    publish(builds, joined.pieces, [...buildLines, ...joined.lines, ...partLines]);
  }, [mf, file, resolved, bytes, loadFailure, isHardware, insertBoreToleranceMm]);

  useEffect(() => () => {
    useCraftStore.getState().setBuiltFaces(null);
    useCraftStore.getState().setFailures(BUILD_FAILURES, []);
  }, []);

  return useMemo(
    () => resolved.map(({ face, placed }) => ({ face, placed, geometry: faceBuilds.get(face)?.build?.geometry ?? null })),
    [resolved, faceBuilds],
  );
}
