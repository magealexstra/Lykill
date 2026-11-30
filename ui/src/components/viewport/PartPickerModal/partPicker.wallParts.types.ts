/**
 * partPicker.wallParts.types -- the wall part picker's shapes: a grid part and its id, and the placement toggles' view.
 * Types only, so the picker's grid and the add that writes its pick both read them without reading each other.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { BoardPartKind } from '@/data/wallPartKinds';
import type { PartBody, WallPartOption } from '@/data/wallParts';
import type { PeripheralCatalogEntry } from '@/data/peripheralCatalog';
import type { PartComponents, PartHalves, PartMount } from '@/types/keyboardTypes.partSeat';
import type { CornerPick } from './partPicker.corner';

/** A wall part's id in the picker: its kind and its registry value. */
export type WallPartPickId = `${BoardPartKind}:${string}`;

/** One wall part of the grid. */
export interface WallPickerPart {
  id: WallPartPickId;
  kind: BoardPartKind;
  option: WallPartOption;
  name: string;
  thumbPath: string;
  entry?: PeripheralCatalogEntry;
}

/** What the placement toggles show for the part of `kind`: the halves it goes to, the face of the PCB it mounts to,
 * which way its components point and the body it stands in. */
export interface PlacementView {
  halves: PartHalves;
  mount: PartMount;
  components: PartComponents;
  body: PartBody;
  /** A part with a second face, on a place with corners: the face selector's choice (`partPicker.corner.ts`). */
  corner?: CornerPick;
}
