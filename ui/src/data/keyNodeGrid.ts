/**
 * A key node's matrix position, the one place its absence reads. A node built from a board file always carries `col`
 * and `row` (the load validation refuses a switch without them); a node the tray generator makes (a thumb tray key)
 * has no matrix position, and reads as column 0, row 0.
 */

export function keyNodeCol(node: { col?: number }): number {
  return node.col === undefined ? 0 : node.col;
}

export function keyNodeRow(node: { row?: number }): number {
  return node.row === undefined ? 0 : node.row;
}
