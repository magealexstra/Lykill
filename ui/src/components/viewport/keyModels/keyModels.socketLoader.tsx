/**
 * The socket models drawn under every key: the GLB the board's socket variant names (the MX insets, Plum, Skree,
 * direct solder on Choc v2 and Choc v1; `keyModels.socketPaths.ts` resolves the
 * path). A SOCKET IS PLATE: the key renderer draws it with the plate's own toggle (Face,
 * `showPlate`), never with the switches; it takes no highlight, no toggle and no handle of its own.
 *
 * On a half whose flat plate solid is on screen, the socket bodies are inside
 * that plate -- the plate is built by unioning the same GLB solid at every socket
 * (`flat/flatPlate`) -- so drawing the GLB here as well would draw the same part twice, coincident.
 * This component hides its model on such a half, and draws it on every other one (a curved half, a Prebuilt
 * board, or a flat half whose plate is a slab, still building or failed to build). Over the live slab the
 * models ARE the plate's sockets (the live plate is a composite, slab plus socket models, one body to
 * the eye): the model stays mounted through every drag frame and every slab / full swap and is only made
 * invisible while a full plate is drawn, so it never pops. The fact is published per side by
 * `CaseMeshRenderer/KeyboardHalfMesh.tsx`, the only component that knows which plate it holds
 * (`geometryStore.plateHoldsSocketBodies{Side}`). Switches and keycaps are untouched.
 *
 * A key on its own socket asset (a rotary key's, `ROTARY_SOCKETS`) names it by `modelPath`, drawn by the
 * same rule.
 *
 * Every drawn socket wears the plate's material (the Plate tab's texture, `useTextureMaterial`; in the well the
 * faceplate and the walls are one body in that material too), whatever colour its GLB carries, so an MX, Choc, EC11,
 * KY-040 or WH148 socket reads alike and follows the texture.
 *
 * Strictly zero emojis. Pure ASCII.
 */

import React, { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { resolveSocketPlateThicknessMm } from '@/data/switchGeometry';
import { useTextureMaterial } from '../caseMaterials';
import { SocketVariant, SwitchType } from '@/types/keyboardTypes';
import { useGeometryStore } from '@/stores/geometryStore';
import { flatShadeIfNoNormals } from './keyModels.flatNormals';
import { BoxFallback, ModelLoadBoundary } from './keyModels.loadBoundary';
import { bandRowAt, socketKeepOutBox, socketPlaceholderPlan } from '../shell/shellKeepOut/shellKeepOut.box';
import { ROTARY_SOCKETS } from '@/data/partCatalog';
import { resolveSocketModelPath } from './keyModels.socketPaths';

/** A socket drawn on `side`'s half (the socket's LED side, and the half whose collisions bar names a model that does not
 * load): a switch standard's, the model its variant names for it, or a rotary key's, its own socket asset. */
type SocketModelProps = {
  socketVariant: SocketVariant | string;
  side: 'left' | 'right';
} & (
  | { switchType: SwitchType; ledOrientation?: 'auto_hand' | 'north' | 'south' }
  | { switchType: 'encoder'; modelPath: string }
);

/** The material of the part a socket is printed as: the plate's on every half (a socket is plate, and the
 * sculpted body is the plate's material too). Disposed when replaced or unmounted. */
function usePrintedPartMaterial(): THREE.Material {
  const plateMaterial = useKeyboardStore((s) => s.plateMaterial);
  const socketVariant = useKeyboardStore((s) => s.socketVariant);
  const switchType = useKeyboardStore((s) => s.switchType);
  const plateMat = useTextureMaterial(plateMaterial, resolveSocketPlateThicknessMm({ socketVariant, switchType }));
  useEffect(() => () => plateMat.dispose(), [plateMat]);
  return plateMat;
}

/** A printed part's GLB in the plate's material: every socket, and a wall part's mount (`KeyboardCanvas.partNode.tsx`). */
export const SocketGLTF: React.FC<{ modelPath: string }> = ({ modelPath }) => {
  const { scene } = useGLTF(modelPath);
  const material = usePrintedPartMaterial();
  const painted = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      flatShadeIfNoNormals(o);
      o.material = material;
    });
    return c;
  }, [scene, material]);
  return <primitive object={painted} />;
};

/** A socket whose model does not load, drawn as its placeholder: the plan the plate builds the socket from
 * (`socketPlaceholderPlan`) from its top face down to where its keep-out ends (its band's height; its switch's body
 * where the catalog holds no band); a rotary socket's, its scanned band's plan down to its depth under the plate. None
 * for a rotary socket the catalog does not hold. */
const SocketBox: React.FC<{ props: SocketModelProps; modelPath: string }> = ({ props, modelPath }) => {
  if (props.switchType === 'encoder') {
    const socket = Object.values(ROTARY_SOCKETS).find((s) => s.path === modelPath);
    const band = socket ? bandRowAt(socket.band, socket.path) : undefined;
    if (!socket || !band) return null;
    return <BoxFallback box={{ min: [-band.widthXMm / 2, -band.lengthYMm / 2, -socket.depthBelowPlateTopMm], max: [band.widthXMm / 2, band.lengthYMm / 2, 0] }} />;
  }
  const plan = socketPlaceholderPlan(props.switchType, props.socketVariant);
  const keepOut = socketKeepOutBox(props.switchType, props.socketVariant);
  const depth = (keepOut.socket ?? keepOut.switchBody).bottomMm;
  return <BoxFallback box={{ min: [-plan.halfXMm, -plan.halfYMm, -depth], max: [plan.halfXMm, plan.halfYMm, 0] }} />;
};

export const SocketModelLoader: React.FC<SocketModelProps> = (props) => {
  const { socketVariant, side } = props;
  const plateHoldsSocketBodies = useGeometryStore(
    (st) => (side === 'right' ? st.plateHoldsSocketBodiesRight : st.plateHoldsSocketBodiesLeft)
  );

  const modelPath = props.switchType === 'encoder'
    ? props.modelPath
    : resolveSocketModelPath(socketVariant, props.switchType, side, props.ledOrientation ?? 'auto_hand');
  if (!modelPath) {
    return null;
  }

  return (
    <group visible={!plateHoldsSocketBodies}>
      <ModelLoadBoundary side={side} subject={`the ${socketVariant} socket model ${modelPath}`} fallback={() => <SocketBox props={props} modelPath={modelPath} />}>
        <SocketGLTF modelPath={modelPath} />
      </ModelLoadBoundary>
    </group>
  );
};

/** Starts loading the open board's socket model for each side it has (`keyModels.boardPreload.ts`); a variant with no model loads none. */
export const preloadSocketModels = (
  socketVariant: SocketVariant | string,
  switchType: SwitchType,
  sides: ReadonlyArray<string>,
  ledOrientation: 'auto_hand' | 'north' | 'south',
): void => {
  for (const side of sides) {
    const modelPath = resolveSocketModelPath(socketVariant, switchType, side, ledOrientation);
    if (modelPath) useGLTF.preload(modelPath);
  }
};
