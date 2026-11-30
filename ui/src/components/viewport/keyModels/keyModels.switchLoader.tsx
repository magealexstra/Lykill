/**
 * The switch models drawn on every key: each switch standard's model, from its part (`KEY_PARTS`, its folder's
 * `model` and `key` block), and an encoder's own model (its rotary part's folder `model`, `KEY_ROTARY_PARTS`; a family
 * the catalog does not hold is refused by name), each placed on the key's datum (a switch by its folder's `key.placement`), a switch
 * validated at load against its folder's housing depth and stem peak, and tinted when the key is selected, colliding
 * or on a thin web.
 *
 * A PART IS ONE COLOUR. Every part drawn in a socket (a switch, the EC11 or any encoder)
 * drops every material its GLB carries and wears the one part material (`usePartMaterial`, the
 * `--key-part` token: the switches' colour, the loader's default material the switch GLBs drew with), dressed the
 * way `keyModels.socketLoader.tsx` dresses a socket, in the one clone `keyModels.highlight.ts` makes. The highlight
 * stays an emissive tint over it.
 *
 * Strictly zero emojis.
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useKeyPaletteTokens } from './keyModels.paletteTokens';
import { SwitchType } from '@/stores/keyboardStore';
import { isSwitchModelTurned, switchGeometrySpecOf, switchKeepOutUnderPlate } from '@/data/switchGeometry';
import { validateSwitchGlbHousingDepth, validateSwitchGlbStemPeak } from '@/data/modelDimensions';
import { KEY_ROTARY_PARTS, keySwitchPartOf } from '@/data/partCatalog';
import type { KeySwitchOption } from '@/data/partCatalog.keyParts';
import { useHighlightedScene } from './keyModels.highlight';
import { BoxFallback, ModelLoadBoundary } from './keyModels.loadBoundary';
import { isRotaryFamily } from './keyModels.rotaryParts';

/** What a drawn key's switch is: a switch standard, with the LED side of the socket drawn under it
 * (`resolveEffectiveLedOrientation`: a model whose pins are drawn for the other side is turned 180 degrees to meet its
 * terminal holes), or an encoder with its rotary part's family (`LykillSwitch.part`). */
type SwitchModelPart =
  | { switchType: SwitchType; socketLed?: 'north' | 'south' }
  | { switchType: 'encoder'; encoderFamily: string };

type SwitchModelProps = SwitchModelPart & {
  /** The half the key is drawn on, whose collisions bar names a model that does not load. */
  side: 'left' | 'right';
  /** Where that line goes in place of the half's bar (`ModelLoadBoundary`'s `report`). */
  report?: (line: string | null) => void;
  isSelected?: boolean;
  isColliding?: boolean;
  isThinWeb?: boolean;
};

/** An encoder key's own model: its rotary part's (`KEY_ROTARY_PARTS`, the folder's `model`), or '' for a part whose
 * folder names none. A family the catalog does not hold is refused, named. */
export const resolveEncoderModelPath = (encoderFamily: string): string => {
  if (!isRotaryFamily(encoderFamily)) {
    throw new Error(`encoder part ${encoderFamily}: no rotary part of the peripheral catalog (${Object.keys(KEY_ROTARY_PARTS).join(', ')})`);
  }
  return KEY_ROTARY_PARTS[encoderFamily].glbPath;
};

/** The model a key draws: an encoder's (`part` absent), or the switch standard's part (`KEY_PARTS`) with its model. */
const resolveSwitchModel = (key: SwitchModelPart): { path: string; part?: KeySwitchOption } => {
  if (key.switchType === 'encoder') return { path: resolveEncoderModelPath(key.encoderFamily) };
  const part = keySwitchPartOf(key.switchType);
  return { path: part.glbPath, part };
};

/** The one material every part wears: the `--key-part` token on the standard material the GLB loader gives
 * a model that carries none (metalness 1, roughness 1). Disposed when replaced or unmounted. */
export function usePartMaterial(): THREE.Material {
  const { part } = useKeyPaletteTokens();
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: new THREE.Color(part), metalness: 1, roughness: 1 }),
    [part],
  );
  useEffect(() => () => material.dispose(), [material]);
  return material;
}

const SwitchGLTF: React.FC<SwitchModelProps> = (props) => {
  const { isSelected = false, isColliding = false, isThinWeb = false } = props;
  const { path: modelPath, part } = resolveSwitchModel(props);
  const { scene } = useGLTF(modelPath);
  const seatLiftMm = part?.key.placement.seatLiftMm ?? 0;
  const turned = part !== undefined && props.switchType !== 'encoder' && isSwitchModelTurned(part.id, props.socketLed);

  // Validated at the load boundary, right after the GLB resolves -- models are the placement truth. Every switch
  // part is checked by its folder's `housingBottomFeature` (`modelDimensions.ts`): MX, Choc v2 and the KS-33 read the
  // centre-column rule, Choc v1 the lowest large underside plane. An encoder's model has no switch part and is not
  // checked. No default, no warn-and-continue: a mismatch throws (caught by the loader's `ModelLoadBoundary`).
  // Both checks read the model about its OWN origin: the folder's heights are about the plate top, so the
  // placement's `originBelowPlateMm` is folded in (the Choc v2 model's origin is the PCB top); a part whose model
  // carries its own figures (`modelFigures`: the KS-33) is checked against them.
  useMemo(() => {
    if (!part) return;
    const { key } = part;
    const originBelowPlateMm = key.placement.originBelowPlateMm;
    const figures = key.modelFigures;
    validateSwitchGlbHousingDepth(
      modelPath,
      scene,
      key.housingBottomFeature,
      key.cutoutMm.x,
      key.cutoutMm.y,
      figures ? -figures.housingBottomZMm : key.housingBottomBelowPlateMm - originBelowPlateMm,
    );
    validateSwitchGlbStemPeak(modelPath, scene, figures ? figures.stemPeakZMm : key.datums.stemAtRestAbovePlateMm + originBelowPlateMm);
  }, [scene, modelPath, part]);

  const partMaterial = usePartMaterial();
  const cloned = useHighlightedScene(scene, partMaterial, { isSelected, isColliding, isThinWeb });

  return (
    <group position={[0, 0, seatLiftMm]} rotation={[0, 0, turned ? Math.PI : 0]}>
      <primitive object={cloned} />
    </group>
  );
};

/** A model that does not load, drawn as its box, in the key's datum frame (z 0 the plate's top). A switch: the body the
 * keep-out plans, in plan its measured body and in height from where the keep-out ends under the plate to the upper
 * housing's top. An encoder: its rotary part's model bounds; none for a family the catalog does not hold. */
const SwitchBox: React.FC<SwitchModelProps> = (props) => {
  const highlight = { isSelected: props.isSelected ?? false, isColliding: props.isColliding ?? false, isThinWeb: props.isThinWeb ?? false };
  if (props.switchType === 'encoder') {
    return isRotaryFamily(props.encoderFamily) ? <BoxFallback box={KEY_ROTARY_PARTS[props.encoderFamily].modelBoundsMm} highlight={highlight} /> : null;
  }
  const body = switchKeepOutUnderPlate(props.switchType);
  const box = {
    min: [-body.widthXMm / 2, -body.lengthYMm / 2, -body.bottomBelowPlateTopMm],
    max: [body.widthXMm / 2, body.lengthYMm / 2, switchGeometrySpecOf(props.switchType).upperHousingHeightAbovePlateMm],
  } as const;
  return <BoxFallback box={box} highlight={highlight} />;
};

/** A key's switch or rotary part. A part whose folder names no model (`model: ''`) is not drawn, as a wall part with
 * none is not: its socket and its cap stand as they do, and its figures still give its cuts. That is a declared
 * state, not a failed load, and says nothing in the bar. */
export const SwitchModelLoader: React.FC<SwitchModelProps> = (props) => (resolveSwitchModel(props).path === '' ? null : (
  <ModelLoadBoundary
    side={props.side}
    report={props.report}
    subject={props.switchType === 'encoder' ? `the ${props.encoderFamily} encoder model` : `the ${props.switchType} switch model`}
    fallback={() => <SwitchBox {...props} />}
  >
    <SwitchGLTF {...props} />
  </ModelLoadBoundary>
));

/**
 * Starts loading the open board's switch model (`keyModels.boardPreload.ts`): the one switch standard it is drawn
 * with, and the model of each rotary part the board carries. A board with no encoder loads no encoder model, and a
 * part that names no model loads none.
 */
export const preloadSwitchModels = (switchType: SwitchType, encoderFamilies: readonly string[]): void => {
  const paths = [keySwitchPartOf(switchType).glbPath, ...encoderFamilies.map(resolveEncoderModelPath)];
  for (const path of paths) if (path !== '') useGLTF.preload(path);
};
