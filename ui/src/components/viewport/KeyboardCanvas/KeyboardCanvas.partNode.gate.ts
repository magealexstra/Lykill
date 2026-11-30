/**
 * The part node's draw gate: which of a part's pieces are drawn, from the stage, the part's own HUD chip and the plate's
 * toggles. The Hardware layer (`showHardware`) is not an input: it hides the case's hardware (the bumpons and the
 * tripod boss, `HardwareMeshes`), never a part.
 *
 * A pure function of its inputs, so the node and its probe share the one rule.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export interface PartDrawInputs {
  /** The part is set in the faceplate (a socket of the plate): drawn at every stage. */
  inPlate: boolean;
  /** The build has reached the Hardware stage with the half's walls on screen (`useHardwareStageReached`). */
  atHardware: boolean;
  /** The part's own chip (`partLayerOf`, `partLayerShown`: Parts, HAT or SBC) is on. */
  chipShown: boolean;
  /** The part stands on its surface (a battery holder): its mount is its own body. */
  standing: boolean;
  /** The part is a hole the case cuts (a heat insert): no model, no mount. */
  bored: boolean;
  /** The HUD's Face (plate) toggle, and whether the full plate already holds the socket bodies. */
  showPlate: boolean;
  plateHoldsBodies: boolean;
  /** The HUD's Walls toggle (`showWalls`): a wall part's printed mount is the walls' socket and follows it. */
  showWalls: boolean;
}

export interface PartDraw {
  /** Anything of the node is drawn (its selection mark and the pieces below). */
  node: boolean;
  /** The printed mount, as the plate's socket. */
  mount: boolean;
  /** A standing part's mount, drawn as the part's body. */
  standingMount: boolean;
  /** The part's own model. */
  body: boolean;
  /** The mount's cap model. */
  cap: boolean;
}

/** What the node draws of a part: the node needs the Hardware stage unless the part is in the faceplate; the part's body,
 * a standing part's body and the cap follow the part's chip; the printed mount is the case's and follows the layer of the
 * case part it stands in, the plate for a faceplate part and the walls for a wall part, whatever the chips say. */
export function partDrawOf(i: PartDrawInputs): PartDraw {
  const node = i.inPlate || i.atHardware;
  return {
    node,
    mount: node && !i.standing && !i.bored && (i.inPlate ? i.showPlate && !i.plateHoldsBodies : i.showWalls),
    standingMount: node && i.standing && i.chipShown,
    body: node && !i.bored && i.chipShown,
    cap: node && !i.bored && i.chipShown,
  };
}
