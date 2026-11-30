/**
 * The part nodes: each half's parts on its walls, one node per instance of the board's list (`wallPartKinds.ts`), each
 * drawn on its seat: the part's own model as its mount holds it (`mountToWall.seat.ts`: `mountPoseOf`, `partModelInMount`),
 * in the half's frame, and its mount's GLB under it, moved in to its sleeve's stop where its engine built one (the mount
 * floats in the bore, its end face at the wall's nearest point over the opening, `mountToWall.sleeve.ts`). Both appear
 * at the Hardware stage, after the walls (`useHardwareStageReached`); the walls carry the opening and its sleeve and the
 * export unions the body, so one mount is seen. A part is not hardware: the visibility HUD's Hardware layer
 * (`showHardware`) hides the case's bumpons and tripod boss alone and the node never reads it (`partDrawOf`). An MCU with no mount is drawn alone (its registry GLB, the Pro Micro's where it has none of its
 * own), as if a mount held it. Selectable like a key (`useKeyPointerHandlers`): a click selects the part (`selectPart`,
 * its instance and half), Ctrl-click adds it to the selection or takes it out (`toggleSelectedPart`), and the keys'
 * gizmo moves it (`SelectionGizmo.view.tsx`), its handles or a left drag on the part (the direct drag, or with Alt held the ghost move); the part is
 * drawn at the seat the store holds, through a drag as at rest. Nothing is drawn until an engine has built the half and found the part a seat
 * (`usePartSeatPose`). On a PCB board a PCB part's node and an MCU's are
 * the same node: its model on the PCB at its seat as it stands (`mountToWall.pcbSeat.ts`), with no mount; an MCU on a bay
 * of the file is selected the same way but never moved (`partCategoryOf` 'bay'). A part set in the faceplate (`mountToWall.faceplate.ts`) is the same node too, on its seat in the faceplate: a socket of the plate,
 * drawn at every stage, its mount with the plate and the part with the hardware.
 *
 * THE PART CHIPS (the HUD's Parts, HAT and SBC): a part's BODY, its own GLB here, is hidden by the chip of its catalog
 * category (`partLayerOf`, `partLayerShown`): a PCB board's MCU by HAT, a PCB encoder's part and a rotary key's part
 * (`keyModels.switchAndKeycap.tsx`) by Parts, a battery holder (its body is its mount's model) by Parts; off, the body,
 * a standing part's body and a cap are not drawn, while every printed mount, socket and the case still are. A printed
 * mount is the case's: it follows the layer of the case part it stands in, the plate's for a faceplate part and the
 * Walls layer's (`showWalls`) for a wall part, never a part chip or the Hardware layer.
 *
 * A PART IS ONE COLOUR: every part GLB drawn here gives up the materials it carries and wears the one part material
 * (`usePartMaterial`, `keyModels.switchLoader.tsx`), as a part in a key socket does; a mount wears the plate's.
 *
 * A BORED PART (a heat insert, `isBoredPart`) IS NOT DRAWN: it is a hole the case cuts, so its node draws no model and no
 * mount; the node keeps the part's selection mark (the seated box's edges) and the part is selected by the Parts list
 * (`PartsList.tsx`, by id) or the picker's Add; its bore's dot is an inert mark (`flatEdits.holeGizmo.tsx`).
 *
 * A part the picker has just added is drawn ghosted (`useGhostDraw`) until it is placed (`partPicker.add.ts`).
 *
 * A model that is missing or fails to load is drawn as its box (the part's body or its mount's, the figures the seat
 * and the keep-out plan with), selectable as the model is, and the collisions bar names the part and the model's path
 * (`ModelLoadBoundary`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useGLTF } from '@react-three/drei';
import type { KeyNode } from '@/types/keyboardTypes';
import { getMcuGlbPath } from '@/data/partCatalog';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { usePartFitStore } from '@/stores/partFitStore';
import { isBoredPart, partNameOn, standsOnSurface } from '@/data/wallPartKinds';
import { selectedPartsOf } from '@/stores/keyboardStore/selectionActions';
import { partLayerShown } from '@/stores/keyboardStore/keyboardStore.visibilityActions';
import { partLayerOf } from '@/data/partCatalog.categories';
import { caseBuildStage, caseStageReaches, useGeometryStore } from '@/stores/geometryStore';
import { partDrawOf } from './KeyboardCanvas.partNode.gate';
import type { HalfTransform } from '../assemblyViewerTransforms';
import { useKeyPointerHandlers } from '../keyModels/keyModels.keyPointer';
import { useKeyPaletteTokens } from '../keyModels/keyModels.paletteTokens';
import { mountFileInSeated, partModelDrawnInMount, usePartSeatPose, drawnPartPose, encoderSocketSeatMm, keyDatumZ, usePcbEncoderPoses } from '../mountToWall';
import { SocketGLTF, SocketModelLoader } from '../keyModels/keyModels.socketLoader';
import { SwitchModelLoader, usePartMaterial } from '../keyModels/keyModels.switchLoader';
import { BoxFallback, ModelLoadBoundary, type BoxCorners } from '../keyModels/keyModels.loadBoundary';
import { useHighlightedScene, type ModelHighlight } from '../keyModels/keyModels.highlight';
import { pcbBodySeatMm } from '../keyModels/keyModels.rotaryParts';
import type { EncoderPose } from '@/components/viewport/mountToWall/mountToWall.mcuBayFit';
import { turnedBoxOf } from '@/data/wallParts';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import { useIsSculptedEngineHalf } from '../sculpted/sculptedShell/sculptedShell.halfEngine';
import { resolveRotaryFit } from '../keyModels/keyModels.rotarySockets';
import { faceplatePartBodyName } from '../mountToWall/mountToWall.faceplateBase';
import { memberUserData, partMemberTag, useGhostDraw } from '../SelectionGizmo/SelectionGizmo.ghost';
import type { ClearanceValidationReport } from '../validation/types';
import type { LykillRotaryFamily } from '@/types/lykillBoard.keyPart';

/** True when part `id` on `side` is in the selection now. */
const isPartInSelection = (id: string, side: string): boolean =>
  selectedPartsOf(useKeyboardStore.getState()).some((p) => p.id === id && p.side === side);

/** A part's node lights by its selection outline, never by its model's glow: only a collision glows it. */
const NO_GLOW: ModelHighlight = { isSelected: false, isColliding: false, isThinWeb: false };

/** A part's own GLB in the one part material (see the header). */
const GlbPartModel: React.FC<{ url: string; glow: ModelHighlight }> = ({ url, glow }) => {
  const { scene } = useGLTF(url);
  const cloned = useHighlightedScene(scene, usePartMaterial(), glow);
  return <primitive object={cloned} />;
};

/** One GLB of the node, loaded on demand; nothing while it loads, and when it fails `box` is drawn in its place (in the
 * frame the node's pose gives, whatever turn the GLB's own group `frame` adds) and the collisions bar names the part
 * and the model's path (`ModelLoadBoundary`). A `printed` one (the mount) wears the plate's material as the sockets and
 * the case do (`SocketGLTF`); the part itself the one part material. */
const GlbPart: React.FC<{
  url: string; partId: string; side: 'left' | 'right'; box: BoxCorners | null; frame?: THREE.Matrix4; printed?: boolean; glow?: ModelHighlight;
}> = ({ url, partId, side, box, frame, printed, glow = NO_GLOW }) => {
  const undoFrame = useMemo(() => (frame ? frame.clone().invert() : null), [frame]);
  return (
    <ModelLoadBoundary
      side={side}
      subject={`part ${partId}'s ${printed ? 'printed ' : ''}model ${url}`}
      fallback={() => {
        if (!box) return null;
        const drawn = <BoxFallback box={box} highlight={glow} />;
        return undoFrame ? <group matrixAutoUpdate={false} matrix={undoFrame}>{drawn}</group> : drawn;
      }}
    >
      {printed ? <SocketGLTF modelPath={url} /> : <GlbPartModel url={url} glow={glow} />}
    </ModelLoadBoundary>
  );
};

/**
 * THE HARDWARE STAGE: a part on a wall and its mount appear when the build reaches the Hardware stage (the header's
 * pills), after the walls: the Hardware stage asked for and the half's walls on screen. Never at the plate or the Walls stage.
 */
function useHardwareStageReached(side: 'left' | 'right'): boolean {
  const hardware = useGeometryStore((st) => caseBuildStage(st) === 'hardware');
  const wallsShown = useGeometryStore((st) => {
    const shown = side === 'right' ? st.caseShownRight : st.caseShownLeft;
    return shown !== null && caseStageReaches(shown.stage, 'walls');
  });
  return hardware && wallsShown;
}

const PartNode: React.FC<{ id: string; side: 'left' | 'right'; transform: HalfTransform; report: ClearanceValidationReport }> = ({ id, side, transform, report }) => {
  const seated = usePartSeatPose(id, side);
  // The part's model glows for the collisions that list its body (by the name the report lists it: `partBodiesOf`,
  // `faceplateBodiesOf`), red for a strike and amber for a part too near.
  const parts = useKeyboardStore((s) => s.parts);
  const bodyOfHalf = useBoardStore((s) => (s.activeBoard?.topology.bodies.includes(side) ? side : 'center'));
  const named = seated?.option ? partNameOn(parts, id, bodyOfHalf) : '';
  const bodyName = seated?.faceplate ? faceplatePartBodyName(named, seated.part) : named;
  const glow: ModelHighlight = {
    isSelected: false, isColliding: report.collidingKeyIds.has(bodyName), isClearanceDeficit: report.deficitKeyIds.has(bodyName), isThinWeb: false,
  };
  const box = seated?.box;
  // The pose drawn (`drawnPartPose`, the gizmo's pivot reads the same): its stop is the seated pose's own, taken only from
  // the build that answered the seat.
  const pose = useMemo(() => drawnPartPose(seated), [seated]);
  const selectPart = useKeyboardStore((s) => s.selectPart);
  const toggleSelectedPart = useKeyboardStore((s) => s.toggleSelectedPart);
  const layer = partLayerOf({ kind: seated?.part.kind ?? '', categories: seated?.option?.categories });
  const isBodyShown = useKeyboardStore((s) => partLayerShown(s, layer));
  const showPlate = useKeyboardStore((s) => s.showPlate);
  const showWalls = useKeyboardStore((s) => s.showWalls);
  const plateHoldsBodies = useGeometryStore((st) => (side === 'right' ? st.plateHoldsSocketBodiesRight : st.plateHoldsSocketBodiesLeft));
  const atHardware = useHardwareStageReached(side);
  const isSelected = useKeyboardStore((s) => selectedPartsOf(s).some((p) => p.id === id && p.side === side));
  const { selected: selectedColour } = useKeyPaletteTokens();
  const openEditMenu = useKeyboardStore((s) => s.openEditMenu);
  // A click selects the part and opens the Edit menu, as a key click does (its DOF card moves the seat).
  const pointer = useKeyPointerHandlers(`${id}-${side}`, side, (_key, isCtrl) => {
    if (isCtrl) toggleSelectedPart({ id, side });
    else selectPart({ id, side });
    openEditMenu();
  }, () => isPartInSelection(id, side), { id, kind: 'part', side });
  const option = seated?.option;
  const kind = seated?.part.kind;
  const components = seated?.part.components ?? 'up';
  // Fit to Mount's session figures for this part's board in its mount, over the folder's (`partFitStore.ts`).
  const fitSeat = usePartFitStore((s) => s.fitSeats[id]);
  // Face down turns the part over on its seat (`partModelDrawnInMount`). A PCB part: its model into its PCB frame (its pose turns it as it stands).
  const pcbModel = seated?.pcb?.toPcb ?? null;
  const inMount = useMemo(() => {
    if (pcbModel) return pcbModel;
    if (!option) return new THREE.Matrix4();
    return partModelDrawnInMount(option, components, fitSeat);
  }, [pcbModel, option, components, fitSeat]);
  const mountTurn = useMemo(() => (option ? mountFileInSeated(option) : new THREE.Matrix4()), [option]);
  // The selection's mark: the seated box's edges in the key selection's token, as a key lights when selected.
  const outline = useMemo(() => {
    if (!box) return null;
    const size = new THREE.Vector3(box.max[0] - box.min[0], box.max[1] - box.min[1], box.max[2] - box.min[2]);
    const centre = new THREE.Vector3((box.min[0] + box.max[0]) / 2, (box.min[1] + box.max[1]) / 2, (box.min[2] + box.max[2]) / 2);
    return { edges: new THREE.EdgesGeometry(new THREE.BoxGeometry(size.x, size.y, size.z)), centre };
  }, [box]);
  // A part in the faceplate is a socket of the plate: drawn at every stage, its socket with the plate (and not where the
  // full plate already holds it), the part itself with its chip. A standing part has no seat before the Hardware
  // stage (its engine resolves none until the base is built), so `usePartSeatPose` answers null and nothing is drawn.
  const inPlate = !!seated?.faceplate;
  // A part the picker has just added stands ghosted until it is placed (`partPicker.add.ts`).
  const nodeRef = useRef<THREE.Group>(null);
  useGhostDraw(nodeRef, useKeyboardStore((s) => s.ghostPart?.id === id));
  if (!seated || !pose || !option || !(inPlate || atHardware)) return null;
  // A part on a PCB board's PCB (an MCU included) stands on it with no mount.
  const mount = seated.pcb ? null : option.mount;
  // The part's own GLB; an MCU with no mount: the registry's (the Pro Micro's where the option has none).
  const partGlb = mount || kind !== 'mcu' ? option.glbPath : getMcuGlbPath(option.value);
  // The boxes a missing model is drawn as, in the seated frame: the mount's (the seat box), and the part's body (behind
  // a mount's end face its folder's declared body; with no mount, the seat box is the part's own outline).
  const partBody = mount ? turnedBoxOf(mount.bodyBoxMm, mount) : seated.box;
  // A part that stands on its surface (a battery holder, `mountToWall.faceplateBase.ts`) is not printed: its mount is
  // its own body, drawn as a part's (the Parts chip, its glow), never as the plate's socket.
  const standing = standsOnSurface(seated.part);
  // A bored part (a heat insert) is a hole the case cuts, not a body: nothing of it is drawn, its model included; its
  // selection mark and its dot (`flatEdits.holeGizmo.tsx`) are all that shows.
  const bored = isBoredPart(seated.part);
  const draw = partDrawOf({ inPlate, atHardware, chipShown: isBodyShown, standing, bored, showPlate, plateHoldsBodies, showWalls });
  return (
    <group position={transform.position} rotation={transform.rotation} scale={transform.scale}>
      <group ref={nodeRef} matrixAutoUpdate={false} matrix={pose} userData={memberUserData(partMemberTag(id, side))} {...pointer}>
        {mount && draw.mount && (
          <group matrixAutoUpdate={false} matrix={mountTurn}>
            <GlbPart url={mount.glbPath} partId={id} side={side} box={seated.box} frame={mountTurn} printed />
          </group>
        )}
        {mount && draw.standingMount && (
          <group matrixAutoUpdate={false} matrix={mountTurn}>
            <GlbPart url={mount.glbPath} partId={id} side={side} box={seated.box} frame={mountTurn} glow={glow} />
          </group>
        )}
        {partGlb && draw.body && (
          <group matrixAutoUpdate={false} matrix={inMount}>
            <GlbPart url={partGlb} partId={id} side={side} box={partBody} frame={inMount} glow={glow} />
          </group>
        )}
        {mount?.capGlbPath && draw.cap && (
          <group matrixAutoUpdate={false} matrix={mountTurn}>
            <GlbPart url={mount.capGlbPath} partId={id} side={side} box={seated.box} frame={mountTurn} printed />
          </group>
        )}
        {isSelected && outline && (
          <lineSegments geometry={outline.edges} position={outline.centre} raycast={() => null}>
            <lineBasicMaterial color={selectedColour} depthTest={false} transparent />
          </lineSegments>
        )}
      </group>
    </group>
  );
};

/** A PCB board's encoders at each record that carries one, at the record's place and turn: the PCB socket as the plate's
 * socket, its bottom face 1 mm over the PCB (the plate's toggle; hidden where the plate already holds the socket body),
 * and the part itself standing in it at its seat, as a rotary key's part does (the Parts toggle; it is not plate). */
const PcbEncoders: React.FC<{ side: 'left' | 'right'; transform: HalfTransform; keys: readonly KeyNode[] }> = ({ side, transform, keys }) => {
  const poses = usePcbEncoderPoses(side);
  const showPlate = useKeyboardStore((s) => s.showPlate);
  // The encoder is a part: the Parts chip hides its body.
  const showParts = useKeyboardStore((s) => s.showParts);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const switchType = useKeyboardStore((s) => s.switchType);
  const sculpted = useIsSculptedEngineHalf(side);
  if ((!showPlate && !showParts) || poses.length === 0) return null;
  // The datum a rotary key stands on: its node's z, lifted by the board switch's PCB-stack offset on a PCB board.
  const pcbMode = useStandardPcb && !sculpted;
  const datumZ = keyDatumZ(keys);
  const z = datumZ + (pcbMode ? switchGeometrySpecOf(switchType).glbModelOriginOffsetZMm : 0);
  // The part's z in its socket's group. In PCB mode it stands on the PCB, as a switch's body does (the datum is the PCB's
  // top): its body's underside on it, whichever socket holds it; else at the seat its socket gives it.
  // The socket's origin in that group: its seat over the datum, less the group's own lift.
  const socketZ = (pose: EncoderPose): number => encoderSocketSeatMm(pose) - (z - datumZ);
  const bodyZ = (pose: EncoderPose): number => {
    const onPcb = pcbMode ? pcbBodySeatMm(pose.part as LykillRotaryFamily) : null;
    return onPcb !== null ? datumZ + onPcb - z : resolveRotaryFit({ part: pose.part as KeyNode['part'], socket: pose.socket.id }).seatAbovePlateTopMm + socketZ(pose);
  };
  return (
    <group position={transform.position} rotation={transform.rotation} scale={transform.scale}>
      {poses.map((pose) => (
        <group key={pose.record.id} position={[pose.x, pose.y, z]} rotation={[0, 0, pose.rotationRad]}>
          {showPlate && (
            <group position={[0, 0, socketZ(pose)]}>
              <SocketModelLoader socketVariant={pose.socket.id} switchType="encoder" modelPath={pose.socket.path} side={side} />
            </group>
          )}
          {showParts && (
            <group position={[0, 0, bodyZ(pose)]}>
              <SwitchModelLoader switchType="encoder" encoderFamily={pose.part} side={side} />
            </group>
          )}
        </group>
      ))}
    </group>
  );
};

export interface KeyboardCanvasPartNodesProps {
  leftTransform: HalfTransform;
  rightTransform: HalfTransform;
  showLeft: boolean;
  showRight: boolean;
  leftNodes: readonly KeyNode[];
  rightNodes: readonly KeyNode[];
  /** The collisions bar's report: a part whose body it lists glows. */
  report: ClearanceValidationReport;
}

/** The part nodes of each half shown: one per instance of the board's list, a PCB board's MCU and its encoder sockets. */
export const KeyboardCanvasPartNodes: React.FC<KeyboardCanvasPartNodesProps> = ({ leftTransform, rightTransform, showLeft, showRight, leftNodes, rightNodes, report }) => {
  const parts = useKeyboardStore((s) => s.parts);
  return (
    <>
      {parts.map((part) => (
        <React.Fragment key={part.id}>
          {showLeft && <PartNode id={part.id} side="left" transform={leftTransform} report={report} />}
          {showRight && <PartNode id={part.id} side="right" transform={rightTransform} report={report} />}
        </React.Fragment>
      ))}
      {showLeft && <PcbEncoders side="left" transform={leftTransform} keys={leftNodes} />}
      {showRight && <PcbEncoders side="right" transform={rightTransform} keys={rightNodes} />}
    </>
  );
};
