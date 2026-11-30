/**
 * plateCheck.screws.ts -- `plate:check --walls --hardware --ergonomic --screws <n>`: the screws a welled half's rule
 * placed, as one compact table. `--screws` is the Attachment card's Fasteners (`fastenerMinCount`): the table names the
 * rule's own count, the count asked and every screw by its arc along the lip, its place, the gap to the next one and
 * why it stands there. The screws the count added (`asked-count`) are replayed on the rule's own set: each must be the
 * midpoint of the largest gap the screws before it left (a midpoint that falls in a taken span stands at the span's
 * end, and that end is what the next screw's gap is measured from).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { SculptedCoarseShell } from '@/components/viewport/sculpted/sculptedShell';

/** How far a screw may stand from the midpoint the rule gives it, mm: the labels print a tenth of a millimetre. */
const MIDPOINT_TOLERANCE_MM = 0.15;

/** The first and the last arc a boss's label names: the rule's place for it (`at arc <mm> mm`), and where it stands
 * once freed off a taken span (`placed <mm> mm along the wall at arc <mm>`), else the same. */
function arcsOf(label: string): { rule: number; stands: number } {
  const rule = Number(/at arc ([\d.]+) mm/.exec(label)?.[1] ?? Number.NaN);
  const placed = /placed [\d.]+ mm along the wall at arc ([\d.]+)/.exec(label)?.[1];
  return { rule, stands: placed === undefined ? rule : Number(placed) };
}

/** The table's lines, or one line saying no screws were built. */
export function screwTableLines(coarse: SculptedCoarseShell, asked: number): string[] {
  const plan = coarse.bosses;
  if (!plan) return ['screws: none built'];
  const perimeter = plan.screwCount.perimeterMm;
  const rows = plan.bosses
    .map((b) => ({ ...arcsOf(b.label), x: b.x, y: b.y, added: b.label.includes('asked-count'), reason: b.label.replace(/ at arc.*$/, '') }))
    .sort((a, b) => a.stands - b.stands);
  const gapAfter = (i: number): number => (rows[(i + 1) % rows.length].stands - rows[i].stands + perimeter) % perimeter || perimeter;
  const lines = [`screws: ${rows.length} placed, the rule's own ${plan.screwCount.ownCount}, asked ${asked}, lip ${perimeter.toFixed(1)} mm`];
  lines.push('   #   arc mm       x       y   gap mm  reason');
  rows.forEach((r, i) => {
    lines.push(`  ${String(i + 1).padStart(2)}  ${r.stands.toFixed(1).padStart(7)}  ${r.x.toFixed(1).padStart(6)}  ${r.y.toFixed(1).padStart(6)}  ${gapAfter(i).toFixed(1).padStart(6)}  ${r.reason}${r.added ? '  <- added' : ''}`);
  });
  // The added screws replayed on the rule's own set: each step's largest gap must hold one of them at its midpoint.
  const standing = rows.filter((r) => !r.added).map((r) => r.stands);
  const pending = rows.filter((r) => r.added);
  let ok = true;
  const misses: string[] = [];
  while (pending.length > 0) {
    const all = [...standing].sort((a, b) => a - b);
    let best = { gap: -1, mid: 0 };
    all.forEach((arc, i) => {
      const gap = (all[(i + 1) % all.length] - arc + perimeter) % perimeter || perimeter;
      if (gap > best.gap) best = { gap, mid: (arc + gap / 2) % perimeter };
    });
    const apart = (a: number, b: number): number => Math.min(Math.abs(a - b), perimeter - Math.abs(a - b));
    const at = pending.findIndex((r) => apart(r.rule, best.mid) <= MIDPOINT_TOLERANCE_MM);
    if (at < 0) { ok = false; misses.push(best.mid.toFixed(1)); break; }
    standing.push(pending[at].stands);
    pending.splice(at, 1);
  }
  const added = rows.filter((r) => r.added).length;
  lines.push(`screws: ${added} added, each at the midpoint of a largest gap: ${ok ? 'ok' : `FAIL (the next largest gap's midpoint is at arc ${misses.join(', ')})`}`);
  return lines;
}
