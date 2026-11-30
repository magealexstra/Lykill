/**
 * KeyNode switch-shape extras: `unitHeight`, `kind`, the key's own part and socket, its keycap profile and its
 * pin side.
 *
 * Family-prefixed sidecar for `keyboardTypes.ts` -- module augmentation rather than the `extends`-based
 * composition `keyboardTypes.rowColumnGap.ts` uses for `KeyboardState`,
 * because `KeyNode` is a plain object type built directly (`KeyboardCanvas.keyNodes.ts`,
 * `fingerColumnKinematics`), not a store state assembled via interface composition. Declaration merging adds
 * the fields to the same `KeyNode` interface without touching its home file; `tsconfig.json`'s
 * `"include": ["src"]` means `tsc` sees this file (and applies the merge) whether or not anything imports it.
 *
 * - `unitHeight`: key height in units, mirroring `unitWidth`: the key's cap size (`keyCapUnitsOf`, the key's own pick
 *   else the file's `LykillSwitch.unitHeight`). A dactyl-manuform upper thumb key is 1.0 wide, 1.5 tall:
 *   `keyModels.switchAndKeycap.tsx` picks the keycap GLB's aspect from `max(unitWidth, unitHeight)` and turns
 *   the cap 90 degrees when height is the elongated dimension.
 * - `kind`: `"encoder"` for an intake-declared encoder position (`LykillSwitch.kind`): no finger identity,
 *   and a key naming no part holds the EC11.
 * - `part` / `socket`: the part the key holds and the socket it sits in (`LykillSwitch.part` / `socket`, or the
 *   key's own choice in the app, `KeyOverride.part`). `resolveKeyPart` (`keyModels.keyPart.ts`) reads them: absent,
 *   the board-wide switch and socket.
 *
 * - `keycapProfile`: the cap the key wears (`LykillSwitch.keycapProfile`, or the key's own choice in the app,
 *   `KeyOverride.profile`). `resolveKeyPart` reads it: absent, the board's profile on the board's own standard.
 *
 * - `pinsLed`: the side the switch's footprint drills its pin holes on (`LykillSwitch.pinsLed`). Only a PCB
 *   board's switches carry it; the viewport reads it when the PCB is rendered (`resolveEffectiveLedOrientation`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import './keyboardTypes';
import type { KeycapProfile } from './keyboardTypes.catalogEnums';
import type { LedSide } from './keyboardTypes.catalogEnums';
import type { LykillKeyPart, LykillKeySocket } from './lykillBoard.keyPart';

declare module './keyboardTypes' {
  interface KeyNode {
    unitHeight: number;
    kind?: 'encoder';
    part?: LykillKeyPart;
    socket?: LykillKeySocket;
    pinsLed?: LedSide;
    keycapProfile?: KeycapProfile;
  }
}
