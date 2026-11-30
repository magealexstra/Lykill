/**
 * useEnclosureGeometries.baseplate.ts -- one half's baseplate: the build on the walls' bottom loop, and
 * its drilling off the render thread. With magnets at the joint every baseplate hole is the joint's magnet
 * pocket; the PCB's holes stay screws. The feet (`baseplateFeetOf`): with the feet on a foot at every baseplate screw,
 * its bumpon pocket over the screw's head recess (or the magnet's pocket); the half's placed feet; the mount leg, at its
 * place or the half's centre (its baseplate outline's area centroid). With the legs on each foot stands on a leg. A foot
 * standing where it cannot is built where it stands and named in the collisions bar (slot `feet`, `feetIssuesOf`). A
 * half with no bottom loop (below Hardware) has no baseplate and runs no drill.
 *
 * A build or a drill that fails leaves the half with no baseplate: the collisions bar names the stage
 * (`setBuildFailures`, slot `baseplateBuild` or `baseplateDrill`, the error kept as a `console.debug` trace) and neither
 * the undrilled baseplate nor the baseplate's screw bosses stand in for it. Each line clears when its stage succeeds
 * again and when the half leaves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { holesOn, planHoleCuts, type HoleCut } from '../../holes/holes.cut';
import { publishHoleFrame, useBoreHoles } from '../../holes/holes.frames';
import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import {
  baseplateFeetOf, buildBaseplateGeometry, computeBaseplateRings, feetIssuesOf, feetNumbersOf, holeDiscsOf, jointHardwareOf,
  areaCentroidOf, type BaseplateGeometryResult,
} from '../../enclosure';
import type { MagnetJoint, ScrewHeadStyle, StandoffScrewSize } from '@/data/hardwareCatalog';
import { type ManifoldModule, buildDrilledBaseplateManifold, unionBufferGeometries, vertexCountOf } from '../../manifold';
import { buildFailureLine, errorText, footFailureLine, setBuildFailures } from '../../validation/caseFailures';
import type { SideEnclosureResult } from './useEnclosureGeometries.sideBuilder';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import { keptStage, stageKeyOf, stageReadsOf, type FlatStages } from './useEnclosureGeometries.stageKeys';

/** What the half's baseplate is built from besides the props: the half's walls and screws, and what the
 * hook derived from them. */
interface HalfBaseplateInput {
  enclosure: SideEnclosureResult;
  screwSize: StandoffScrewSize;
  headStyle: ScrewHeadStyle;
  pcbDrilledHoles: Array<{ x: number; y: number }>;
  mfModule: ManifoldModule | null;
  /** The joint's magnet (magnets mode), `null` with screws. */
  magnetJoint: MagnetJoint | null;
}

/**
 * The half's baseplate: built on the walls' edited bottom loop with the half's screw holes and feet
 * (`buildBaseplateGeometry`), then drilled and unioned with the PCB columns off the render thread
 * (`buildDrilledBaseplateManifold`). Returns the raw build (an empty baseplate after a build that failed), the drilled
 * mesh (`null` until it lands, and after a build or a drill that failed), whether the build or the drill failed, the
 * baseplate the half shows (an empty one after either), the feet it is built with, the legs' built width and the half's
 * centre.
 */
export function useHalfBaseplate(props: UseEnclosureGeometriesProps, half: HalfBaseplateInput, stages: FlatStages) {
  const {
    floorDatumZ, effectiveWallThickness, hasRubberFeet, hasTripodMount, baseplateThicknessMm,
    bumponDiameterMm, bumponDepthMm, legsEnabled, legHeightMm, legWidthMm,
    mountLegEnabled, mountLegInsert, mountLegWidthMm, mountLegHeightMm, placedFeet, mountLegAt, insertBoreToleranceMm,
  } = props;
  const { enclosure, screwSize, headStyle, pcbDrilledHoles, mfModule, magnetJoint } = half;
  // With magnets every baseplate hole of the joint is a magnet pocket; the PCB's holes stay screws.
  const effectiveFasteners = useMemo(
    () => [
      ...(magnetJoint ? enclosure.fasteners.map((f) => ({ ...f, style: 'magnet' })) : enclosure.fasteners),
      ...pcbDrilledHoles.map((h) => ({ ...h, style: 'screw' })),
    ],
    [enclosure.fasteners, pcbDrilledHoles, magnetJoint]
  );
  // The feet: their numbers from the card's fields and the joint, every foot of the half (none without a bottom loop),
  // the half's centre, and what stands where it cannot.
  const footing = useMemo(() => {
    const settings = {
      hasRubberFeet, bumponDiameterMm, bumponDepthMm, legsEnabled, legHeightMm, legWidthMm,
      mountLegEnabled, mountLegInsert, mountLegWidthMm, mountLegHeightMm,
    };
    const numbers = feetNumbersOf(settings, jointHardwareOf(screwSize, headStyle, magnetJoint), baseplateThicknessMm, insertBoreToleranceMm);
    const rings = enclosure.bottomOuterContour.length === 0 ? null : computeBaseplateRings({
      footprintPolygon: enclosure.bottomOuterContour, plateThicknessMm: baseplateThicknessMm, wallThicknessMm: effectiveWallThickness,
    });
    if (!rings) return { numbers, feet: [], centre: null, issues: [] };
    const centre = areaCentroidOf(rings.slab);
    const feet = baseplateFeetOf({ settings, numbers, screws: enclosure.fasteners, placed: placedFeet, mountAt: mountLegAt, centre });
    const issues = feetIssuesOf({ feet, numbers, outline: rings.slab, holes: holeDiscsOf(effectiveFasteners, screwSize, headStyle, magnetJoint) });
    return { numbers, feet, centre, issues };
  }, [
    hasRubberFeet, bumponDiameterMm, bumponDepthMm, legsEnabled, legHeightMm, legWidthMm, mountLegEnabled, mountLegInsert, mountLegWidthMm,
    mountLegHeightMm, insertBoreToleranceMm, screwSize, headStyle, magnetJoint, baseplateThicknessMm, enclosure, effectiveWallThickness, placedFeet, mountLegAt, effectiveFasteners,
  ]);
  const { feet, numbers } = footing;
  const legWidthBuiltMm = numbers.legWidthMm;
  // The baseplate is built in the walls' edited bottom loop, and the feet with it. A half with no bottom loop (below
  // Hardware, or no walls) has no baseplate: nothing is built and nothing drilled. A build that threw is no baseplate
  // and its message, kept in the memo's value: a render cannot write the collisions bar, the effect below does. The
  // baseplate is a stage under the key of what it is built from.
  const rawBuilt = useMemo((): { raw: BaseplateGeometryResult | null; failure: string | null } => {
    const footprint = enclosure.bottomOuterContour;
    if (footprint.length === 0) return { raw: null, failure: null };
    const params = {
      footprintPolygon: footprint,
      baseplateThicknessMm,
      bottomZ: floorDatumZ, wallThicknessMm: effectiveWallThickness,
      hasTripodMount, feet, bumponDiameterMm,
    };
    try {
      return { raw: keptStage(stages, 'baseplate', stageReadsOf(params), [], () => buildBaseplateGeometry(params)).value, failure: null };
    } catch (err) {
      console.debug('baseplate build failed:', err);
      return { raw: null, failure: errorText(err) };
    }
  }, [enclosure, effectiveWallThickness, hasTripodMount, floorDatumZ, baseplateThicknessMm, feet, bumponDiameterMm, stages]);
  const rawBaseplate = rawBuilt.raw;
  const buildFailure = rawBuilt.failure;

  const [drilledBaseplateGeometry, setDrilledBaseplateGeometry] = useState<THREE.BufferGeometry | null>(null);
  // The message of a drill that failed, `null` while the last drill succeeded (or none has run).
  const [drillFailure, setDrillFailure] = useState<string | null>(null);
  // The drilled baseplate on screen is held until the next drill lands for the SAME board only; a board switch
  // drops it in the render that sees the new board id (the raw baseplate shows meanwhile, none while there is no wall).
  const [drilledBoardId, setDrilledBoardId] = useState(props.activeBoardId);
  if (drilledBoardId !== props.activeBoardId) {
    setDrilledBoardId(props.activeBoardId);
    setDrilledBaseplateGeometry(null);
    setDrillFailure(null);
  }

  // The Cutter's base holes of this half and its bored parts' bores in the base, by value.
  const allHoles = useKeyboardStore((s) => s.holes);
  const bores = useBoreHoles(props.side);
  const baseHolesKey = JSON.stringify([...holesOn(allHoles, 'base', props.side), ...holesOn(bores, 'base', props.side)]);
  const baseHoleCuts = useMemo(() => planHoleCuts(JSON.parse(baseHolesKey) as HoleCut[]), [baseHolesKey]);
  // The base as built, for the holes' dots and the bar's lines on a base hole: its underside, its inner face (its top,
  // which a standing part stands on) and its footprint.
  const baseFootprint = rawBaseplate ? enclosure.bottomOuterContour : null;
  useEffect(() => publishHoleFrame(props.side, 'base', baseFootprint && baseFootprint.length >= 3
    ? { z: floorDatumZ, innerZ: floorDatumZ + baseplateThicknessMm, outline: baseFootprint.map((p) => ({ x: p.x, y: p.y })) } : null), [props.side, baseFootprint, floorDatumZ, baseplateThicknessMm]);
  useEffect(() => () => publishHoleFrame(props.side, 'base', null), [props.side]);

  // THE DRILL's key: the baseplate it drills and the columns it takes (each a stage's value, by identity), and the
  // numbers of every hole, pocket and foot, exact.
  const drillKey = stageKeyOf({
    baseplate: rawBaseplate?.baseplateGeometry ?? null, columns: enclosure.screwBossesGeometry, fasteners: effectiveFasteners, screwSize, headStyle,
    baseplateThicknessMm, floorDatumZ, magnetJoint, feet, legWidthBuiltMm, bumponDiameterMm, bumponDepthMm, baseHoleCuts,
  });

  useEffect(() => {
    // No baseplate (none at this stage, or a build that failed): nothing to drill.
    if (rawBaseplate === null) {
      setDrilledBaseplateGeometry(null);
      setDrillFailure(null);
      return;
    }
    // The drill waits for the Manifold module; the effect runs again when it lands.
    if (!mfModule) return;
    const effectiveBaseThickness = baseplateThicknessMm;
    const zDeskBottom = floorDatumZ;
    const zDeskTop = floorDatumZ + effectiveBaseThickness;
    const baseGeo = rawBaseplate.baseplateGeometry;

    let isMounted = true;
    const timer = setTimeout(() => {
      try {
        const drilled = buildDrilledBaseplateManifold(
          baseGeo,
          mfModule,
          {
            fasteners: effectiveFasteners,
            // The board's one screw and its head recess, both engines' cutter.
            screwSize,
            headStyle,
            baseplateThicknessMm: effectiveBaseThickness,
            zDeskBottom,
            zDeskTop,
            magnetJoint,
            bumpons: feet,
            legWidthMm: legWidthBuiltMm,
            bumponDiameterMm,
            bumponDepthMm,
            holes: baseHoleCuts,
          }
        );

        // The PCB columns (`screwBossesGeometry`) unioned on where the half has any.
        let finalBaseGeo = drilled;
        if (vertexCountOf(enclosure.screwBossesGeometry) > 0) {
          finalBaseGeo = unionBufferGeometries(drilled, enclosure.screwBossesGeometry, mfModule);
          drilled.dispose();
        }

        // Per-face normals: the baseplate stays flat-shaded.
        const flatGeo = finalBaseGeo.index ? finalBaseGeo.toNonIndexed() : finalBaseGeo;
        flatGeo.computeVertexNormals();
        if (finalBaseGeo !== drilled && finalBaseGeo !== flatGeo) finalBaseGeo.dispose();

        if (isMounted) {
          setDrilledBaseplateGeometry(flatGeo);
          setDrillFailure(null);
        } else {
          flatGeo.dispose();
        }
      } catch (err) {
        console.debug('baseplate drill failed:', err);
        if (isMounted) {
          setDrilledBaseplateGeometry(null);
          setDrillFailure(errorText(err));
        }
      }
    }, 10);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
    // `drillKey` is what the drill reads, by value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mfModule, drillKey]);

  const { side } = props;
  useEffect(() => {
    setBuildFailures(side, 'baseplateBuild', buildFailure === null ? [] : [buildFailureLine(side, 'the baseplate', buildFailure)]);
  }, [side, buildFailure]);
  useEffect(() => () => setBuildFailures(side, 'baseplateBuild', []), [side]);
  useEffect(() => {
    setBuildFailures(side, 'baseplateDrill', drillFailure === null ? [] : [buildFailureLine(side, 'the baseplate drill', drillFailure)]);
  }, [side, drillFailure]);
  useEffect(() => () => setBuildFailures(side, 'baseplateDrill', []), [side]);
  const issuesKey = JSON.stringify(footing.issues);
  useEffect(() => {
    setBuildFailures(side, 'feet', footing.issues.map((issue) => footFailureLine(side, issue)));
    // `issuesKey` is the lines' value identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [side, issuesKey]);
  useEffect(() => () => setBuildFailures(side, 'feet', []), [side]);

  // No baseplate, or a failed build or drill, shows an empty one and no feet or tripod boss: nothing stands in for the
  // stage. While a drill is under way the undrilled baseplate shows (the case stage reads it as building).
  const baseplateFailed = buildFailure !== null || drillFailure !== null;
  const baseplate = useMemo((): BaseplateGeometryResult => (baseplateFailed || rawBaseplate === null
    ? { baseplateGeometry: new THREE.BufferGeometry() }
    : { ...rawBaseplate, baseplateGeometry: drilledBaseplateGeometry ?? rawBaseplate.baseplateGeometry }
  ), [rawBaseplate, drilledBaseplateGeometry, baseplateFailed]);

  return { rawBaseplate, drilledBaseplateGeometry, baseplateFailed, baseplate, feet, legWidthMm: legWidthBuiltMm, centre: footing.centre };
}
