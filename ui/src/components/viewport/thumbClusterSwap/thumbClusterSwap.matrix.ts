/**
 * The matrix of a thumb cluster swap: REUSE, THEN EXTEND. The swapped-in keys, in their T
 * order, take the replaced thumb keys' matrix positions in the replaced keys' T order; a larger cluster's
 * extra keys take the next free positions; a smaller cluster leaves the unused positions empty.
 *
 * "Next free": the body's matrix is the box of the positions its switches use. The search reads the replaced
 * thumbs' rows first (lowest first), then the body's other rows (lowest first), each column from 0 up, and takes
 * the first position no switch of the body holds. With the box full, the matrix grows by one column at a time
 * on the replaced thumbs' last row (the body's last row when there were none).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export interface MatrixPosition {
  col: number;
  row: number;
}

const keyOf = (p: MatrixPosition): string => `${p.row}:${p.col}`;

/**
 * A matrix position per incoming key, in order. `replaced` are the replaced thumb keys' positions in their T
 * order; `occupied` every position the body's remaining switches hold (the replaced keys left out).
 */
export function assignSwapMatrixPositions(
  incomingCount: number,
  replaced: readonly MatrixPosition[],
  occupied: readonly MatrixPosition[],
): MatrixPosition[] {
  const taken = new Set(occupied.map(keyOf));
  const out: MatrixPosition[] = [];
  for (let i = 0; i < Math.min(incomingCount, replaced.length); i++) {
    out.push(replaced[i]);
    taken.add(keyOf(replaced[i]));
  }
  const all = [...occupied, ...replaced];
  const maxCol = all.length > 0 ? Math.max(...all.map((p) => p.col)) : -1;
  const maxRow = all.length > 0 ? Math.max(...all.map((p) => p.row)) : 0;
  const thumbRows = [...new Set(replaced.map((p) => p.row))].sort((a, b) => a - b);
  const otherRows = [...new Set(all.map((p) => p.row))].filter((r) => !thumbRows.includes(r)).sort((a, b) => a - b);
  const searchRows = [...thumbRows, ...otherRows];
  const growRow = thumbRows.length > 0 ? thumbRows[thumbRows.length - 1] : maxRow;
  let growCol = maxCol + 1;

  const nextFree = (): MatrixPosition => {
    for (const row of searchRows) {
      for (let col = 0; col <= maxCol; col++) {
        if (!taken.has(keyOf({ col, row }))) return { col, row };
      }
    }
    while (taken.has(keyOf({ col: growCol, row: growRow }))) growCol++;
    return { col: growCol, row: growRow };
  };

  while (out.length < incomingCount) {
    const p = nextFree();
    out.push(p);
    taken.add(keyOf(p));
  }
  return out;
}
