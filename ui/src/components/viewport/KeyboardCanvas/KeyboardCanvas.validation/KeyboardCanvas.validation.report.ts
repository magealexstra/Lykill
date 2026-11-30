/**
 * KeyboardCanvas.validation.report -- the bar's report with the finished case's failures listed in it: each kind's
 * recommendation and fix, and `withCaseFailures`, which turns the failures into the report's lines and counts.
 *
 * The public API is re-exported from `index.ts`.
 */

import { isCautionKind, type CaseCollisionType, type CaseFailure, type ClearanceValidationReport, type KeycapCollisionResult, type LineFix } from '../../validation/types';

/** What to do about each case kind. */
const CASE_RECOMMENDATIONS: Record<CaseCollisionType, string> = {
  cap_against_case: 'Lower the key, or give the case room for the cap at full press.',
  key_past_lean: 'If the case builds sound it exports as it is. If it fails, lower the tent or the tilt, or turn the key back toward the desk\'s up.',
  broken_solid: 'The case is not a sound solid: change the shape or the smoothing and let it rebuild.',
  thin_wall: 'Thicken the wall, or move the keys apart.',
  baseplate_fit: 'The baseplate does not fit the case: move the screws, or change the baseplate setting.',
  walls_issue: 'The walls were built with a defect; it does not stop an export.',
  plate_degraded: 'The case is built, but not as asked: the line names the setting. It does not stop an export.',
  walls_failed: 'This half\'s case is not built: move the key or part named above.',
  build_failed: 'This half\'s case is not built: move the key or part named above.',
  component_withheld: 'It is left out of the case and nothing can be exported until it builds: change what it is built from.',
  pcb_unread: 'The board\'s PCB file could not be read, so nothing of this half can be exported. Reload; if the line stays, the PCB file is missing or damaged.',
  part_unmounted: 'Move the part to a wall until it is mounted: its face set into the wall, or at least two of its pads reaching it. Or give it a mount.',
  part_misfit: 'The part is mounted but does not fit where it stands: move it so its opening faces a wall and its top is under the plate. It does not stop an export.',
  part_proud: 'The wall is too low to hold the part at its height, so it stands proud of the wall. The wall grows only where the part\'s keep-out reaches the keys above it: extend the box\'s inboard end on the Part Fit card, or move the part under a key. It does not stop an export.',
  faceplate_misfit: 'The part is built into the plate where it stands, though its keep-out box does not fit there: move it (its gizmo), or shrink its box (Part Fit). It does not stop an export.',
  parts_same_face: 'Mount the MCU to the underside of the PCB, or take the encoder off this half.',
  link_not_needed: 'Remove the jack in the part picker, or accept this line to keep it. It does not stop an export.',
  cap_unknown_profile: 'Give the key a keycap profile from the part picker\'s cap style; until then it is drawn without a cap.',
  socket_unknown: 'Pick a socket from the part picker, or measure the socket\'s band into its folder (npm run sockets:measure -- --bands).',
  encoder_no_part: 'Give the key its rotary part; until then it is drawn as a switch.',
  assignment_gap: 'Finish the assignment with the Homing button (the Edit menu): the pointer home key, and the primary thumb key for the thumb. The Hand Pose does not place the hand until then.',
  assignment_derived: 'Set it with the Homing button (the Edit menu); until then the pose derives it as the line says. It does not stop an export.',
  key_no_group: 'Put the key in a column, a thumb row or Neither with the Homing button (the Edit menu); until then it stands where the flat layout puts it. It does not stop an export.',
  model_unloaded: 'Put the GLB its path names in the part\'s folder, or correct the path. It does not stop an export.',
  thumb_cluster_refused: 'The board is drawn with its own thumb cluster: pick a cluster this board and mode take, or Board\'s own. It does not stop an export.',
  act_refused: 'Nothing was moved: switch the act to Solo, or change the selection.',
  screw_blocked: 'Slide the screw along its wall until its boss is clear (the screw holes toggle on the Plate or Base tab), or move the key from under it.',
  foot_blocked: 'Move the placed bumpon or the mount leg onto the baseplate and clear of the other bumpons and the holes (click it in the viewport, on the Base tab), or narrow the legs on the Desk Interaction card.',
  hole_uncut: 'Move the hole\'s dot onto its surface (click it in the viewport) so the hole goes through the plate, the wall or the base, or remove the hole from the Edit menu.',
  part_failed: 'The part stays where it was put: move it clear of what the line names, or correct what the line names about it.',
  save_refused: 'Nothing was written: correct what the line names and save again. It does not stop an export.',
  save_warned: 'The file was written as it stands: finish the assignment with the Homing button (the Edit menu) and save again. It does not stop an export.',
  keymap_refused: 'Nothing was written to the keymap: correct what the line names and assign again. It does not stop an export.',
  weight_pocket_omitted: 'Raise the rest at the end the line names, or turn the weight bars off; the rest is built without a bar there. It does not stop an export.',
  wrist_rest_building: 'The rest is being built again from what changed; an export made now is written without it. It does not stop an export.',
  tenting_wedge_building: 'The wedge is being built again from what changed; an export made now is written without it. It does not stop an export.',
  faceplate_unfinished: 'Nothing was written for this half\'s faceplate test fit: correct what the line names and print the faceplate again. It does not stop an export.',
  assign_ask: 'Nothing is changed until you answer: Go ahead makes the act, Cancel leaves the board as it is. It does not stop an export.',
  assign_refused: 'The act that was refused wrote nothing: correct what the line names and make the act again. It does not stop an export.',
  assign_moved: 'The act was made and the keys stand where it left them: undo takes the act back with its moves. It does not stop an export.',
  move_unheld: 'The board is built at this height all the same: set the move inside its slider\'s range. It does not stop an export.',
};

/** What fixes each case kind, where its fix is a button: a half whose case is not built (a withheld part, failed walls,
 * a failed stage) is taken back with the last step; a PCB file that could not be read is no step's doing, so it has
 * none. A line's own fix (`CaseFailure.fix`) comes before its kind's: the engine's load, a withheld line, has none. */
const CASE_FIXES: Partial<Record<CaseCollisionType, LineFix>> = {
  component_withheld: { kind: 'undo' },
  walls_failed: { kind: 'undo' },
  build_failed: { kind: 'undo' },
  pcb_unread: { kind: 'none' },
};

/** The report with each half's finished-case failures listed as collisions of their own kinds:
 * blocking ones (red) counted in `totalErrors` and their keys in `collidingKeyIds`, cautions (aurora, `isCautionKind`) in
 * `totalDeficits` and `deficitKeyIds` (red wins on a key both reach). A failure naming no key is a line only. A withheld part
 * (`component_withheld`), walls and any other stage that failed to build (`walls_failed`, `build_failed`) and a PCB file
 * that could not be read (`pcb_unread`) are red lines, counted. */
export function withCaseFailures(report: ClearanceValidationReport, left: CaseFailure[], right: CaseFailure[]): ClearanceValidationReport {
  const sided = [
    ...left.map((failure) => ({ failure, side: 'left' as const })),
    ...right.map((failure) => ({ failure, side: 'right' as const })),
  ];
  if (sided.length === 0) return report;
  // A half's part that failed to build while a key the user added stands short of a
  // neighbour is a NAMED failure: the line says which key to move and by how much, and that key is lit.
  for (const entry of sided) {
    if (entry.failure.kind !== 'component_withheld' && entry.failure.kind !== 'walls_failed' && entry.failure.kind !== 'build_failed' && entry.failure.kind !== 'broken_solid') continue;
    const added = report.collisions.filter((c) => c.side === entry.side && c.addedKeyId !== undefined);
    if (added.length === 0) continue;
    // The neighbour is named by its id, with its label beside it, and carried with the added key: the line links and
    // lights both.
    const neighbourOf = (c: KeycapCollisionResult): { id: string; label: string } => (c.addedKeyId === c.keyIdA ? { id: c.keyIdB, label: c.labelB } : { id: c.keyIdA, label: c.labelA });
    const moves = added.map((c) => {
      const near = neighbourOf(c);
      return `${c.addedKeyId} ${(c.addedKeyMoveMm ?? 0).toFixed(2)} mm away from ${near.id} ('${near.label}')`;
    });
    entry.failure = {
      ...entry.failure,
      message: `${entry.failure.message}. An added key stands too close to its neighbour: move ${moves.join('; ')}`,
      keyIds: [...new Set([...entry.failure.keyIds, ...added.flatMap((c) => [c.addedKeyId as string, neighbourOf(c).id])])],
    };
  }
  const collidingKeyIds = new Set(report.collidingKeyIds);
  const deficitKeyIds = new Set(report.deficitKeyIds);
  const listed: KeycapCollisionResult[] = sided.map(({ failure, side }) => {
    const caution = isCautionKind(failure.kind);
    for (const keyId of failure.keyIds) {
      if (!caution) { collidingKeyIds.add(keyId); deficitKeyIds.delete(keyId); }
      else if (!collidingKeyIds.has(keyId)) deficitKeyIds.add(keyId);
    }
    const first = failure.keyIds[0] ?? '';
    const depth = failure.depthMm ?? 0;
    return {
      keyIdA: first, keyIdB: first, labelA: failure.keyIds.join(', ') || 'case', labelB: first, side,
      clearanceMm: -depth, penetrationDepthMm: depth, clearanceDeficitMm: 0,
      collisionType: failure.kind,
      bodyNames: failure.keyIds,
      partId: failure.partId,
      ...(failure.holeId ? { holeId: failure.holeId } : {}),
      message: failure.message,
      recommendation: failure.recommendation ?? CASE_RECOMMENDATIONS[failure.kind],
      fix: failure.fix ?? CASE_FIXES[failure.kind],
      ...(failure.figure ? { figure: failure.figure } : {}),
    };
  });
  const cautions = listed.filter((c) => isCautionKind(c.collisionType)).length;
  const reds = listed.length - cautions;
  const totalErrors = report.totalErrors + reds;
  const totalDeficits = report.totalDeficits + cautions;
  return {
    ...report,
    isValid: false,
    hasCollisions: report.hasCollisions || reds > 0,
    totalErrors,
    totalDeficits,
    collisions: [...listed, ...report.collisions],
    collidingKeyIds,
    deficitKeyIds,
    summary: `${totalErrors} collision(s) and ${totalDeficits} caution(s), ${listed.length} of them in a half's finished case.`,
  };
}
