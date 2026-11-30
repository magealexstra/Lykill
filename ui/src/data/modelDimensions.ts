/**
 * Model dimension measurement and load validation.
 *
 * Models are the placement truth: the render is measured, not assumed. Every
 * shipped PCB or switch GLB is validated against its catalog / board-file
 * figure at the point it is loaded; a mismatch is a data bug that fails
 * loudly (no default, no warn-and-continue), fixed at the source (re-export,
 * re-origin), never absorbed by placement math. The catalog / board file
 * stays the manufacturing-nominal check, never a second placement input.
 *
 * Measures a PCB GLB's Z extent via a bounding box over the loaded scene, a
 * switch GLB's housing-bottom depth by the strategy its folder names
 * (`SwitchHousingBottomFeature`), and a switch GLB's stem peak.
 *
 * Consumers: `PcbBoardMesh.tsx` (PCB GLBs, at the `useLoader` load boundary)
 * and `keyModels.switchLoader.tsx` (switch GLBs, at the `useGLTF` load boundary).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import * as THREE from 'three';

/** A model within this of its catalog / board-declared figure passes; anything further is a data bug. */
const MODEL_DIMENSION_TOLERANCE_MM = 0.05;

/**
 * Thrown when a loaded GLB's measured geometry disagrees with its
 * catalog / board-declared figure by more than `MODEL_DIMENSION_TOLERANCE_MM`.
 * Carries the offending part label and both figures, so a caller can log a
 * loud, actionable error instead of rendering (or shipping) a mismatched
 * model.
 */
class ModelDimensionError extends Error {
  constructor(
    public readonly part: string,
    public readonly measuredMm: number,
    public readonly expectedMm: number,
    detail: string,
  ) {
    super(
      `Model "${part}" failed dimension validation: measured ${measuredMm.toFixed(3)}mm, ` +
        `expected ${expectedMm.toFixed(3)}mm (tolerance ${MODEL_DIMENSION_TOLERANCE_MM}mm) -- ${detail}`,
    );
    this.name = 'ModelDimensionError';
  }
}

/**
 * Z extent (thickness) of a loaded PCB GLB scene: the measurement
 * `PcbBoardMesh`'s mount uses, a bounding box over the whole scene. The PCB pipeline
 * (`board_import_model.py`) always places the underside at local Z = 0, so `box.min.z` is normally ~0 and
 * `box.max.z` is the thickness -- but this reads the true extent regardless
 * of where the scene happens to sit, so it is correct even before that
 * convention is checked separately.
 */
function measurePcbGlbThicknessMm(scene: THREE.Object3D): number {
  const box = new THREE.Box3().setFromObject(scene);
  return box.max.z - box.min.z;
}

/**
 * Housing-bottom Z of a switch GLB about its own origin, by the centre-column
 * rule: the lowest vertex position across every mesh in the scene outside a
 * centre column, so the measurement reads the housing's outer bottom face,
 * not a pin or post tip.
 *
 * The exclusion radius is derived from the switch's own plate-cutout
 * footprint (`cutoutWidthXMm` / `cutoutLengthYMm`): half of the smaller cutout
 * dimension, minus 1mm of margin, since the centre post/pins sit well inside
 * the cutout and the housing's outer walls well outside it. For a 14mm cutout
 * this is 6.0mm for MX.
 *
 * Correct where the pins, post and pegs all stand inside that column or the
 * housing reaches past them: MX and Choc v2. Wrong on Choc v1, whose side
 * pegs reach |x| 6.4 (a peg tip reads 2 mm too deep): see
 * `measureSwitchHousingBottomZByUndersidePlane`.
 */
function measureSwitchHousingBottomZMm(
  scene: THREE.Object3D,
  cutoutWidthXMm: number,
  cutoutLengthYMm: number,
): number {
  const exclusionRadiusMm = Math.min(cutoutWidthXMm, cutoutLengthYMm) / 2 - 1.0;
  let bottom = Infinity;
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      if (Math.abs(position.getX(i)) > exclusionRadiusMm) {
        bottom = Math.min(bottom, position.getZ(i));
      }
    }
  });
  return bottom;
}

/**
 * The named per-switch strategy for isolating a switch GLB's housing-bottom
 * feature, declared by the switch's folder (`key.housingBottomFeature`):
 *
 * - `'centre-column'`: `measureSwitchHousingBottomZMm`'s fixed X-radius
 *   exclusion. MX and Choc v2.
 * - `'lowest-underside-plane'`: `measureSwitchHousingBottomZByUndersidePlane`'s
 *   lowest large downward-facing plane. Choc v1, whose side pegs, post and
 *   pins stand under the housing at radii that defeat a fixed exclusion.
 */
export type SwitchHousingBottomFeature = 'centre-column' | 'lowest-underside-plane';

/** A face counts as downward and flat when its normal's Z is below this. */
const UNDERSIDE_NORMAL_Z = -0.999;

/** The corners of a flat face stand within this of one Z, mm. */
const UNDERSIDE_FLAT_TOLERANCE_MM = 0.005;

/** Faces whose Z differ by no more than this lie in one plane, mm. */
const UNDERSIDE_PLANE_MERGE_MM = 0.005;

/** A plane is the housing's when its downward area is at least this share of the cutout's area. */
const UNDERSIDE_PLANE_MIN_AREA_SHARE = 0.1;

/**
 * Housing-bottom Z of a switch GLB about its own origin, read as the lowest
 * large downward-facing plane: every flat triangle whose normal points down
 * is binned by Z (faces within `UNDERSIDE_PLANE_MERGE_MM` are one plane), and
 * the lowest plane whose summed area is at least a tenth of the plate cutout's
 * is the housing's underside. A post tip, a peg tip or a pin tip is a plane
 * too, but a few mm2 against the housing's tens: nothing under the housing is
 * large enough to be taken for it, and a chamfer is not flat.
 *
 * Measured on `switch-choc-v1.glb` (cutout 13.8 x 13.8, threshold 19.0 mm2):
 * planes at z -4.850 (4.6 mm2, the post tip), -2.196 (60.5 mm2, the housing)
 * and -2.054 (61.7 mm2, a step of the underside). Reads the mesh's raw
 * geometry, like the other measures.
 */
function measureSwitchHousingBottomZByUndersidePlane(
  scene: THREE.Object3D,
  cutoutWidthXMm: number,
  cutoutLengthYMm: number,
): number {
  const faces: { zMm: number; areaMm2: number }[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const normal = new THREE.Vector3();
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    if (!position) return;
    const index = mesh.geometry.getIndex();
    const cornerCount = index ? index.count : position.count;
    for (let i = 0; i + 2 < cornerCount; i += 3) {
      a.fromBufferAttribute(position, index ? index.getX(i) : i);
      b.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1);
      c.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2);
      if (Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z) > UNDERSIDE_FLAT_TOLERANCE_MM) continue;
      normal.subVectors(b, a).cross(c.clone().sub(a));
      const twiceAreaMm2 = normal.length();
      if (twiceAreaMm2 === 0 || normal.z / twiceAreaMm2 > UNDERSIDE_NORMAL_Z) continue;
      faces.push({ zMm: (a.z + b.z + c.z) / 3, areaMm2: twiceAreaMm2 / 2 });
    }
  });
  faces.sort((p, q) => p.zMm - q.zMm);

  const minAreaMm2 = UNDERSIDE_PLANE_MIN_AREA_SHARE * cutoutWidthXMm * cutoutLengthYMm;
  let planeAreaMm2 = 0;
  let planeMomentMm3 = 0;
  let planeTopMm = -Infinity;
  const planeIfLarge = (): number | null => (planeAreaMm2 >= minAreaMm2 ? planeMomentMm3 / planeAreaMm2 : null);
  for (const face of faces) {
    if (face.zMm - planeTopMm > UNDERSIDE_PLANE_MERGE_MM) {
      const found = planeIfLarge();
      if (found !== null) return found;
      planeAreaMm2 = 0;
      planeMomentMm3 = 0;
    }
    planeAreaMm2 += face.areaMm2;
    planeMomentMm3 += face.zMm * face.areaMm2;
    planeTopMm = face.zMm;
  }
  const last = planeIfLarge();
  if (last !== null) return last;
  throw new Error(
    `measureSwitchHousingBottomZByUndersidePlane: no downward plane of ${minAreaMm2.toFixed(1)} mm2 or more in the scene`,
  );
}

/**
 * Dispatches to the correct per-family measurement
 * (`SwitchHousingBottomFeature`) for a switch GLB's housing-bottom Z.
 */
function measureSwitchHousingBottomZ(
  scene: THREE.Object3D,
  feature: SwitchHousingBottomFeature,
  cutoutWidthXMm: number,
  cutoutLengthYMm: number,
): number {
  switch (feature) {
    case 'centre-column':
      return measureSwitchHousingBottomZMm(scene, cutoutWidthXMm, cutoutLengthYMm);
    case 'lowest-underside-plane':
      return measureSwitchHousingBottomZByUndersidePlane(scene, cutoutWidthXMm, cutoutLengthYMm);
  }
}

/**
 * Validates a loaded PCB GLB's thickness against the board's own declared
 * `geometry.dimensions.<side>.thicknessMm` (`pcbThicknessMmFor`). Throws
 * `ModelDimensionError` naming the part, the measured thickness and the
 * expected thickness on any mismatch beyond the tolerance. Never
 * defaults or warns past a failure -- the caller must not render or use the
 * scene if this throws.
 *
 * Returns the measured thickness on success, so a caller that also needs
 * the number does not have to measure twice.
 */
export function validatePcbGlbThickness(
  part: string,
  scene: THREE.Object3D,
  expectedThicknessMm: number,
): number {
  const measured = measurePcbGlbThicknessMm(scene);
  if (Math.abs(measured - expectedThicknessMm) > MODEL_DIMENSION_TOLERANCE_MM) {
    throw new ModelDimensionError(
      part,
      measured,
      expectedThicknessMm,
      "PCB GLB thickness does not match the board's declared geometry.dimensions.thicknessMm",
    );
  }
  return measured;
}

/**
 * Validates a loaded switch GLB's housing-bottom depth against
 * `switchGeometry`'s `housingBottomOffsetBelowPlateMm` ("Depth of
 * housing base below plate seating flange"), measured by the switch's own
 * declared `housingBottomFeature` (`SwitchHousingBottomFeature`). Throws
 * `ModelDimensionError` naming the part, the measured depth and the expected
 * depth on any mismatch beyond the tolerance.
 *
 * Returns the measured depth (a positive mm figure, i.e. `-housingBottomZ`)
 * on success.
 */
export function validateSwitchGlbHousingDepth(
  part: string,
  scene: THREE.Object3D,
  feature: SwitchHousingBottomFeature,
  cutoutWidthXMm: number,
  cutoutLengthYMm: number,
  expectedHousingBottomOffsetBelowPlateMm: number,
): number {
  const housingBottomZ = measureSwitchHousingBottomZ(scene, feature, cutoutWidthXMm, cutoutLengthYMm);
  const measuredDepth = -housingBottomZ;
  if (Math.abs(measuredDepth - expectedHousingBottomOffsetBelowPlateMm) > MODEL_DIMENSION_TOLERANCE_MM) {
    throw new ModelDimensionError(
      part,
      measuredDepth,
      expectedHousingBottomOffsetBelowPlateMm,
      "switch GLB housing-bottom depth does not match switchGeometry.housingBottomOffsetBelowPlateMm",
    );
  }
  return measuredDepth;
}

/** The stem is the only part of a switch within this radius of its axis at the top. */
const STEM_PEAK_RADIUS_MM = 2.5;

/** A stem peak may stand this far from its datasheet figure: the GLBs round their heights (MX 9.85 against 10.20). */
const STEM_PEAK_TOLERANCE_MM = 0.4;

/** The highest vertex within `STEM_PEAK_RADIUS_MM` of the switch's axis: the stem's peak, about the model's own origin. */
function measureSwitchStemPeakZ(scene: THREE.Object3D): number {
  let peak = -Infinity;
  scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    if (!position) return;
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      if (Math.sqrt(x * x + y * y) <= STEM_PEAK_RADIUS_MM) peak = Math.max(peak, position.getZ(i));
    }
  });
  return peak;
}

/**
 * Validates a loaded switch GLB's stem peak (`measureSwitchStemPeakZ`) against the spec's
 * `stemHeightAtRestAbovePlateMm` within `STEM_PEAK_TOLERANCE_MM`, the way the housing bottom is: a model whose stem
 * disagrees with its folder's figure refuses to load. `expected` is about the model's own origin (the caller folds
 * the placement's `originBelowPlateMm` in). Returns the measured peak.
 */
export function validateSwitchGlbStemPeak(part: string, scene: THREE.Object3D, expectedStemPeakZMm: number): number {
  const measured = measureSwitchStemPeakZ(scene);
  if (Math.abs(measured - expectedStemPeakZMm) > STEM_PEAK_TOLERANCE_MM) {
    throw new ModelDimensionError(
      part,
      measured,
      expectedStemPeakZMm,
      "switch GLB stem peak does not match switchGeometry.stemHeightAtRestAbovePlateMm",
    );
  }
  return measured;
}
