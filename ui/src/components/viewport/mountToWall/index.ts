/**
 * mountToWall/ -- A PART MOUNTED ON A WALL (the MCU, the TRRS, the hub: `data/wallPartKinds.ts`), or set in the faceplate: placed on its seat,
 * standing in its sleeve, the wall's own skin round its opening (`mountToWall.sleeve.ts`), held by its arms built live
 * with the sleeve, and its body set into its wall once, at export. The live rule (`mountToWall.rule.ts`, one rule both engines call on the bare walls, for a half's
 * list of parts, reading only), the band and its check (`mountToWall.band.ts`), the sleeve, the setting in
 * (`mountToWall.setIn.ts`: the arms of `mountToWall.arms.ts` and the fill of `mountToWall.fill.ts`, the bodies),
 * the export's adjust
 * (`mountToWall.export.ts`), the seat and its pose (`mountToWall.seat.ts`), the seat relative to its wall
 * (`mountToWall.wallSeat/`), the seam the keys' controls move a part through (`mountToWall.move.ts`), the seat Auto
 * Attach finds on the nearest wall (`mountToWall.attach.ts`), the mount's
 * file read (`mountToWall.asset.ts`), the rays of `mountToWall.rays.ts`, THE SNAP that holds a part square to its wall
 * at its face's distance and seats it on the walls (`mountToWall.snap/`), the box every part carries, its keep-out and
 * its room (`mountToWall.box.ts`), an instance's own numbers (`mountToWall.fit.ts`), the app's hooks and the publish
 * (`mountToWall.hook.ts`), the seats as the stores hold them (`mountToWall.standing.ts`), a PCB board's PCB parts at
 * their seats (`mountToWall.pcbSeat.ts`) and its cuts over its parts (`mountToWall.pcbCut.ts`, with the cutter of
 * `mountToWall.cutter.ts`), a PCB board's encoder records as
 * socket-only key nodes (`mountToWall.encoder.ts`), a part set in the faceplate as a socket of the plate
 * (`mountToWall.faceplate.ts`), the half's anchor every part's place is read from (`mountToWall.anchor.ts`), and the
 * data (`mountToWall.types.ts`).
 *
 * This index carries what the viewport and the studio's edit panels take: the seat helpers, the hooks, the standing
 * seats and the encoder hooks. The stores, the engines' side builders, the sculpted worker and the export
 * import the `mountToWall.*` files they need directly.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export { mountFileInSeated, partModelInMount, partModelDrawnInMount } from './mountToWall.seat';
export {
  partMountsKey, publishPartMounts, useFaceplateParts, usePartMountInputs, usePartSeatPose, useSeatEngine, drawnPartPose,
} from './mountToWall.hook';
export { currentPartSeat, partSeatOffFile } from './mountToWall.standing';
export { encoderSocketSeatMm, keyDatumZ, usePcbEncoderPoses } from './mountToWall.encoder';
