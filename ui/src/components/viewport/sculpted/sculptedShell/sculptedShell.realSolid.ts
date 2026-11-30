/**
 * sculptedShell.realSolid.ts -- the real solid of a sculpted half (`SculptedCoarseShell.real`): the case as one solid,
 * the one that is exported, in the build's order (`realSolidOf`): the sleeved walls with the parts'
 * arms in, as the parts stage built them; the ridge's reliefs cut; the bosses unioned on, once; every loop an arm
 * closes with a boss and the wall filled; the insert holes drilled through all of it; for the slab, every socket's placeholder
 * subtracted (`subtractSocketPlaceholders`); and for the case that prints, each part's body unioned into its sleeve
 * (`printed`). Each join is made when first asked for, by the export (`sculptedShell.exportSolid.ts`) and by the
 * headless plate check, and kept: a second ask costs nothing. No part's body is in `solid` or `holed`: the part node
 * draws it on the screen.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { ManifoldToplevel } from 'manifold-3d';
import { arraysOfSolid, solidFromArrays } from '../../manifold';
import type { ShellMeshArrays } from './sculptedShell.geometry';
import { bossSolidsOf, type SculptedMountingResult } from './sculptedShell.mounting';
import { posedPartBodies, setInSummary, withPartBodies, type SetInPart, type WallArms } from '../../mountToWall/mountToWall.setIn';
import type { SocketCriticalPoints3D } from '../../shell/socketSolid';
import type { SocketPlaceholderBoard } from '../sculptedPlate/sculptedPlate.band';
import type { Manifold } from 'manifold-3d';
import { fillArmLoops } from '../../mountToWall/mountToWall.fill';
import { boreSolid, drillWallBosses } from '../sculptedWalls';
import { subtractSocketPlaceholders } from './sculptedShell.composite';
import { mirrorMeshX } from './sculptedShell.mirror';

/** `make` run on the first call, its value handed back on every call after. A `make` that throws is run again on the
 * next call. */
function once<T>(make: () => T): () => T {
  let made: { value: T } | null = null;
  return () => (made ??= { value: make() }).value;
}

/**
 * The real solid of one build's walls and mounting, in the build frame, nothing of it made here. `walls` is the walls'
 * shell with the parts' sleeves and arms in (`arms`, as data; `bare`, the same shell without the arms). When first
 * asked for, in THE BUILD'S ORDER (THE FUSE, `sculptedWalls.bosses.ts`): the bosses of `mounting` unioned on the armed
 * walls and the bare, once (`bossSolidsOf`);
 * every loop an arm closes with a boss and the wall filled (`fillArmLoops`, read against the bare shell with the
 * bosses); then the insert holes drilled through all of it (`drillWallBosses`): an arm a boss stands in is one solid
 * with it, its hole through both. No body: the body of each of `parts` joins in `printed`, the node draws it on
 * the screen. The sockets and the board are the plate's, which made the walls.
 */
export function realSolidOf(input: {
  mf: ManifoldToplevel;
  walls: ShellMeshArrays;
  bare: ShellMeshArrays;
  arms: WallArms | null;
  mounting: SculptedMountingResult | null;
  parts: readonly SetInPart[];
  mirrored: boolean;
  sockets: SocketCriticalPoints3D[];
  board: SocketPlaceholderBoard;
  /** The solids the stages before this cut from the walls (the holes', the sleeves'), the build frame. */
  cuts: readonly ShellMeshArrays[];
}): SculptedRealSolid {
  const { mf, walls, mounting, parts, sockets, board } = input;
  const arms = input.arms?.blocks.length ? input.arms : null;
  const log: string[] = [];
  let genusAdded = 0;
  const solid = once(() => {
    if (!mounting && parts.length === 0) return walls;
    const t0 = performance.now();
    const handles: Array<Manifold | null> = [];
    const keep = (m: Manifold): Manifold => { handles.push(m); return m; };
    const solidOf = (mesh: ShellMeshArrays): Manifold => keep(solidFromArrays(mf, mesh));
    try {
      const plan = mounting && mounting.bosses.bosses.length ? mounting.bosses : null;
      // The armed walls, and the same walls without the arms, which the fill and the genus read; each boss is unioned
      // once on each.
      const shell = solidOf(walls);
      const bareShell = arms ? solidOf(input.bare) : shell;
      const bosses = mounting && plan ? keep(bossSolidsOf(mf, mounting)) : null;
      const bare = bosses ? keep(mf.Manifold.union(bareShell, bosses)) : bareShell;
      const withBosses = arms ? (bosses ? keep(mf.Manifold.union(shell, bosses)) : shell) : bare;
      const fill = arms?.sets.length ? fillArmLoops(mf, withBosses, bare, arms.sets) : null;
      if (fill?.fill) keep(fill.fill);
      log.push(...(fill?.log ?? []));
      const filled = fill?.solid ? keep(fill.solid) : withBosses;
      // The holes, through the arms the bosses stand in.
      const whole = plan ? keep(drillWallBosses(mf, filled, plan)) : filled;
      if (mounting) log.push(`bosses fused: ${mounting.bosses.bosses.length} on the walls${arms ? ' and the arms' : ''}, their holes drilled; ${(performance.now() - t0).toFixed(1)} ms`);
      if (parts.length) {
        const meets = armsMeetingBosses(mf, arms, mounting);
        log.push(setInSummary(parts, arms?.blocks.length ?? 0, false, bare, filled, performance.now() - t0, `; ${meets}`));
        genusAdded = filled.genus() - bare.genus();
      }
      return arraysOfSolid(whole);
    } finally {
      handles.forEach((m) => m?.delete());
    }
  });
  const holed = once(() => {
    const whole = solid();
    const t = performance.now();
    const mesh = subtractSocketPlaceholders(mf, whole, sockets, board);
    log.push(`holes: every socket's placeholder subtracted from the case, ${mesh.triVerts.length / 3} triangles; ${(performance.now() - t).toFixed(1)} ms`);
    return mesh;
  });
  const printed = once(() => {
    const slab = holed();
    const added = genusAdded;
    if (parts.length === 0) return { mesh: slab, genusAdded: added };
    const t = performance.now();
    const handles: Manifold[] = [];
    try {
      const base = solidFromArrays(mf, slab);
      handles.push(base);
      const bodied = withPartBodies(mf, base, parts, input.mirrored);
      handles.push(bodied);
      const out = arraysOfSolid(bodied);
      log.push(`bodies: ${parts.length} part${parts.length === 1 ? '' : 's'} unioned into their sleeves, genus +${bodied.genus() - base.genus()}; ${(performance.now() - t).toFixed(1)} ms`);
      return {
        mesh: out,
        genusAdded: added + bodied.genus() - base.genus(),
      };
    } finally {
      handles.forEach((m) => m.delete());
    }
  });
  // Every solid the case builder cut on purpose: the stages' (`input.cuts`) and each boss's insert hole.
  const cuts = once((): ShellMeshArrays[] => {
    const plan = mounting && mounting.bosses.bosses.length ? mounting.bosses : null;
    const bores = (plan?.bosses ?? []).map((b) => {
      const bore = boreSolid(mf, plan!.cavity, b.x, b.y, plan!.seatZ);
      try {
        return arraysOfSolid(bore);
      } finally {
        bore.delete();
      }
    });
    return [...input.cuts, ...bores, ...posedPartBodies(mf, parts, input.mirrored)];
  });
  return { solid, holed, printed, genusAdded: () => { solid(); return genusAdded; }, cuts, log };
}

/** Which arm blocks of `arms` a boss of `mounting` stands in, as one note for the set-in's line: each such arm and the
 * boss, one solid, and whether the boss's hole runs through the arm. */
function armsMeetingBosses(mf: ManifoldToplevel, arms: WallArms | null, mounting: SculptedMountingResult | null): string {
  const plan = mounting?.bosses;
  if (!plan || !arms || plan.bosses.length === 0) return 'no arm meets a boss';
  const meets: string[] = [];
  const handles: Manifold[] = [];
  try {
    const solids = mounting.bossMeshes.map((mesh) => { const m = new mf.Manifold(new mf.Mesh(mesh)); handles.push(m); return m; });
    const blocks = arms.blocks.map((b) => { const m = solidFromArrays(mf, b.mesh); handles.push(m); return m; });
    const names = arms.blocks.map((b) => b.name);
    blocks.forEach((block, i) => plan.bosses.forEach((b, k) => {
      const shared = mf.Manifold.intersection(block, solids[k]);
      handles.push(shared);
      if (shared.isEmpty()) return;
      const bore = boreSolid(mf, plan.cavity, b.x, b.y, plan.seatZ);
      const through = mf.Manifold.intersection(block, bore);
      handles.push(bore, through);
      meets.push(`${names[i]} and the boss at (${b.x.toFixed(2)}, ${b.y.toFixed(2)}) one solid, ${through.isEmpty() ? 'its hole clear of the arm' : 'its hole drilled through both'}`);
    }));
  } finally {
    handles.forEach((m) => m.delete());
  }
  return meets.length ? `arms meeting a boss: ${meets.join('; ')}` : 'no arm meets a boss';
}

/** `real`, a build frame's, in the right half's own frame: each mesh reflected in x when first asked for, and kept.
 * The joins and their log are `real`'s own. */
export function reflectedRealSolid(real: SculptedRealSolid): SculptedRealSolid {
  return {
    solid: once(() => mirrorMeshX(real.solid())),
    holed: once(() => mirrorMeshX(real.holed())),
    printed: once(() => { const p = real.printed(); return { mesh: mirrorMeshX(p.mesh), genusAdded: p.genusAdded }; }),
    genusAdded: real.genusAdded,
    cuts: once(() => real.cuts().map(mirrorMeshX)),
    log: real.log,
  };
}

/** The real solid of a build, in the half's own frame (see the header). Each function makes its mesh on the first
 * call and hands the same one back on every call after. */
export interface SculptedRealSolid {
  /** The case whole, its placeholders in: the plate alone, the walls' shell, or that shell with the parts' sleeves and
   * arms and the bosses fused on and bored, whichever the build stopped at (in the order of the header; no body, which
   * the node draws). It is what the thin-wall sampler reads of a slab (the plate check): a hole's wall stands a skin's
   * width off a socket side the webbing leaves open (a step), which the full case fills with the socket's band; this
   * reads the webbing alone. */
  solid(): ShellMeshArrays;
  /** `solid()` with every socket's placeholder subtracted: the slab, the webbing with a hole per socket, which the
   * socket bodies are united into. */
  holed(): ShellMeshArrays;
  /** The case that prints, short of the socket GLBs: `holed()` with each part's body posed at its sleeve's stop and
   * unioned in from its data, and the genus the arms, their fill and the bodies add to the slab's (`genusAdded` of
   * the arms alone with no part set in). The export unions the sockets into it. */
  printed(): { mesh: ShellMeshArrays; genusAdded: number };
  /** The genus the parts' arms and their fill add to the shell's with its bosses (`SculptedCoarseShell.expectedGenus`),
   * read off the join once `solid()` is made (it is made here when not yet): 0 with no part set in. */
  genusAdded(): number;
  /** Every solid the case builder cut on purpose, closed meshes in this solid's frame: each wall hole and the plate
   * holes, each part's opening and the keep-outs its sleeve is cut by, each boss's insert hole; and each set-in part's
   * posed body, whose own surfaces are the part file's, not the case's. What the thin-wall
   * check leaves the edges of alone (`checkThickness`, `options.cuts`); the sockets' placeholders are not among them
   * (their boxes are left alone whole). */
  cuts(): ShellMeshArrays[];
  /** One line per join made so far, with its time: the arms built, the bosses fused, the placeholders subtracted. */
  log: string[];
}

/** The real solid of a shell the screen kept a part of by what it reads: there is none, and asking says so. */
export function noRealSolid(): SculptedRealSolid {
  const refuse = (): never => {
    throw new Error('sculpted shell: the real solid was asked of a shell with a part kept within the screen\'s tolerance; build it without `screen`');
  };
  return { solid: refuse, holed: refuse, printed: refuse, genusAdded: refuse, cuts: refuse, log: [] };
}
