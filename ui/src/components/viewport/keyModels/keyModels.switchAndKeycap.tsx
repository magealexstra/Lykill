/**
 * A key as the viewport draws it: its switch and socket models, its keycap model and legends, in the key's own
 * frame (`keyNode.position` and `.rotation`). Also the two keys that are not a switch and a cap: the
 * procedural cluster's trackball marker (a label, no model) and a rotary encoder (its own switch-model, no cap).
 *
 * The models come from `keyModels.switchLoader.tsx`, `keyModels.socketLoader.tsx` and
 * `keyModels.keycapLoader.tsx` (real GLBs under `assets/peripherals/`); the state colouring is
 * `keyModels.capState.ts`, the keycap row heights `keyModels.keycapRows.ts`, the pointer handlers
 * `keyModels.keyPointer.ts`.
 *
 * Strictly zero emojis.
 */

import React from 'react';
import { Text } from '@react-three/drei';
import { SwitchType, useKeyboardStore } from '@/stores/keyboardStore';
import { selectIsPcbRendered } from '@/stores/keyboardStore/keyboardStore.pcbMode';
import { useBoardStore } from '@/stores/boardStore';
import { isPcbTierBoard } from '@/data/boardLoader';
import { pcbSpacingStandardOf } from '@/data/boardSwitchStandard';
import { useIsSculptedEngineHalf } from '../sculpted/sculptedShell/sculptedShell.halfEngine';
import { KeyNode } from '@/types/keyboardTypes';
import { switchGeometrySpecOf, resolveEffectiveLedOrientation, resolveKeycapSkirtDatumZ } from '@/data/switchGeometry';
import { switchPitchMm } from '@/data/keyPitch';
import { KeycapModelLoader } from './keyModels.keycapLoader';
import { SwitchModelLoader } from './keyModels.switchLoader';
import { SocketModelLoader } from './keyModels.socketLoader';
import { useKeyPaletteTokens } from './keyModels.paletteTokens';
import { getRowIndexFromKeyNode, getKeycapRowSpec } from './keyModels.keycapRows';
import { isAssignPainted, resolveKeyCapAppearance } from './keyModels.capState';
import { useKeyPointerHandlers } from './keyModels.keyPointer';
import { keyMemberTag, memberUserData } from '../SelectionGizmo/SelectionGizmo.ghost';
import { isKeyInSelection } from '../SelectionGizmo/SelectionGizmo.directDrag';
import { startBoardModelPreloads } from './keyModels.boardPreload';
import { isKnownKeycapProfile, keySwitchSeatMm, resolveKeyPart } from './keyModels.keyPart';
import { capUprightTurnRad } from './keyModels.capUpright';
import { useShownKeyLegends } from '../keyLegendResolver';
import { LEGEND_FONT_URL } from './keyModels.legendFont';
import { useDrawableLegend } from './keyModels.legendCoverage';
import { useAssignKeyRole } from '@/stores/assignStore.edits';

// Nothing is preloaded at start; the open board's models are (`keyModels.boardPreload.ts`).
const stopBoardModelPreloads = startBoardModelPreloads();
import.meta.hot?.dispose(stopBoardModelPreloads);

/** With a sub-legend on the cap, the main legend rises this far and the sub-legend sits this far under the line (mm). */
const SUB_LEGEND_LIFT_MM = 0.9;
const SUB_LEGEND_DROP_MM = 1.9;
/** With a shifted character on the cap, it stands this far above the line and the main legend this far under it (mm). */
const SHIFTED_LEGEND_LIFT_MM = 1.5;
const SHIFTED_MAIN_DROP_MM = 1.3;

interface RealisticSwitchAndKeycapProps {
  keyNode: KeyNode;
  switchType: SwitchType;
  isSelected: boolean;
  isSecondarySelected: boolean;
  isColliding: boolean;
  isClearanceDeficit: boolean;
  isThinWeb: boolean;
  /** A body of the hovered accepted caution: its cap's faint mark (`KeyCapState.isAcceptedMark`). */
  isAcceptedMark?: boolean;
  showKeycaps: boolean;
  showSwitches: boolean;
  onSelect: (keyId: string, isCtrl?: boolean) => void;
}

export const RealisticSwitchAndKeycap: React.FC<RealisticSwitchAndKeycapProps> = ({
  keyNode,
  switchType: boardSwitchType,
  isSelected,
  isSecondarySelected,
  isColliding,
  isClearanceDeficit,
  isThinWeb,
  isAcceptedMark = false,
  showKeycaps,
  showSwitches,
  onSelect,
}) => {
  // Every cap-body/emissive/legend colour below is a named token resolved from `tokens.css`, never a
  // raw literal -- see `keyModels.paletteTokens.ts`.
  const tokens = useKeyPaletteTokens();
  const pointerHandlers = useKeyPointerHandlers(
    keyNode.keyId, keyNode.side, onSelect, () => isKeyInSelection(keyNode.keyId),
    { id: keyNode.keyId, kind: keyNode.isThumb ? 'thumb' : 'key', side: keyNode.side },
  );
  // While the Assign panel shows, the key shows its role in the assignment.
  const assignRole = useAssignKeyRole(keyNode.keyId);
  const defaultKeycapProfile = useKeyboardStore((s) => s.defaultKeycapProfile);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const boardSocketVariant = useKeyboardStore((s) => s.socketVariant);
  const ledOrientation = useKeyboardStore((s) => s.ledOrientation) || 'auto_hand';
  const isPcbRendered = useKeyboardStore(selectIsPcbRendered);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const showPlate = useKeyboardStore((s) => s.showPlate);
  // A rotary part is a part body, not a switch: the HUD's Parts chip hides it.
  const showParts = useKeyboardStore((s) => s.showParts);
  // The legends on the cap: the keymap's key, a tap-hold's tap large and its hold small under it.
  const legends = useShownKeyLegends(keyNode.keyId, keyNode.label);
  // Every legend is handed to the renderer as the legend font can draw it (`keyModels.legendCoverage.ts`).
  const drawable = useDrawableLegend();

  // The key's own part, socket and cap; a key naming no part takes the board's.
  const pcbSpacing = pcbSpacingStandardOf(activeBoard, isPcbRendered && isPcbTierBoard(activeBoard?.id));
  const keyPart = resolveKeyPart(keyNode, { switchType: boardSwitchType, socketVariant: boardSocketVariant, keycapProfile: defaultKeycapProfile, pcbSpacing });
  const switchType = keyPart.kind === 'switch' ? keyPart.switchType : boardSwitchType;
  const socketVariant = keyPart.kind === 'switch' ? keyPart.socketVariant : boardSocketVariant;
  const keycapProfile = keyPart.kind === 'switch' ? keyPart.keycapProfile : defaultKeycapProfile;
  const switchSpec = switchGeometrySpecOf(switchType);
  const isChoc = switchSpec.family === 'ChocV2' || switchSpec.family === 'ChocV1';
  const widthFactor = keyNode.unitWidth;

  // A key can be taller than it is wide (e.g. dactyl-manuform's
  // 1.5u upper thumb keys -- KLE's `h`, never `w`). No height-specific
  // keycap GLBs exist, only width-elongated ones (`resolveKeycapModelPath`
  // picks '1'/'1.25'/'1.5'/'2' by width). A width-N cap rotated 90 degrees
  // about its own local Z is the same physical shape elongated the other
  // way, so: pick the GLB by whichever dimension is larger, and add the extra
  // local rotation only when height is what's elongated. This is independent
  // of -- and applied on top of (innermost, so it composes correctly) -- the
  // key's own authored `rotationDeg` already applied at the outer group below.
  const { unitHeight } = keyNode;
  const isHeightElongated = unitHeight > widthFactor;
  const keycapAspect = isHeightElongated ? unitHeight : widthFactor;
  const keycapExtraRotationZ = isHeightElongated ? Math.PI / 2 : 0;
  const capPitch = switchPitchMm(switchType);

  // The LED side the switch and its socket are drawn for. A PCB rendered as the PCB: the footprint's own pin
  // side (the switch's recorded `pinsLed`); anywhere else the LED rule.
  const socketLed = resolveEffectiveLedOrientation(keyNode.side, ledOrientation, isPcbRendered ? keyNode.pinsLed : undefined);

  // The switch's datum (Z 0) is the plate seating flange. In PCB mode keyNode.position[2] is
  // the PCB's top surface, so the switch and socket are lifted by glbModelOriginOffsetZMm to stand the
  // housing on the PCB. A sculpted-engine board has no PCB (a welled half too): its shell's sockets sit
  // at datum 0 whatever the PCB flag says (`SCULPTED_SOCKET_DATUM_Z`), and the switch and socket drawn here
  // with it; its board height is already in the node's position.
  const isSculpted = useIsSculptedEngineHalf(keyNode.side);
  const pcbLift = useStandardPcb && !isSculpted;
  const switchZOffset = pcbLift ? switchSpec.glbModelOriginOffsetZMm : 0.0;
  // A rotary key holds its part at the seat its socket gives it, raised from the plate's top
  // (`switchZOffset`); on a sculpted board too, where its socket is drawn whole over its placeholder.
  const encoderSeatZ = keyPart.kind === 'rotary' ? switchZOffset + keyPart.seatAbovePlateTopMm : 0;

  // The cap group's Z offset is the keycap's SKIRT-BOTTOM height above the node origin, resolved by
  // the one function shared with the clearance solves (`resolveKeycapSkirtDatumZ`, `switchGeometry.ts`)
  // so the render and the clearance geometry cannot drift apart.
  const stemZOffset = resolveKeycapSkirtDatumZ(switchType, pcbLift);

  // The cap's row spec; none for a profile that is not the app's, whose key wears no cap (`capRefusal`), and whose
  // argument popover stands at the stem.
  const rowIndex = getRowIndexFromKeyNode(keyNode);
  const capRow = isKnownKeycapProfile(keycapProfile) ? getKeycapRowSpec(keycapProfile, rowIndex) : null;

  // The key's group carries its member tag, which the ghost move copies it by (`SelectionGizmo.ghost.ts`).
  const groupProps = {
    position: keyNode.position, rotation: keyNode.rotation, userData: memberUserData(keyMemberTag(keyNode.keyId)), ...pointerHandlers,
  };

  // A SOCKET IS PLATE. The key's socket model is drawn by the plate layer: with the plate's toggle (Face,
  // `showPlate`), in the plate's material (`SocketModelLoader`), in the key's frame at the switch's offset less the
  // socket's seat (`keySwitchSeatMm`: the switch's base that far over the socket's top face, as the plate's sockets
  // stand, `computeSocketCriticalPoints`), but in a group of its own with no pointer handlers (no handle) and no
  // highlight; the Switches toggle never touches it.
  const socketZOffset = switchZOffset - keySwitchSeatMm(keyPart);
  const socketModel = (loader: React.ReactNode) => showPlate && (
    <group position={keyNode.position} rotation={keyNode.rotation}>
      <group position={[0, 0, socketZOffset]}>{loader}</group>
    </group>
  );

  // 1. The procedural cluster's trackball key: a label only (no trackball model ships).
  if (keyNode.isTrackball) {
    return (
      <group {...groupProps}>
        <Text
          scale={[1, 1, 1]}
          position={[0, 0, 26.0]}
          font={LEGEND_FONT_URL}
          fontSize={2.4}
          color={tokens.legend}
          anchorX="center"
          anchorY="middle"
          fontWeight="bold"
        >
          {drawable(keyNode.label)}
        </Text>
      </group>
    );
  }

  // 1b. Rotary part: a key whose part is a rotary part (`resolveKeyPart`: the
  // board file's `part`, or the app's choice) carries no key: no
  // keycap. Draws the part at its socket's seat. On a flat board the socket is the plate's
  // (`useEnclosureGeometries.keySockets.ts`) and its GLB is drawn at the plate's top until the plate holds the
  // bodies, as every switch key's socket is (`SocketModelLoader`: over a slab the models are the plate's sockets); on a
  // sculpted board it is drawn whole over its placeholder, as a switch key's is.
  // The part shows with the switches (the Switches toggle); its socket is plate and shows with the plate
  // (`socketModel`, below); an encoder cap would show with the keycaps.
  if (keyPart.kind === 'rotary') {
    return (
      <>
        {socketModel(
          <SocketModelLoader
            socketVariant={keyPart.socket.id}
            switchType="encoder"
            modelPath={keyPart.socket.path}
            side={keyNode.side}
          />
        )}
        {showParts && (
          <group {...groupProps}>
            <group position={[0, 0, encoderSeatZ]}>
              <SwitchModelLoader
                switchType="encoder"
                encoderFamily={keyPart.family}
                side={keyNode.side}
                isSelected={isSelected || isAssignPainted(assignRole)}
                isColliding={isColliding}
                isThinWeb={isThinWeb}
              />
            </group>
          </group>
        )}
      </>
    );
  }

  // 2. Standard keycap and switch: the cap's body, glow and legend colours for the key's state.
  const { bodyColor, emissiveColor, emissiveIntensity, legendColor } = resolveKeyCapAppearance({
    assignRole,
    isSelected,
    isSecondarySelected,
    isColliding,
    isClearanceDeficit,
    isThinWeb,
    isAcceptedMark,
    isThumb: Boolean(keyNode.isThumb),
  }, tokens);

  return (
    <>
    {/* 0. The socket: plate, with the plate's toggle (`socketModel`), at the switch's offset less its seat. */}
    {socketModel(
      <SocketModelLoader
        socketVariant={socketVariant}
        switchType={switchType}
        side={keyNode.side}
        ledOrientation={socketLed}
      />
    )}
    <group {...groupProps}>
      {/* 1. The switch, in the key's own frame at the switch's offset, with the Switches toggle.
          Z 0 is the plate seating flange's underside for the switch and the collar's top face for the
          socket, so the flange stands on the socket, the socket's seat over it (inset in the MX inset's
          recess). `SwitchModelLoader` places a model not drawn that
          way (the MX model's flange 0.27 mm low) and turns a model whose pins are drawn for the
          other LED side (the Choc model) to meet the socket drawn beside it. */}
      {showSwitches && (
        <group position={[0, 0, switchZOffset]}>
          <SwitchModelLoader
            switchType={switchType}
            side={keyNode.side}
            isSelected={isSelected}
            isColliding={isColliding}
            isThinWeb={isThinWeb}
            socketLed={socketLed}
          />
        </group>
      )}

      {/* 2. The keycap model, mounted on the switch stem, upright to the board (`capUprightTurnRad`); the legends
          are printed on it and turn with it. */}
      {showKeycaps && keyPart.capRefusal === null && capRow && (
        <group position={[0, 0, stemZOffset]} rotation={[0, 0, capUprightTurnRad(keyNode.rotation)]}>
          {/* The extra rotation lives on its own inner group so it
              never rotates the legend Text sibling below -- only the mesh,
              whose GLB was authored elongated along local X (width), needs
              turning to read as elongated along Y (height) instead. */}
          <group rotation={[0, 0, keycapExtraRotationZ]}>
            <KeycapModelLoader
              side={keyNode.side}
              profile={keycapProfile}
              row={rowIndex}
              aspect={keycapAspect}
              pitchMm={isHeightElongated ? capPitch.y : capPitch.x}
              color={bodyColor}
              emissiveColor={emissiveColor}
              emissiveIntensity={emissiveIntensity}
            />
          </group>

          {/* The main legend, raised to leave room for the sub-legend under it when the key has one, and lowered under the
              shifted character when the key has two. */}
          <Text
            scale={[1, 1, 1]}
            position={[0, (legends.sub === null ? 0 : SUB_LEGEND_LIFT_MM) -(legends.shifted === null ? 0 : SHIFTED_MAIN_DROP_MM), capRow.height + 0.15]}
            rotation={[capRow.dishPitchRad, 0, 0]}
            font={LEGEND_FONT_URL}
            fontSize={isChoc ? 2.8 : 2.5}
            color={legendColor}
            anchorX="center"
            anchorY="middle"
            fontWeight="bold"
            renderOrder={10}
          >
            {drawable(legends.main)}
          </Text>
          {/* The shifted character of a key with two, above the main legend as a keycap prints it. */}
          {legends.shifted !== null && (
            <Text
              scale={[1, 1, 1]}
              position={[0, SHIFTED_LEGEND_LIFT_MM, capRow.height + 0.15]}
              rotation={[capRow.dishPitchRad, 0, 0]}
              font={LEGEND_FONT_URL}
              fontSize={isChoc ? 2.8 : 2.5}
              color={legendColor}
              anchorX="center"
              anchorY="middle"
              fontWeight="bold"
              renderOrder={10}
            >
              {drawable(legends.shifted)}
            </Text>
          )}
          {/* The sub-legend: a tap-hold's hold (a layer number, a modifier), small under the tap key. */}
          {legends.sub !== null && (
            <Text
              scale={[1, 1, 1]}
              position={[0, -SUB_LEGEND_DROP_MM, capRow.height + 0.15]}
              rotation={[capRow.dishPitchRad, 0, 0]}
              font={LEGEND_FONT_URL}
              fontSize={isChoc ? 1.5 : 1.35}
              color={legendColor}
              anchorX="center"
              anchorY="middle"
              renderOrder={10}
            >
              {drawable(legends.sub)}
            </Text>
          )}
        </group>
      )}
    </group>
    </>
  );
};
