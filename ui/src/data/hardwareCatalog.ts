/**
 * Hardware Catalog.
 *
 * The one table of real, physical hardware dimensions both engines read: screws and their inserts
 * and heads, the mount leg's larger inserts, magnets and the magnet joint, bump-on feet and the tripod mount. The
 * socket-head sizes are sourced in `Reference/hardware/`.
 *
 * Every number here either cites a source or carries `confidence: 'estimated'`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type {
  InsertBoreTolerances,
  M3InsertLengthMm,
  MagnetHardwareSize,
  MagnetSeatTolerances,
  StandoffScrewSize,
} from '@/types/keyboardTypes.fastenerMode';
import type { MountInsertSize, MountLegInsert } from '@/types/keyboardTypes.feet';

export type { InsertBoreTolerances, MagnetSeatTolerances, StandoffScrewSize };

type HardwareConfidence = 'verified' | 'estimated';

/** One screw size's hardware; `S` the sizes of its table (the case screws', or the mount leg's larger inserts). */
export interface ScrewHardwareSpec<S extends MountInsertSize = StandoffScrewSize> {
  screwSize: S;
  /** Heat-set insert pilot hole diameter (mm). */
  pilotDiameter: number;
  /** Boss outer diameter (mm) = 2 x pilotDiameter (Meshra: boss diameter "ideally closer to twice
   *  the insert's outer diameter" -- satisfies the >=1.6mm-plastic-around-the-hole floor at every
   *  size). */
  bossOuterDiameter: number;
  /** Insert pocket depth (mm), heat-set only. */
  pilotDepth: number;
  /** Melt-displacement overflow well beneath the insert (mm), heat-set only. */
  meltReservoirDepth: number;
  /** Clearance hole diameter through the PCB itself, for PCB-to-plate column fasteners (mm). */
  pcbClearanceDiameter: number;
  /** Clearance hole diameter through the faceplate/baseplate panel for the screw shaft (mm). */
  plateDiameter: number;
  /** Visible countersunk head-recess diameter (mm) -- the feature actually visible on a panel
   *  surface, not the pilot bore (buried inside the boss) or the boss's own outer edge. */
  countersunkDiameter: number;
  /** Countersink bevel depth (mm). */
  countersinkDepth: number;
  /** Socket-head cap screw head diameter, `dk max` (mm): ISO 4762 / DIN 912; M1.4, outside ISO 4762,
   *  is a vendor's DIN 912 figure (`Reference/hardware/iso4762-socket-head-cap-screws.md`). */
  socketHeadDiameterMm: number;
  /** Socket-head cap screw head height, `k max` (mm), from the same source. */
  socketHeadHeightMm: number;
  /** Minimum distance (mm) from the exterior wall/faceplate surface to the countersunk rim's
   *  outer edge -- scales up with hardware size (bigger head needs more surrounding material,
   *  both structurally and visually), measured from the visible countersink rim, not the boss. */
  exteriorClearanceMm: number;
  confidence: HardwareConfidence;
}

export const SCREW_HARDWARE_SPECS: Record<StandoffScrewSize, ScrewHardwareSpec> = {
  'M1.4': {
    screwSize: 'M1.4',
    pilotDiameter: 2.25,
    bossOuterDiameter: 4.5,
    pilotDepth: 3.0,
    meltReservoirDepth: 0.6,
    pcbClearanceDiameter: 1.6,
    plateDiameter: 1.8,
    countersunkDiameter: 3.1,
    countersinkDepth: 0.7,
    socketHeadDiameterMm: 2.6,
    socketHeadHeightMm: 1.4,
    exteriorClearanceMm: 2.0,
    confidence: 'estimated',
  },
  'M1.6': {
    screwSize: 'M1.6',
    pilotDiameter: 2.4,
    bossOuterDiameter: 4.8,
    pilotDepth: 3.5,
    meltReservoirDepth: 0.7,
    pcbClearanceDiameter: 1.8,
    plateDiameter: 2.0,
    countersunkDiameter: 3.5,
    countersinkDepth: 0.8,
    socketHeadDiameterMm: 3.0,
    socketHeadHeightMm: 1.6,
    exteriorClearanceMm: 2.2,
    confidence: 'estimated',
  },
  M2: {
    screwSize: 'M2',
    pilotDiameter: 3.2,
    bossOuterDiameter: 6.4,
    // The project's insert: 3 mm long, over a 1 mm expansion chamber.
    pilotDepth: 3.0,
    meltReservoirDepth: 1.0,
    pcbClearanceDiameter: 2.2,
    plateDiameter: 2.4,
    countersunkDiameter: 4.4,
    countersinkDepth: 1.0,
    socketHeadDiameterMm: 3.8,
    socketHeadHeightMm: 2.0,
    exteriorClearanceMm: 2.5,
    confidence: 'verified',
  },
  'M2.5': {
    screwSize: 'M2.5',
    pilotDiameter: 3.8,
    bossOuterDiameter: 7.6,
    pilotDepth: 4.5,
    meltReservoirDepth: 0.9,
    pcbClearanceDiameter: 2.7,
    plateDiameter: 2.9,
    countersunkDiameter: 5.5,
    countersinkDepth: 1.3,
    socketHeadDiameterMm: 4.5,
    socketHeadHeightMm: 2.5,
    exteriorClearanceMm: 3.0,
    confidence: 'verified',
  },
  M3: {
    screwSize: 'M3',
    pilotDiameter: 4.2,
    bossOuterDiameter: 8.4,
    // The project's insert: 4 mm long, over a 1 mm expansion chamber.
    pilotDepth: 4.0,
    meltReservoirDepth: 1.0,
    pcbClearanceDiameter: 3.2,
    plateDiameter: 3.4,
    countersunkDiameter: 6.4,
    countersinkDepth: 1.5,
    socketHeadDiameterMm: 5.5,
    socketHeadHeightMm: 3.0,
    exteriorClearanceMm: 3.5,
    confidence: 'verified',
  },
};

/**
 * The mount leg's larger inserts (`types/keyboardTypes.feet.ts` `MountInsertSize`), in the case screws' shape: the
 * heat-set insert's pilot and length are the common vendors' (M4 5.6 x 8.1, M6 8.0 x 12.7), M10's an estimate; the
 * heads are ISO 4762 (socket head) and ISO 10642 (countersunk), the clearance holes ISO 273 medium. A mount leg reads
 * the pilot and the length; the rest keeps the shape every size has.
 */
export const MOUNT_INSERT_SPECS: { [K in Exclude<MountInsertSize, StandoffScrewSize>]: ScrewHardwareSpec<K> } = {
  M4: {
    screwSize: 'M4',
    pilotDiameter: 5.6,
    bossOuterDiameter: 11.2,
    pilotDepth: 8.1,
    meltReservoirDepth: 1.0,
    pcbClearanceDiameter: 4.3,
    plateDiameter: 4.5,
    countersunkDiameter: 9.0,
    countersinkDepth: 2.5,
    socketHeadDiameterMm: 7.0,
    socketHeadHeightMm: 4.0,
    exteriorClearanceMm: 4.0,
    confidence: 'estimated',
  },
  M6: {
    screwSize: 'M6',
    pilotDiameter: 8.0,
    bossOuterDiameter: 16.0,
    pilotDepth: 12.7,
    meltReservoirDepth: 1.0,
    pcbClearanceDiameter: 6.4,
    plateDiameter: 6.6,
    countersunkDiameter: 13.4,
    countersinkDepth: 3.3,
    socketHeadDiameterMm: 10.0,
    socketHeadHeightMm: 6.0,
    exteriorClearanceMm: 5.0,
    confidence: 'estimated',
  },
  M10: {
    screwSize: 'M10',
    pilotDiameter: 13.0,
    bossOuterDiameter: 26.0,
    pilotDepth: 15.0,
    meltReservoirDepth: 1.5,
    pcbClearanceDiameter: 10.5,
    plateDiameter: 11.0,
    countersunkDiameter: 22.4,
    countersinkDepth: 5.5,
    socketHeadDiameterMm: 16.0,
    socketHeadHeightMm: 10.0,
    exteriorClearanceMm: 7.0,
    confidence: 'estimated',
  },
};

const isMountOnlyInsert = (size: MountInsertSize): size is keyof typeof MOUNT_INSERT_SPECS => size in MOUNT_INSERT_SPECS;

/** A mount leg's insert bore: the pilot's diameter and the depth it is cut to from the leg's bottom face (the
 * insert's length, and a metric insert's melt well beyond it), mm. An insert of a case screw's size takes that size's
 * bore tolerance (`resolveInsertHardware`); the 1/4-20 and the larger metric inserts have none. */
export function mountInsertBore(insert: MountLegInsert, tolerances: InsertBoreTolerances | undefined): { diameterMm: number; depthMm: number } {
  if (insert === 'tripod') return { diameterMm: TRIPOD_MOUNT_SPEC.pilotDiameterMm, depthMm: TRIPOD_MOUNT_SPEC.insertLengthMm };
  const spec: ScrewHardwareSpec<MountInsertSize> = isMountOnlyInsert(insert) ? MOUNT_INSERT_SPECS[insert] : resolveInsertHardware(insert, tolerances);
  return { diameterMm: spec.pilotDiameter, depthMm: spec.pilotDepth + spec.meltReservoirDepth };
}

/**
 * The full screw hardware spec for a given size (the project's inserts are heat-set); M2, the project's
 * default size, when none is given. Throws, named, for a size the table does not hold.
 */
export function resolveScrewHardware(screwSize: StandoffScrewSize = 'M2'): ScrewHardwareSpec {
  const spec = SCREW_HARDWARE_SPECS[screwSize];
  if (!spec) throw new Error(`screw size '${screwSize}' is not in the hardware catalog (hardwareCatalog.ts)`);
  return spec;
}

// ============================================================================
// The hardware tolerances: the Export tab's sliders, one per insert bore and one per magnet seat the board cuts. Each
// is a signed mm added to the catalog's DIAMETER for that size (a positive value opens the hole); a size with no value
// cuts the catalog's number. The M3 insert's length rides with them: the one choice of 3, 4 or 5 mm for the board, which
// every M3 insert hole reads (the case bosses, a faceplate insert's hole, a mount leg's). The case builders and the
// calibration gauge read the same values, so a printed gauge cuts what the case will.
// ============================================================================

/** The tolerance sliders' range and step, mm on the diameter: one 0.4 mm nozzle line either way, in 0.05 steps. */
export const HARDWARE_TOLERANCE_RANGE_MM = { min: -0.4, max: 0.4, step: 0.05 } as const;

/** The lengths the M3 insert is cut for, mm, shortest first: the user's one choice for the board (`m3InsertLengthMm`),
 * each over the card's melt chamber (`meltReservoirDepth`). */
export const M3_INSERT_LENGTHS_MM: readonly M3InsertLengthMm[] = [3, 4, 5];

/** A screw's spec with its insert pilot bore at the user's tolerance for its size and, for M3, its pocket at the length
 * the user chose (the card's where none is chosen): the spec every case and gauge cut of an insert hole reads. Throws,
 * named, for an M3 length the card does not offer. */
export function resolveInsertHardware(screwSize: StandoffScrewSize, tolerances: InsertBoreTolerances | undefined): ScrewHardwareSpec {
  const spec = resolveScrewHardware(screwSize);
  const lengthMm = screwSize === 'M3' ? tolerances?.m3InsertLengthMm : undefined;
  if (lengthMm !== undefined && !M3_INSERT_LENGTHS_MM.includes(lengthMm)) {
    throw new Error(`the M3 insert length ${String(lengthMm)} mm is not one the card offers (${M3_INSERT_LENGTHS_MM.join(', ')} mm; hardwareCatalog.ts)`);
  }
  return { ...spec, pilotDiameter: spec.pilotDiameter + (tolerances?.[screwSize] ?? 0), pilotDepth: lengthMm ?? spec.pilotDepth };
}

// ============================================================================
// A standing part's insert (a part that stands on the baseplate, the battery holder): its length is the user's choice
// for that part, of the lengths its size comes in, and its hole is that length plus the expansion gap, blind from the
// baseplate's inner face. The case's own bosses cut the card's pocket and melt chamber (`pilotDepth`,
// `meltReservoirDepth`).
// ============================================================================

/** The room past a standing part's insert where the plastic its heat pushes ahead goes, mm: one 0.4 mm nozzle line. */
export const INSERT_EXPANSION_GAP_MM = 0.4;

/** The insert lengths a standing part of each screw size may take, mm, shortest first; a size not listed comes in its
 * card's length alone (`pilotDepth`). */
const STANDING_INSERT_LENGTHS_MM: Partial<Record<StandoffScrewSize, readonly number[]>> = {
  M3: [3.0, 4.0],
};

/** The insert lengths a standing part of `screwSize` may take, mm, shortest first. */
export const standingInsertLengthsMm = (screwSize: StandoffScrewSize): readonly number[] =>
  STANDING_INSERT_LENGTHS_MM[screwSize] ?? [resolveScrewHardware(screwSize).pilotDepth];

// ============================================================================
// Screw heads. One head style per board, counterbored by default (socket-head cap screws, as M2
// commonly ships). Every head sits one layer below flush, and every panel a screw passes through keeps
// 2 mm of solid under the head's recess. The recess solids and the panel floor are built from these in
// `components/viewport/shell/shellHeadRecess/`.
// ============================================================================

export type { ScrewHeadStyle } from '@/types/keyboardTypes.fastenerMode';

export const DEFAULT_SCREW_HEAD_STYLE = 'counterbored' as const;

/** How far below the panel's face every screw head sits, mm (one 0.2 mm layer): a
 *  counterbore is the head height this much deeper, a countersink carries its cone this much deeper. */
export const HEAD_RECESS_BELOW_FLUSH_MM = 0.2;

/** Radial clearance of a counterbore over the head's `dk max`, mm: the ISO 4762 counterbore table's M2
 *  row (4.4 mm over 3.8, `Reference/hardware/iso4762-socket-head-cap-screws.md`), the project's default
 *  screw; one value for every size, tuned by the calibration print. */
export const COUNTERBORE_RADIAL_CLEARANCE_MM = 0.3;

/** The hex key a socket-head cap screw takes, `s` across flats (mm): the ISO 4762 / DIN 912 table's `s` column,
 *  M1.4 the vendor's DIN 912 socket (`Reference/hardware/iso4762-socket-head-cap-screws.md`, Sources A to C). The
 *  hidden-screw faceplate reads it for the tool's straight run from the case's open bottom. */
export const SOCKET_HEAD_HEX_KEY_MM: Record<StandoffScrewSize, number> = {
  'M1.4': 1.3,
  'M1.6': 1.5,
  M2: 1.5,
  'M2.5': 2.0,
  M3: 2.5,
};


// ============================================================================
// Magnets. Shared by baseplate foot magnets and wrist-rest attachment magnets (one table, not two --
// both want the same physical properties, only the assembly context differs). The case pocket is
// two-level: a sub-flush recess over an adhesive expansion chamber.
//
// Baseplate magnets: a baseplate magnet is inserted from underneath and captured by a brim in the
// baseplate's top face: a through-hole at the seat diameter, closed at the top by the 45-degree lip, the
// magnet's centre left open. No column on the slab unless the magnet's thickness plus the lip exceeds the
// slab. A boss magnet keeps the case pocket with its glue chamber. 4 x 2 is the default size
// (`DEFAULT_MAGNET_SIZE`) and the smallest; the larger sizes stay offered.
// ============================================================================

export interface MagnetHardwareSpec {
  size: MagnetHardwareSize;
  diameterMm: number;
  thicknessMm: number;
  /** Approximate steel-plate-rated pull force (N35-N52 grade range), before derating for a printed
   *  plastic pocket wall and magnet-to-magnet (not magnet-to-steel) contact. */
  pullForceKgApprox: string;
  /** How far below the surface the magnet's top face sits once seated (mm) -- level 1 pocket
   *  depth = thicknessMm + subflushDepthMm. 0.25 on every size (a 4 x 2 seats 2.25 deep, a 6 x 3 3.25):
   *  on FDM a stray strand of over-extrusion on the pocket floor lifts the magnet, so it is seated deeper
   *  than flush. */
  subflushDepthMm: number;
  /** Level-2 adhesive expansion chamber depth beneath the magnet (mm). */
  adhesiveChamberDepthMm: number;
  /** The glue chamber's shelf (mm): the solid ring a side between the seat's wall and the chamber, so
   *  the chamber's radius is the magnet's radius less this. 0.5 on the 4 mm magnet (a 3.0 wide
   *  chamber), 1.0 on the 6 mm and 8 mm sizes. */
  glueShelfMm: number;
  /** The seat's radial clearance a side for THIS size, mm, as measured on the gauge: the 4 mm
   *  magnet cuts 4.1 (0.05), the 6 mm cuts 6.0 (0.0), the 8 mm cuts 8.0 (0.0). The user's tolerance for
   *  the size is added to the diameter it gives (`MagnetSeatTolerances`). */
  seatClearanceMm: number;
  confidence: HardwareConfidence;
}

export const MAGNET_HARDWARE_SPECS: Record<MagnetHardwareSize, MagnetHardwareSpec> = {
  // The smallest magnet the app supports; its hole is cut 4.1 wide and 2.25 deep (the seat clearance and
  // the subflush below).
  '4x2': {
    size: '4x2',
    diameterMm: 4.0,
    thicknessMm: 2.0,
    pullForceKgApprox: '0.3-0.5 kg (N35-N52)',
    subflushDepthMm: 0.25,
    adhesiveChamberDepthMm: 1.0,
    glueShelfMm: 0.5,
    seatClearanceMm: 0.05,
    confidence: 'estimated',
  },
  '6x2': {
    size: '6x2',
    diameterMm: 6.0,
    thicknessMm: 2.0,
    pullForceKgApprox: '0.49-0.75 kg (N35-N52)',
    subflushDepthMm: 0.25,
    adhesiveChamberDepthMm: 1.0,
    glueShelfMm: 1.0,
    seatClearanceMm: 0.0,
    confidence: 'verified',
  },
  '6x3': {
    size: '6x3',
    diameterMm: 6.0,
    thicknessMm: 3.0,
    pullForceKgApprox: '0.68-1.32 kg (N35-N52)',
    subflushDepthMm: 0.25,
    adhesiveChamberDepthMm: 1.0,
    glueShelfMm: 1.0,
    seatClearanceMm: 0.0,
    confidence: 'verified',
  },
  '8x2': {
    size: '8x2',
    diameterMm: 8.0,
    thicknessMm: 2.0,
    pullForceKgApprox: '1.00-1.10 kg (N42-N52)',
    subflushDepthMm: 0.25,
    adhesiveChamberDepthMm: 1.0,
    glueShelfMm: 1.0,
    seatClearanceMm: 0.0,
    confidence: 'verified',
  },
  '8x3': {
    size: '8x3',
    diameterMm: 8.0,
    thicknessMm: 3.0,
    pullForceKgApprox: '1.27-1.63 kg (N35-N52)',
    subflushDepthMm: 0.25,
    adhesiveChamberDepthMm: 1.0,
    glueShelfMm: 1.0,
    seatClearanceMm: 0.0,
    confidence: 'verified',
  },
};

/** Adhesive expansion chamber radius (mm) for a given magnet diameter: the magnet's radius less the
 *  catalog's `glueShelfMm` for that diameter. The shelf is a per-size field; the two sizes of one
 *  diameter carry the same value, so the diameter finds it. No clamp: the smallest chamber, the 4 mm
 *  magnet's, is 1.5 mm in radius. Throws, named, for a diameter no size in the table has. */
export function magnetAdhesiveChamberRadiusMm(magnetDiameterMm: number): number {
  const spec = Object.values(MAGNET_HARDWARE_SPECS).find((s) => s.diameterMm === magnetDiameterMm);
  if (!spec) throw new Error(`no magnet of ${magnetDiameterMm} mm diameter is in the hardware catalog (hardwareCatalog.ts)`);
  return magnetDiameterMm / 2.0 - spec.glueShelfMm;
}

/** A magnet size's spec; the default size when none is given. Throws, named, for a size the table does not
 *  hold. */
export function resolveMagnetHardware(size: MagnetHardwareSize = DEFAULT_MAGNET_SIZE): MagnetHardwareSpec {
  const spec = MAGNET_HARDWARE_SPECS[size];
  if (!spec) throw new Error(`magnet size '${size}' is not in the hardware catalog (hardwareCatalog.ts)`);
  return spec;
}

// ============================================================================
// The magnet joint. With the Baseplate tab's Fastener Type on Magnets, the baseplate joint is held by a
// magnet pair at every baseplate screw position (the flat faceplate stays screwed). The pocket rule's
// numbers live here, the one place both engines, the gauge and the controls read:
//   - the seat: the magnet's diameter plus its size's `seatClearanceMm` a side, plus the user's
//     tolerance for the size on the diameter, the same in the case pocket and the baseplate pocket;
//   - the case pocket, cut up into the boss from its bottom face: the seat, the magnet's thickness plus
//     the catalog's `subflushDepthMm` (0.25) deep; then the glue chamber, the magnet's diameter less
//     2 x the catalog's `glueShelfMm` wide (`magnetAdhesiveChamberRadiusMm`) and the catalog's
//     `adhesiveChamberDepthMm` (1.0) deep; the boss stands `CAVITY_END_CLEARANCE_MM` (1.0,
//     `shell/shellCavity`) past the chamber's floor;
//   - the side ring: `MAGNET_SIDE_RING_MM` of plastic round the seat, the boss's wall and the baseplate's
//     edge alike, so the joint's place is the pocket plus the ring, not the wall's edge;
//   - the baseplate pocket, from the underside: a through hole at the seat's diameter closed at the top
//     by a 45-degree lip `MAGNET_CAPTURE_LIP_MM` tall, narrowing the opening `MAGNET_LIP_INSET_MM` a
//     side. A light friction fit, no glue; the magnet is pushed out from the top. Where the magnet's
//     thickness plus the lip passes the slab (6x3, 8x3 on a 3 mm slab) the lip stands on a column
//     (`baseplateColumnFor`, `baseplateStack.ts`).
// Polarity: each pair is stacked, one pressed into the case, its partner pushed into the baseplate from
// underneath with the face that touched it up. The geometry carries no polarity mark.
// ============================================================================

/** The joint's magnet on a new board. */
export const DEFAULT_MAGNET_SIZE: MagnetHardwareSize = '4x2';

/** The generic magnet seat clearance a side, mm, where no size is known; each size carries its own measured
 *  `seatClearanceMm` (4 mm 0.05, 6 and 8 mm 0.0). */
export const MAGNET_SEAT_RADIAL_CLEARANCE_MM = 0.05;

/** Plastic round a magnet's seat, mm: the case boss's wall and the baseplate pocket's distance to the
 *  baseplate's edge. */
export const MAGNET_SIDE_RING_MM = 1.2;

/** The baseplate pocket's 45-degree capture lip: its height over the magnet, mm. */
export const MAGNET_CAPTURE_LIP_MM = 0.6;

/** How far the capture lip narrows the opening a side, mm (at 45 degrees, its height). */
export const MAGNET_LIP_INSET_MM = 0.6;

/** A magnet and its seat's radial clearance a side, the size's own plus half the user's tolerance on the diameter. */
export interface MagnetJoint {
  spec: MagnetHardwareSpec;
  seatClearanceMm: number;
}

/** A magnet's seat at the user's tolerance for its size: the joint's, and the gauge's magnet cell. */
export function magnetJointOf(spec: MagnetHardwareSpec, tolerances: MagnetSeatTolerances | undefined): MagnetJoint {
  return { spec, seatClearanceMm: spec.seatClearanceMm + (tolerances?.[spec.size] ?? 0) / 2 };
}

/** The board's magnet joint from its store fields: `null` unless the Fastener Type is magnets. */
export function magnetJointFor(
  mode: 'screws' | 'magnets' | undefined,
  size: MagnetHardwareSize | undefined,
  tolerances: MagnetSeatTolerances | undefined,
): MagnetJoint | null {
  if (mode !== 'magnets') return null;
  return magnetJointOf(resolveMagnetHardware(size), tolerances);
}

/** The seat's radius, mm: the magnet's radius plus the clearance (4x2 at its own clearance: 2.05). */
export const magnetSeatRadiusMm = (joint: MagnetJoint): number => joint.spec.diameterMm / 2 + joint.seatClearanceMm;

// ============================================================================
// Bumpons (silicone rubber feet). ONE CUT for every bump-on of the app: the baseplate's pockets, the tenting ring's
// pads and the wrist rest's corners. The cut locates a 10 mm foot (an 8 mm one sits inside it; nothing larger is
// supported): `widthMm` is the pocket's diameter as cut, no clearance added, and `depthMm` the whole depth. These are
// the defaults of the project's two numbers (`bumponDiameterMm`, `bumponDepthMm`), which the Export tab's tolerance
// sliders move within `BUMPON_CUT_RANGE_MM`.
// ============================================================================

export interface BumponCut {
  widthMm: number;
  depthMm: number;
}

const BUMPON_CUT: BumponCut = {
  widthMm: 10.3,
  depthMm: 0.4,
};

/** The Export tab's two bump-on sliders' reach and step, mm. */
export const BUMPON_CUT_RANGE_MM = {
  widthMm: { min: 6, max: 13, step: 0.1 },
  depthMm: { min: 0.2, max: 1.0, step: 0.1 },
} as const;

export function resolveBumponCut(): BumponCut {
  return BUMPON_CUT;
}

// ============================================================================
// Tripod Mount (1/4"-20 UNC, ISO 1222). A 1/4"-20 heat-set insert needs an 8.86 mm pilot and is
// 7.62 mm long, so the boss stands taller than the insert to seat it fully.
// ============================================================================

export interface TripodMountSpec {
  threadStandard: string;
  pilotDiameterMm: number;
  bossOuterDiameterMm: number;
  bossHeightMm: number;
  /** The insert's length, mm. */
  insertLengthMm: number;
  confidence: HardwareConfidence;
}

export const TRIPOD_MOUNT_SPEC: TripodMountSpec = {
  threadStandard: '1/4"-20 UNC (ISO 1222)',
  pilotDiameterMm: 8.86,
  bossOuterDiameterMm: 19.0,
  bossHeightMm: 8.4,
  insertLengthMm: 7.62,
  confidence: 'verified',
};
