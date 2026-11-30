/**
 * The Assign panel's column line: the keys that stand in one line with a clicked key, which a click with a finger
 * column armed puts in the column together.
 *
 * The line is walked from the clicked key, up and down, a key at a time. Each step is read in the frame of the key
 * it leaves (its turn and its two tilts taken out, a key spun by 90 or 180 read as its column reads it: `ownAxes`), so
 * a splayed column, a dished one and one with a turned key are all a straight line:
 * the next key is the one nearest along that key's own up or down, no more than `LINE_OFFSET_MM` to its side and
 * one key step away (`LINE_STEP_MM`, wide enough for a Choc column's 17 mm and a dished MX column's 21). A column
 * keeps one step, so a thumb key that happens to sit in line under a column, a different step away, ends the line.
 * An encoder key is never walked onto and never found as a column's key; a click on the encoder itself starts a line of its own.
 *
 * `columnLinesBeside` finds the rest of the matrix from the pointer's column: once the pointer's is known, every
 * other column is named by its count out from it.
 *
 * Pure. Strictly zero emojis. 100% strict TypeScript.
 */

import type { LykillSwitch } from '@/types/lykillBoard';

/** A key of the line sits no further than this to the side of the key before it. */
const LINE_OFFSET_MM = 2.5;
/** The distance from a key of the line to the next. */
const LINE_STEP_MM: readonly [number, number] = [15, 23];
/** A column keeps one step: every step of a line agrees with its first within this. A thumb key under a column sits a different step away. */
const LINE_STEP_SPREAD_MM = 1.5;

const RAD = Math.PI / 180;

type Vec3 = readonly [number, number, number];

const neg = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];

/**
 * The key's right and up as its column reads them, in the board's frame: the first two columns of
 * `Rz(rotationDeg) Ry(tiltYDeg) Rx(tiltXDeg)`, turned back about the key's own normal by the whole quarter turns of its
 * rotation. A key spun by 90 or 180 still presents square faces to its column, so it continues the line as a key at 0
 * does.
 */
function ownAxes(sw: LykillSwitch): { right: Vec3; up: Vec3 } {
  const a = (sw.tiltXDeg ?? 0) * RAD;
  const b = (sw.tiltYDeg ?? 0) * RAD;
  const c = sw.rotationDeg * RAD;
  const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
  const right: Vec3 = [cc * cb, sc * cb, -sb];
  const up: Vec3 = [cc * sb * sa - sc * ca, sc * sb * sa + cc * ca, cb * sa];
  const quarters = ((Math.round(sw.rotationDeg / 90) % 4) + 4) % 4;
  if (quarters === 1) return { right: neg(up), up: right };
  if (quarters === 2) return { right: neg(right), up: neg(up) };
  if (quarters === 3) return { right: up, up: neg(right) };
  return { right, up };
}

const dot = (u: Vec3, v: Vec3): number => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];

/** The next key of the line from `from`, toward its own up (`direction` 1) or down (-1); undefined at the line's end. */
function nextOfLine(
  from: LykillSwitch, direction: 1 | -1, others: readonly LykillSwitch[], taken: ReadonlySet<string>, lineStep: number | undefined,
): { key: LykillSwitch; step: number } | undefined {
  const { right, up } = ownAxes(from);
  let best: LykillSwitch | undefined;
  let bestStep = Infinity;
  for (const sw of others) {
    if (taken.has(sw.id)) continue;
    const to: Vec3 = [sw.x - from.x, sw.y - from.y, sw.z - from.z];
    const step = Math.hypot(to[0], to[1], to[2]);
    if (step < LINE_STEP_MM[0] || step > LINE_STEP_MM[1]) continue;
    if (lineStep !== undefined && Math.abs(step - lineStep) > LINE_STEP_SPREAD_MM) continue;
    if (Math.abs(dot(to, right)) > LINE_OFFSET_MM || dot(to, up) * direction <= 0) continue;
    if (step < bestStep) {
      best = sw;
      bestStep = step;
    }
  }
  return best ? { key: best, step: bestStep } : undefined;
}

/**
 * The line of keys `keyId` stands in, on its own body, from the top down, `keyId` among them. A key `open` refuses
 * is not walked onto and ends the line there.
 */
export function columnLineOf(
  keyId: string, switchById: ReadonlyMap<string, LykillSwitch>, open: (id: string) => boolean,
): string[] {
  const start = switchById.get(keyId);
  if (!start) return [keyId];
  const others = [...switchById.values()].filter((sw) => sw.side === start.side && sw.id !== keyId && sw.kind !== 'encoder' && open(sw.id));
  const taken = new Set<string>([keyId]);
  // The line's own step, set by the first step taken and kept by every one after it, in both directions.
  let lineStep: number | undefined;
  const walk = (direction: 1 | -1): string[] => {
    const found: string[] = [];
    let at = start;
    for (;;) {
      const next = nextOfLine(at, direction, others, taken, lineStep);
      if (!next) return found;
      lineStep ??= next.step;
      taken.add(next.key.id);
      found.push(next.key.id);
      at = next.key;
    }
  };
  const above = walk(1);
  const below = walk(-1);
  return [...above.reverse(), keyId, ...below];
}

/** A column beside the pointer's reaches into the pointer column's own span along it by this much, or it is no column of the matrix. */
const BESIDE_REACH_MM = 10;
/** A column of the matrix holds at least this many keys. */
const BESIDE_KEYS_MIN = 2;

/**
 * The other columns of the matrix, found from the pointer's: every line of two or more keys `open` allows, on the
 * pointer column's body, that stands beside it (a line wholly above or below the pointer column's span is a thumb
 * row or a stray key, not a column). `inner` are the lines on the thumb's side of the pointer column, nearest
 * first; `outer` the lines on the other side, nearest first. The thumb's side of a left hand is the board's +x.
 */
export function columnLinesBeside(
  pointerLine: readonly string[], hand: 'left' | 'right', switchById: ReadonlyMap<string, LykillSwitch>,
  open: (id: string) => boolean,
): { inner: string[][]; outer: string[][] } {
  const pointer = pointerLine.flatMap((id) => switchById.get(id) ?? []);
  if (pointer.length === 0) return { inner: [], outer: [] };
  const origin = pointer[0];
  const { up } = ownAxes(origin);
  const along = (sw: LykillSwitch): number => dot([sw.x - origin.x, sw.y - origin.y, sw.z - origin.z], up);
  const span = pointer.map(along);
  const [low, high] = [Math.min(...span) - BESIDE_REACH_MM, Math.max(...span) + BESIDE_REACH_MM];
  const meanX = (line: readonly LykillSwitch[]): number => line.reduce((sum, sw) => sum + sw.x, 0) / line.length;
  const pointerX = meanX(pointer);

  const placed = new Set<string>(pointerLine);
  const lines: Array<{ keys: string[]; offset: number }> = [];
  const candidates = [...switchById.values()].filter((sw) => sw.side === origin.side && sw.kind !== 'encoder');
  for (const sw of candidates) {
    if (placed.has(sw.id) || !open(sw.id)) continue;
    const keys = columnLineOf(sw.id, switchById, (id) => open(id) && !placed.has(id));
    for (const id of keys) placed.add(id);
    const members = keys.flatMap((id) => switchById.get(id) ?? []);
    if (members.length < BESIDE_KEYS_MIN || !members.some((m) => along(m) >= low && along(m) <= high)) continue;
    lines.push({ keys, offset: meanX(members) - pointerX });
  }
  const toThumb = hand === 'left' ? 1 : -1;
  const nearestFirst = (a: { offset: number }, b: { offset: number }): number => Math.abs(a.offset) - Math.abs(b.offset);
  return {
    inner: lines.filter((l) => l.offset * toThumb > 0).sort(nearestFirst).map((l) => l.keys),
    outer: lines.filter((l) => l.offset * toThumb < 0).sort(nearestFirst).map((l) => l.keys),
  };
}

