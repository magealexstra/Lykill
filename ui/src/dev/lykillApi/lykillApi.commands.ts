/**
 * lykillApi.commands.ts -- the command table: each name bound to the store action the UI's own
 * control calls, nothing more. A command checks its arguments, makes that call, and answers the settings after it;
 * an unknown name or a bad argument answers `{ error }` and runs nothing. No raw `setState`, no eval, no file write.
 *
 *   setHand small|medium|large         setHandSizePreset (the hand presets' buttons)
 *   skra <id>                          pickSkra (the profile pick: a preset or a saved skra)
 *   setTent <deg>                      updateParams({ ergonomicsTentingDeg }) (the Tenting card's Tent, its range)
 *   setTilt <deg>                      updateParams({ ergonomicsTiltDeg }) (the Tenting card's Tilt, its range)
 *   setStrike                          answers an error saying it is gone: a board has one thumb setup
 *   loadBoard <id> [flat|welled]       a board opened as its Matrix level opens it (`lykillApi.boardOpen.ts`): a PCB
 *                                      board alone, a layout board with its level
 *   selectKeys <id...>                 setSelectedKey on the first, toggleSelectedKey on each other (click, then
 *                                      shift-click); no ids clears the selection
 *   nudge <dx> <dy> <dz>               translateSelection([dx, dy, dz]) (the Edit menu's nudge buttons), mm, each -10 to
 *                                      10, on the selection (keys, parts or a mix), read in the store's nudge frame as
 *                                      the card reads it; with nothing selected it answers an error
 *   frame world|board|part             setNudgeFrame (the nudge card's frame pills)
 *   pivot group|each                   setSelectionPivot (the Group / Each pill)
 *   scope key|column|row|layer         setSelectionScope (the Edit menu's scope buttons)
 *   addKey <dx> <dy> [anchor]          the viewport's plus handle for that direction (`performSelectionAdd`): the anchor
 *                                      key (the selected one when none is named) is selected, and the plus the overlay
 *                                      offers there is performed, the twin under Both as the plus does; dx > 0 inboard,
 *                                      dy > 0 above (only the signs count); a direction the viewport offers no plus in
 *                                      answers an error
 *   lit                                the keys the viewport draws selected and secondary, by the scene's own
 *                                      highlight rule over the shown nodes, with the selection fields they read
 *   sendPose [trace]                   posts the `[ POSE ]` entry's text (`poseTextNow`); `trace` adds every
 *                                      switch's stage lines under its row
 *   sendLog                            posts the `[ LOG ]` tab's text, every level (`logTextOf` on `useLogStore`)
 *   buildLog [left|right] [text...]    a sculpted half's build log as its shell on screen was built (the joins, the
 *                                      join lean, the walls, the hardware), only the lines holding `text` when given
 *                                      (`lykillApi.buildLog.ts`); a read
 *   saveWelled                         the header's Save (`saveBoardFile`): the loaded board's finger assignment,
 *                                      welled block (seats, thumb shapes), the active hand's set and the keys added into
 *                                      its own file (a deleted key stays in it); a refusal is named in the collisions
 *                                      bar; the studio keeps what it shows
 *   saveBoardAs <id> [left|right|both] Save As, the promote (the cluster as shown made the board's own): saved as a
 *                                      copy, a new layout board under `id` (lowercase, digits, hyphens) in the source's
 *                                      category, the source board left as it is; under the board's own id it rewrites
 *                                      the original (the halves choice is a copy's alone)
 *   state                              the settings below
 *   setLayout <language> [arrangement] setKeymapLayout (the keymap overlay's two dropdowns: the language id, then one
 *                                      of its arrangements; none reads the keymap as the language alone)
 *   board                              the board store: the id picked, the file loaded (or null), the files held, the
 *                                      viewport's last load error
 *   addPart <kind:type> <halves> [body] the picker's Add: a picker part (its id, `kind:type`, the catalog folder's kind
 *                                      and part id, e.g. `trrs:trrs_breakout_sparkfun`, `pcbEncoder:ec11_rotary`) on
 *                                      left, right or both, on the wall (default) or the faceplate, at its default
 *                                      mount; a PCB encoder is the project's one encoder pick, as the picker writes
 *                                      it; answers as `parts`
 *   engine flat|ergonomic              the open layout board stood on Matrix's Flat or Welled level
 *                                      (`lykillApi.boardOpen.ts`); a PCB board, or a board the level does not list,
 *                                      answers an error
 *   handPose on|off                    updateParams({ flatHandPose }) (the Flat level's Hand Pose switch: whether the
 *                                      hand poses a flat board at all)
 *   halves left|right|both            setBoardHalves (the header's halves selector)
 *   view 3d|thickness                  setViewportMode (the header's viewport mode)
 *   flatOnly on|off                    the open board's Flat only mark, which the Save and Save As dialogs' checkbox
 *                                      starts at (`saveWelled` writes it as it stands); answers the board id and the mark
 *   zones left|right                   every mark of one half, clean and dirty (`pcbZonesOf`): each mark's id, kind
 *                                      (a footprint, or a mounting hole: one mark of its holes), face and faces, place,
 *                                      size, mark, name, whether clean, built state, a mounting hole's holes and the
 *                                      count of its items; null zones on a board with no njosn
 *   markup on|off, showClean on|off, face front|back, pickMark <id> [side] [add], pickItem <id> [side] [add],
 *   nameMark <id> [name...], marks [side]   the markup tool's (`lykillApi.markup.ts`): toggleMarkup,
 *                                      setMarkupShowClean, setMarkupFace, selectZone / togglePcbMember (a click, a
 *                                      Ctrl-click on a mark), selectPcbItem / togglePcbMember (on an item), setMarkName,
 *                                      and the read of a half's marks with their use, the selection and the named pads
 *   showPads, pickPad, makeMark [face:front|face:back] [name...], addToMark, removeFromMark, unmakeMark, flipMark,
 *   mirrorMark, assignUse <use|none> [id [side]], markUnused, namePad <padId> [name...], mirrorPad, assignMarkPart,
 *   projectSave, projectLoad   the marks made from pads (`lykillApi.marks.ts`): selectPcbItems (the box drag),
 *                                      makeMark(name, face), addToMark, removeFromMark, unmakeMark, flipMark,
 *                                      mirrorMark (answers the twin's id), assignMark (the Assign drop-down; markUnused is its
 *                                      Unused), setPadName, mirrorPadName, the picker's Add under `footprintRefusal`;
 *                                      a refusal of the store action (`markUseRefusal`, `takeRefusal`) answers `{ error }`.
 *                                      (`assign` is the Assign panel above, not the use.)
 *   tab <id>                           the studio tab shown (matrix, craft, plate, case, baseplate, production); the Edit
 *                                      menu, when open, closes; matrix closes an open craft, as its tap does
 *   (every `craft ...` command below is in `lykillApi.craftPlacing.ts`, and `feet` and `foot ...` in `lykillApi.feet.ts`)
 *   craft <level>                      the Craft tab's drill-down: top, panel or box as its button or crumb
 *                                      (`enterCraftLevel`)
 *   craft open <id>                    the picker's choice: the Craft tab shown and craft `id` opened as the kind its
 *                                      file is listed under (`openCraft`); a file listed with no kind opens as the
 *                                      level's (panel or box) and is refused in the collisions bar; the settings carry
 *                                      `craft` (the level, the open craft's id, kind and refusal, the box's view, the size,
 *                                      corner radius and hole count, the built panel's triangles and the bar's lines)
 *   craft hardware on|off              the header's Hardware pill on a box: the craft's stage, whether its corner blocks and
 *                                      baseplate exist (`setStage`; the plate alone when a craft opens)
 *   craft importDxf <path>             the Plate tab's Import DXF on the open Panel (`importCraftDxf`), the drawing read
 *                                      from the absolute path of a file under the project root, served by the dev server;
 *                                      a refusal is named in the collisions bar (the settings' `craft` carries the lines)
 *   craft select <panel>               a tap on the open craft's panel (top, front, back, left, right; a Panel's is top):
 *                                      chosen, no part selected, the Edit menu opened (`choosePanel`, `openEditMenu`)
 *   craft addPart <kind:type> [socket] the picker's Add on the chosen panel: the catalog part (one a faceplate takes)
 *                                      at the panel's centre, unturned, in `socket` where given, and selected
 *   craft movePart <x> <y> <yaw>       the selected part at x, y (mm) and yaw (degrees) on its panel's plane, as the
 *                                      gizmo writes it; the settings' `craft` carries the
 *                                      chosen panel, the selected part and its place, and whether undo and redo act
 *   craft corner <panel|none> [end|second]  the picker's face selector on the selected part (one whose mount has a
 *                                      second face): seated in the corner its panel makes with `panel` (none: in no
 *                                      corner), its end face (default) or its second face flush in its panel, held at
 *                                      its corner; a corner part's movePart keeps its x and yaw and takes its y
 *   removeKeys <id...>                 removeScopeMembers on the ids (the viewport's delete): each switch, the file's or
 *                                      an added one, is marked deleted, its definition kept; answers how many went
 *   adds                               the add sprites the overlay would draw for the selection now, and every
 *                                      direction's verdict with why it is refused (`addsNow`)
 *   ghosts show|hide|read              the Edit menu's Show Removed Switches (`showRemovedGhosts`), the view ended
 *                                      (`hideRemovedGhosts`), or read: shown, the picked ghost, the removed ids and each
 *                                      ghost's place (`ghostsNow`)
 *   pickGhost <id>                     `selectGhost`: a click on a ghost, so its add shows over it
 *   restoreKey <id>                    `restoreRemovedSwitch`: the ghost's add pressed, the removed default switch back
 *                                      outside the undo history; an error when the id is not removed
 *   keyAt <id...>                      each key's half and place in the half frame as the viewport draws it now, null
 *                                      for a key not drawn
 *   edit open|close                    the Edit menu in the left panel with no tab lit (`openEditMenu`, what a
 *                                      selection and the edit bar's button call), or closed (`closeEditMenu`); the
 *                                      settings carry `editMenuOpen`
 *   assign open|close                  the Assign panel in the Edit menu's place, opening the menu if it is closed
 *                                      (`openAssign`; the keymap window is the Keymap button's own and stays shut), or
 *                                      dropped back to the menu (`closeAssign`); the settings carry `assignOpen`
 *   matrix <level>                     Matrix's drill-down: top, pcb, custom, flat or welled as its button or crumb
 *                                      (`enterMatrixLevel`: a board level sets its mode and, when the open board is not
 *                                      in its list, opens its entry board); board or thumb as the Board / Thumb swap
 *                                      on the Flat and Welled levels (`setMatrixLevelTab`); the settings carry the
 *                                      level and the view
 *   keymap                             the open board's keymap: its language, arrangement and bindings, with each cap's
 *                                      legend as the viewport prints it
 *   socket <id>                        the picker's board-wide socket write (`updateParams`): a catalog socket
 *                                      id the board's standard takes, else an error, as the strip never offers one
 *   undo                               the header's Undo (the open craft's file while a craft is open)
 *   resetBoard                         the header's Reset Board, confirm skipped: the open board's edits dropped, its
 *                                      settings kept, the undo and redo stacks cleared (an error while no board is loaded)
 *   camera                            the camera's position and the point it orbits, mm, world frame
 *   preset top|front|side|perspective  the view selector's preset pressed
 *   zoom in|out|home|state             the pad's zoom buttons (a tap each; home is the real size), then the zoom and
 *                                      the pane's boxes
 *   pane [studio|viewport]             the phone's shown pane (the pad's centre button); none reads it
 *   param <field> [<value>]            `updateParams({ [field]: value })` on one project field of the keyboard store; the field alone reads it
 *                                      (`isProjectField`: a whole field, or a per-board map such as `partSeatsByBoard`
 *                                      or `keymapEditsByBoard`, given whole), the value as JSON (a number, true, false,
 *                                      a quoted string or an object): the card's own control, the store's own floors
 *                                      and clamps over it
 *   bar                                the collisions bar's lines as the validation left them, and `boardWarnings`,
 *                                      the bar's lines beside them (a load error, a half with no keymap) (the geometry store's
 *                                      report): each line's kind, half, part id, keys, words; the thin webs; the counts
 *   parts                              the project's parts; `placed` is each part's drawn pose per half, with whether its
 *                                      wall cut and its sleeve were built and why not (`cut`, `sleeve`; see
 *                                      `lykillApi.reads.ts`'s header)
 *   history                            the keyboard's and the open craft's undo and redo stacks in words (`lykillApi.history.ts`)
 *   selectable <text...>|css <sel>     whether a text on screen can be selected, and the ancestor that switches it off
 *                                      (`lykillApi.selectable.ts`)
 *   unsaved                            the open board against its file as the leave guard reads it: the blocks, and every
 *                                      leaf that differs with its value at the baseline and now, whether the baseline
 *                                      is settled and the user act during the load that kept it (`unsavedDetailNow`);
 *                                      `held` names a leave waiting on the confirm; `file` is the file a Save would
 *                                      write now against the board as loaded, every leaf that differs, or why it was
 *                                      not built (`unsavedFileNow`)
 *   wedge on|off                       the Tenting Wedge card's On / Off (`tentingWedgeSwitchWrites`: on with the tent
 *                                      and the tilt both 0 sets the tent to 10 deg); `showTentingWedge` is a session field
 *   feet                               each half's feet as its baseplate was built (the geometry store's), the
 *                                      selected foot and the feet's store fields
 *   foot add <x> <y> [left|right]      the Desk Interaction card's Add a Foot at x, y (mm, the half's frame) on the
 *                                      halves in scope (`addPlacedFoot`; one half named puts it there alone)
 *   foot select left|right placed <id> | mount    `selectFoot` (a tap on the foot's handle), the Edit menu opened
 *   foot move <x> <y>                  `moveFoot` of the selected foot (the gizmo's or the handle's release)
 *   foot centre                        the mount leg's Return to Centre on the halves in scope
 *   holes                              the Cutter's holes, the surfaces as built, the bar's lines (`lykillApi.holes.ts`)
 *   hole add|select|move|size|shape|remove ...   the Cutter's chip, dot and gizmo, headless (`lykillApi.holes.ts`)
 *   craft hole add|select|move|size|shape|remove ...   the same on the open craft's chosen panel (`lykillApi.holes.ts`)
 *   craft param <field> <value>        the open craft's file with `field` set to the JSON `value` (`editOpenFile`), one
 *                                      undo step: what the box's cards write (screwSize, screwHeadStyle, ...)
 *   craft export                       the Export tab's pieces as they stand, nothing downloaded (`craftExportReadout`)
 *   dots [on|off], pickDot <side> <target>|none, dot <dx> <dy> <dz>, dot reset x|y|z   the fingertip dots (`lykillApi.dots.ts`):
 *                                      the Offsets switch, a press on a dot, the DOF card's step and reset on the
 *                                      selected dot; `dots` alone reads every drawn dot with its offset
 *   pickPart <id> left|right|none, snap, reset [read]   a click on a part, Snap to Surface, Reset Overrides
 *                                      (`lykillApi.select.ts`)
 *   drag start | drag <dx> <dy> <dz> [rx ry rz] | drag end | drag   a drag of the selection, the total from the
 *                                      press, written as the viewport's drag writes it (`lykillApi.drag.ts`)
 *   editWindow keys <id...> | part <id> left|right | zone | close   the right-click Edit window opened or closed;
 *                                      alone, what it shows (`lykillApi.editWindow.ts`)
 *   saveCluster <name> [overwrite], clusters   the Thumb tab's Save As Thumb Cluster and its dropdown's list
 *                                      (`lykillApi.thumbClusters.ts`)
 *   height [<mm>]                      the board's height per half (engine, least, raise, absolute), or the shown
 *                                      engine's Height slider moved to `mm`: the Board Height (welled) or the Plate Z
 *                                      Offset (flat), which `param` refuses as board-file fields (`lykillApi.height.ts`)
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useKeyboardStore } from '@/stores/keyboardStore';
import { useGeometryStore } from '@/stores/geometryStore';
import { performSelectionAdd } from '@/components/viewport/AdjacencyOverlay.freeDirections';
import { buildLogNow } from './lykillApi.buildLog';
import { addsNow, barNow, caseNow, perimeterNow, ghostsNow, keysAtNow, partsNow, settingsNow, keymapNow, zonesOfHalf, zoomLayoutNow, collisionsNow } from './lykillApi.reads';
import { historyNow } from './lykillApi.history';
import { unsavedDetailNow, unsavedFileNow } from '@/components/studio/boardSave/boardSave.unsaved';
import { useLeaveStore } from '@/components/studio/boardSave/boardSave.seam';
import { shotNow } from './lykillApi.shot';
import { holeCommand, holesNow } from './lykillApi.holes';
import { MARKUP_COMMANDS } from './lykillApi.markup';
import { BAKE_COMMANDS } from './lykillApi.bake';
import { MARKS_COMMANDS } from './lykillApi.marks';
import { DOTS_COMMANDS } from './lykillApi.dots';
import { SELECT_COMMANDS } from './lykillApi.select';
import { DRAG_COMMANDS } from './lykillApi.drag';
import { EDIT_WINDOW_COMMANDS } from './lykillApi.editWindow';
import { THUMB_CLUSTER_COMMANDS } from './lykillApi.thumbClusters';
import { HEIGHT_COMMANDS } from './lykillApi.height';
import { BOARD_OPEN_COMMANDS } from './lykillApi.boardOpen';
import { SELECTABLE_COMMANDS } from './lykillApi.selectable';
import { FLAT_CASE_COMMANDS } from './lykillApi.flatCase';
import { selectionMoveMembersOf } from '@/stores/keyboardStore/selectionActions/selectionActions.move';
import { cameraNow, viewPreset, VIEW_PRESETS } from './lykillApi.camera';
import { useViewportZoom } from '@/components/shell/shell.viewportZoom';
import { paneChannel } from '@/components/shell/shell.paneContext';
import { useBoardStore } from '@/stores/boardStore';
import { useLogStore } from '@/stores/logStore';
import { findSocketVariantOption, isSocketVariantCompatible, SOCKET_VARIANT_OPTIONS } from '@/data/socketVariants';
import { ERGONOMICS_TENT_RANGE } from '@/components/viewport/boardWellPose/boardWellPose.tent';
import { TENT_TILT_RANGE_DEG } from '@/components/common/TentTiltSliders';
import { shownAssignmentOf } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { engineNameOf, poseTextNow } from '@/components/viewport/validation/poseReadout';
import { logTextOf, logTextToString } from '@/components/viewport/validation/logReadout';
import { postText } from './lykillApi.post';
import { saveBoardFile } from '@/components/studio/boardSave/boardSave.file';
import { useCraftStore } from '@/stores/craftStore';
import { isProjectField } from '@/stores/projectStore.fields';
import { tentingWedgeSwitchWrites } from '@/components/studio/baseplate/TentingWedgeSubtab.switch';
import type { CommandOutcome, QueuedCommand } from './lykillApi.types';
import { oneOf, done, numberIn, jsonValueOf } from './lykillApi.args';
import { CRAFT_COMMANDS } from './lykillApi.craftPlacing';
import { FEET_COMMANDS } from './lykillApi.feet';

type Command = (args: string[]) => CommandOutcome | Promise<CommandOutcome>;
const COMMANDS: Record<string, Command> = {
  setHand: (args) => {
    const hand = oneOf(args, ['small', 'medium', 'large'] as const);
    if (!hand) return { error: 'setHand takes small, medium or large' };
    useKeyboardStore.getState().setHandSizePreset(hand);
    return done();
  },
  // The ergonomics card's profile pick: a hand-size preset (small, medium, large) or a saved skra by id.
  skra: (args) => {
    if (args.length !== 1) return { error: 'skra takes one profile id (small, medium, large, or a saved skra)' };
    try {
      useKeyboardStore.getState().pickSkra(args[0]);
    } catch (err) {
      return { error: `skra: ${err instanceof Error ? err.message : String(err)}` };
    }
    return done();
  },
  setTent: (args) => {
    const range = ERGONOMICS_TENT_RANGE;
    const deg = numberIn(args, range.minDeg, range.maxDeg);
    if (deg === null) return { error: `setTent takes degrees, ${range.minDeg} to ${range.maxDeg}` };
    useKeyboardStore.getState().updateParams({ ergonomicsTentingDeg: deg });
    return done();
  },
  setTilt: (args) => {
    const deg = numberIn(args, TENT_TILT_RANGE_DEG.min, TENT_TILT_RANGE_DEG.max);
    if (deg === null) return { error: `setTilt takes degrees, ${TENT_TILT_RANGE_DEG.min} to ${TENT_TILT_RANGE_DEG.max}` };
    useKeyboardStore.getState().updateParams({ ergonomicsTiltDeg: deg });
    return done();
  },
  setStrike: () => ({ error: 'setStrike is gone: a board has one thumb setup, with no Top / Forward strike' }),
  selectKeys: (args) => {
    const { setSelectedKey, toggleSelectedKey } = useKeyboardStore.getState();
    setSelectedKey(args[0] ?? null);
    args.slice(1).forEach((id) => toggleSelectedKey(id));
    return done();
  },
  nudge: async (args) => {
    const step = args.length === 3 ? args.map((a) => numberIn([a], -10, 10)) : [];
    if (step.length !== 3 || step.some((v) => v === null)) return { error: 'nudge takes three numbers, mm, each -10 to 10' };
    if (selectionMoveMembersOf(useKeyboardStore.getState()).length === 0) return { error: 'nudge: nothing is selected (selectKeys or pickPart first)' };
    // The card's own aim: the store's frame over the shown keys' frames (the gizmo module's reader, loaded when asked).
    const { shownSelectionKeyFrames } = await import('@/components/viewport/SelectionGizmo');
    useKeyboardStore.getState().translateSelection(step as [number, number, number], { frame: useKeyboardStore.getState().nudgeFrame, frames: shownSelectionKeyFrames });
    return done();
  },
  frame: (args) => {
    const frame = oneOf(args, ['world', 'board', 'part'] as const);
    if (!frame) return { error: 'frame takes world, board or part' };
    useKeyboardStore.getState().setNudgeFrame(frame);
    return done();
  },
  pivot: (args) => {
    const pivot = oneOf(args, ['group', 'each'] as const);
    if (!pivot) return { error: 'pivot takes group or each' };
    useKeyboardStore.getState().setSelectionPivot(pivot);
    return done();
  },
  scope: (args) => {
    const scope = oneOf(args, ['key', 'column', 'row', 'layer'] as const);
    if (!scope) return { error: 'scope takes key, column, row or layer' };
    useKeyboardStore.getState().setSelectionScope(scope);
    return done();
  },
  addKey: (args) => {
    const step = args.length >= 2 ? args.slice(0, 2).map((a) => numberIn([a], -4, 4)) : [];
    if (args.length < 2 || args.length > 3 || step.some((v) => v === null)) return { error: 'addKey takes <dx> <dy> in key steps, -4 to 4, then an anchor key id or none (the selected key)' };
    const added = performSelectionAdd(step[0] as number, step[1] as number, args[2] ?? null);
    return 'error' in added ? { error: `addKey: ${added.error}` } : { ok: true, added: added.added, state: settingsNow() };
  },
  lit: async (args) => {
    if (args.length > 0) return { error: 'lit takes no arguments' };
    // The scene's own highlight rule over the shown nodes, with the scene's own inputs.
    const [{ readShownKeyPoses }, { getSelectionHighlight }, { scopeSetIdsNow, selectedKeySetOf }] = await Promise.all([
      import('@/components/viewport/SelectionGizmo'),
      import('@/components/viewport/KeyboardCanvas/KeyboardCanvas.keyNodes'),
      import('@/stores/keyboardStore/selectionActions'),
    ]);
    const shown = readShownKeyPoses();
    if (!shown) return { error: 'lit: the viewport has drawn no board' };
    const k = useKeyboardStore.getState();
    const selectedKeySet = selectedKeySetOf(k);
    const scopeIds = scopeSetIdsNow(k);
    const scopeMembers = scopeIds ? new Set(scopeIds) : null;
    const selected: string[] = [];
    const secondary: string[] = [];
    for (const node of [...shown.leftNodes, ...shown.rightNodes]) {
      const h = getSelectionHighlight(node, k.selectedKeyId, k.selectionScope, shown.leftNodes, shown.rightNodes,
        k.activeBorderSide, selectedKeySet, scopeMembers);
      if (h.isSelected) selected.push(node.keyId);
      else if (h.isSecondary) secondary.push(node.keyId);
    }
    return { scope: k.selectionScope, selectedKeyId: k.selectedKeyId, members: k.selectedMembers, selected, secondary };
  },
  sendPose: async (args) => {
    if (args.length > 1 || (args.length === 1 && args[0] !== 'trace')) return { error: 'sendPose takes no argument, or trace' };
    const text = poseTextNow({ trace: args.length === 1 });
    if (text === null) return { error: 'no pose: the viewport has drawn no board' };
    return (await postText('pose', text)) ? { ok: true, lines: text.split('\n').length } : { error: 'the pose post failed' };
  },
  sendLog: async (args) => {
    if (args.length > 0) return { error: 'sendLog takes no arguments' };
    const k = useKeyboardStore.getState();
    const text = logTextToString(logTextOf(useLogStore.getState().entries, 'all', {
      boardId: useBoardStore.getState().activeBoardId ?? 'none', engine: engineNameOf(k, useBoardStore.getState().activeBoard),
    }));
    return (await postText('log', text)) ? { ok: true, lines: text.split('\n').length } : { error: 'the log post failed' };
  },
  saveWelled: async (args) => {
    if (args.length > 0) return { error: 'saveWelled takes no arguments' };
    const outcome = await saveBoardFile();
    return outcome.ok ? { ok: true, created: outcome.created, overwritten: outcome.overwritten, notCarried: outcome.notCarried } : { error: outcome.reason };
  },
  saveBoardAs: async (args) => {
    const id = args.length >= 1 && args.length <= 2 ? args[0].trim() : '';
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return { error: 'saveBoardAs takes one new board id (lowercase letters, digits and hyphens) and an optional halves choice: left, right or both' };
    const halves = args.length === 2 ? oneOf([args[1]], ['left', 'right', 'both'] as const) : undefined;
    if (args.length === 2 && halves === null) return { error: 'saveBoardAs takes a halves choice of left, right or both' };
    const outcome = await saveBoardFile(id, undefined, halves ?? undefined);
    return outcome.ok ? { ok: true, boardId: id, created: outcome.created, overwritten: outcome.overwritten, notCarried: outcome.notCarried } : { error: outcome.reason };
  },
  setLayout: (args) => {
    if (args.length < 1 || args.length > 2) return { error: 'setLayout takes <language> [arrangement]' };
    useKeyboardStore.getState().setKeymapLayout(args[0], args[1] ?? null);
    return keymapNow();
  },
  keymap: (args) => (args.length > 0 ? { error: 'keymap takes no arguments' } : keymapNow()),
  addPart: async (args) => {
    const halves = args.length >= 2 ? oneOf([args[1]], ['left', 'right', 'both'] as const) : null;
    const body = args.length === 3 ? oneOf([args[2]], ['wall', 'faceplate'] as const) : args.length === 2 ? 'wall' : null;
    if (!halves || !body) return { error: 'addPart takes <kind:type> <left|right|both> [wall|faceplate]' };
    const picker = await import('@/components/viewport/PartPickerModal/partPicker.wallParts');
    const part = picker.wallPickerPartOf(args[0]);
    if (!part) return { error: `addPart: no picker part \`${args[0]}\`` };
    const board = useBoardStore.getState().activeBoard;
    const refusal = picker.wallPartRefusal(part, board);
    if (refusal) return { error: `addPart: ${refusal}` };
    const { NO_PLACEMENT } = await import('@/data/wallPartKinds');
    const view = picker.placementViewOf(board, part, NO_PLACEMENT, { halves, mount: null, components: null }, { picked: body, held: null });
    // The picker's apply: a PCB encoder is the project's one encoder pick, written to the encoder params; every other
    // part goes on the list and is spaced beside what stands there.
    if (part.kind === 'pcbEncoder') {
      const store = useKeyboardStore.getState();
      store.updateParams({ encoderType: part.option.value, encoderPicked: true, encoderPlacement: { ...store.encoderPlacement, halves } });
      return partsNow();
    }
    const { addWallPart } = await import('@/components/viewport/PartPickerModal/partPicker.add');
    addWallPart(part, view, null, undefined, undefined);
    return partsNow();
  },
  handPose: (args) => {
    const on = args.length === 1 ? oneOf(args, ['on', 'off'] as const) : null;
    if (!on) return { error: 'handPose takes on or off' };
    useKeyboardStore.getState().updateParams({ flatHandPose: on === 'on' });
    return settingsNow();
  },
  halves: (args) => {
    const halves = args.length === 1 ? oneOf(args, ['left', 'right', 'both'] as const) : null;
    if (!halves) return { error: 'halves takes left, right or both' };
    useKeyboardStore.getState().setBoardHalves(halves);
    return done();
  },
  view: (args) => {
    const mode = args.length === 1 ? oneOf(args, ['3d', 'thickness'] as const) : null;
    if (!mode) return { error: 'view takes 3d or thickness' };
    useKeyboardStore.getState().setViewportMode(mode);
    return done();
  },
  flatOnly: (args) => {
    const on = args.length === 1 ? oneOf(args, ['on', 'off'] as const) : null;
    const { activeBoard } = useBoardStore.getState();
    if (!on || !activeBoard) return { error: on ? 'flatOnly: no board is open' : 'flatOnly takes on or off' };
    useBoardStore.getState().setBoardFlatOnly(activeBoard.id, on === 'on');
    return { boardId: activeBoard.id, flatOnly: on === 'on' };
  },
  zones: async (args) => {
    const body = args.length === 1 ? oneOf(args, ['left', 'right'] as const) : null;
    if (!body) return { error: 'zones takes left or right' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return { error: 'zones: no board is open' };
    if (!board.topology.bodies.includes(body)) return { error: `zones: the ${board.id} has no ${body} half` };
    const zones = await zonesOfHalf(board, body);
    if (!zones) return { boardId: board.id, body, zones: null };
    return {
      boardId: board.id, body,
      zones: zones.map((z) => ({
        id: z.id, kind: z.kind, face: z.face, faces: z.faces, x: z.x, y: z.y, width: z.width, height: z.height, mark: z.mark,
        name: z.markName, clean: z.clean, built: z.built, holes: z.holes.map((h) => ({ id: h.id, listed: h.listed, built: h.built })),
        members: z.members.length,
      })),
    };
  },
  tab: (args) => {
    const tab = args.length === 1 ? oneOf(args, ['matrix', 'craft', 'plate', 'case', 'baseplate', 'production'] as const) : null;
    if (!tab) return { error: 'tab takes matrix, craft, plate, case, baseplate or production' };
    if (tab === 'matrix') useCraftStore.getState().closeCraft();
    useKeyboardStore.getState().setActiveStudioTab(tab);
    return done();
  },
  param: (args) => {
    const field = args[0];
    if (args.length === 1 && isProjectField(field)) return { field, value: (useKeyboardStore.getState() as unknown as Record<string, unknown>)[field] ?? null };
    const value = jsonValueOf(args.slice(1));
    if (args.length < 2 || value === undefined) return { error: 'param takes a project field of the keyboard store and its value as JSON, or the field alone to read it' };
    if (!isProjectField(field)) return { error: `param: \`${field}\` is not a project field of the keyboard store` };
    // The value takes the field's own shape: a record stays a record, a number a number (a bare number written over a
    // per-finger record reached the solver as nothing and the bar read Infinity).
    const held = (useKeyboardStore.getState() as unknown as Record<string, unknown>)[field];
    const shapeOf = (v: unknown): string => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);
    if (held !== undefined && held !== null && shapeOf(held) !== shapeOf(value)) {
      return { error: `param: \`${field}\` holds ${shapeOf(held) === 'object' ? 'a record' : `a ${shapeOf(held)}`}, not ${shapeOf(value) === 'object' ? 'a record' : `a ${shapeOf(value)}`}` };
    }
    useKeyboardStore.getState().updateParams({ [field]: value });
    return { ...done(), [field]: (useKeyboardStore.getState() as unknown as Record<string, unknown>)[field] };
  },
  wedge: (args) => {
    const on = args.length === 1 ? oneOf(args, ['on', 'off'] as const) : null;
    if (!on) return { error: 'wedge takes on or off' };
    const k = useKeyboardStore.getState();
    const writes = tentingWedgeSwitchWrites(on === 'on', k);
    if (writes) k.updateParams(writes);
    const after = useKeyboardStore.getState();
    return { ...done(), showTentingWedge: after.showTentingWedge, tentingAngle: after.tentingAngle, tiltAngle: after.tiltAngle };
  },
  holes: (args) => (args.length > 0 ? { error: 'holes takes no arguments' } : holesNow()),
  hole: (args) => holeCommand(args),
  edit: (args) => {
    const step = args.length === 1 ? oneOf(args, ['open', 'close'] as const) : null;
    if (!step) return { error: 'edit takes open or close' };
    const k = useKeyboardStore.getState();
    if (step === 'open') k.openEditMenu();
    else k.closeEditMenu();
    return done();
  },
  removeKeys: (args) => {
    if (args.length === 0) return { error: 'removeKeys takes one or more key ids' };
    const removed = useKeyboardStore.getState().removeScopeMembers(args);
    return { ok: true, removed, state: settingsNow() };
  },
  adds: () => addsNow(),
  ghosts: (args) => {
    const step = args.length === 1 ? oneOf(args, ['show', 'hide', 'read'] as const) : null;
    if (!step) return { error: 'ghosts takes show, hide or read' };
    const k = useKeyboardStore.getState();
    if (step === 'show') k.showRemovedGhosts();
    else if (step === 'hide') k.hideRemovedGhosts();
    return ghostsNow();
  },
  pickGhost: (args) => {
    if (args.length !== 1) return { error: 'pickGhost takes one key id' };
    useKeyboardStore.getState().selectGhost(args[0]);
    return ghostsNow();
  },
  restoreKey: (args) => {
    if (args.length !== 1) return { error: 'restoreKey takes one key id' };
    if (!useKeyboardStore.getState().restoreRemovedSwitch(args[0])) return { error: `restoreKey: \`${args[0]}\` is not a removed default switch of the open board` };
    return { ok: true, restored: args[0], state: settingsNow() };
  },
  keyAt: (args) => (args.length === 0 ? { error: 'keyAt takes one or more key ids' } : keysAtNow(args)),
  assign: (args) => {
    const step = args.length === 1 ? oneOf(args, ['open', 'close'] as const) : null;
    if (!step) return { error: 'assign takes open or close' };
    const k = useKeyboardStore.getState();
    if (step === 'open') k.openAssign();
    else k.closeAssign();
    return done();
  },
  matrix: (args) => {
    const step = oneOf(args, ['top', 'pcb', 'custom', 'flat', 'welled', 'board', 'thumb'] as const);
    if (!step) return { error: 'matrix takes top, pcb, custom, flat, welled, board or thumb' };
    const k = useKeyboardStore.getState();
    if (step === 'board' || step === 'thumb') {
      if (k.matrixLevel !== 'well') return { error: `matrix ${step}: Board and Thumb are the Flat and Welled levels' (matrix flat or matrix welled first)` };
      k.setMatrixLevelTab(step);
    } else {
      k.enterMatrixLevel(step);
    }
    return done();
  },
  socket: (args) => {
    const id = args.length === 1 ? findSocketVariantOption(args[0])?.id : undefined;
    if (!id) return { error: `socket takes one catalog socket id; known: ${SOCKET_VARIANT_OPTIONS.map((o) => o.id).join(', ')}` };
    const { switchType } = useKeyboardStore.getState();
    if (!isSocketVariantCompatible(id, switchType)) return { error: `socket '${id}' is not one the ${switchType} standard takes; the strip never offers it` };
    useKeyboardStore.getState().updateParams({ socketVariant: id });
    return done();
  },
  undo: (args) => {
    if (args.length > 0) return { error: 'undo takes no arguments' };
    // The header's undo: the open craft's file, else the keyboard's.
    if (useCraftStore.getState().open !== null) useCraftStore.getState().undo();
    else useKeyboardStore.getState().undo();
    return done();
  },
  resetBoard: (args) => {
    if (args.length > 0) return { error: 'resetBoard takes no arguments' };
    if (!useKeyboardStore.getState().resetBoard()) return { error: 'resetBoard needs a board whose file is loaded' };
    return done();
  },
  camera: (args) => (args.length > 0 ? { error: 'camera takes no arguments' } : cameraNow()),
  pane: (args) => {
    const pane = args.length === 1 ? oneOf(args, ['studio', 'viewport'] as const) : args.length === 0 ? null : undefined;
    if (pane === undefined) return { error: 'pane takes studio or viewport, or nothing to read' };
    if (pane) paneChannel.set(pane);
    return { pane: pane ?? paneChannel.get() };
  },
  zoom: async (args) => {
    const what = args.length === 1 ? oneOf(args, ['in', 'out', 'home', 'state'] as const) : null;
    if (!what) return { error: 'zoom takes in, out, home or state' };
    if (what === 'home') useViewportZoom.getState().reset();
    else if (what !== 'state') useViewportZoom.getState().step(what === 'in' ? 1 : -1);
    // The pane re-renders and the canvas resizes on the frames after the store write; the boxes are read once the
    // pane's layout height is the wrapper's over the factor (or after a second), and the frames waited are reported.
    const settled = (): boolean => {
      const wrapper = document.querySelector('[data-viewport-scroll]');
      const pane = document.querySelector('[data-viewport-pane]');
      const canvas = document.querySelector('[data-viewport-pane] canvas');
      if (!wrapper || !pane) return true;
      const paneSettled = Math.abs(pane.clientHeight - wrapper.clientHeight / useViewportZoom.getState().factor) <= 2;
      // The canvas follows its wrapper's layout size a frame or two after the pane.
      const canvasSettled = !canvas || (Math.abs(canvas.clientWidth - pane.clientWidth) <= 2 && Math.abs(canvas.clientHeight - pane.clientHeight) <= 2);
      return paneSettled && canvasSettled;
    };
    let frames = 0;
    while (!settled() && frames < 60) {
      await new Promise<void>((resolve) => window.requestAnimationFrame(() => resolve()));
      frames += 1;
    }
    return { framesWaited: frames, settled: settled(), ...zoomLayoutNow() };
  },
  preset: (args) => {
    const view = args.length === 1 ? oneOf(args, VIEW_PRESETS) : null;
    if (!view) return { error: 'preset takes top, front, side or perspective' };
    return viewPreset(view);
  },
  board: (args) => {
    if (args.length > 0) return { error: 'board takes no arguments' };
    const b = useBoardStore.getState();
    return {
      activeBoardId: b.activeBoardId, activeBoard: b.activeBoard?.id ?? null, loaded: Object.keys(b.boards),
      loadError: useKeyboardStore.getState().boardMetadataError ?? null,
    };
  },
  // The open board's finger assignment as shown (the file's with the session's edit over it) beside the file's own.
  assignment: (args) => {
    if (args.length > 0) return { error: 'assignment takes no arguments' };
    const board = useBoardStore.getState().activeBoard;
    if (!board) return { error: 'no board is loaded' };
    const edits = useKeyboardStore.getState().assignmentEditsByBoard;
    return {
      boardId: board.id, edited: edits[board.id] !== undefined,
      shown: shownAssignmentOf(edits, board) ?? null, file: board.assignment ?? null,
    };
  },
  state: (args) => (args.length > 0 ? { error: 'state takes no arguments' } : settingsNow()),
  collisions: (args) => (args.length > 0 ? { error: 'collisions takes no arguments' } : collisionsNow()),
  parts: (args) => (args.length > 0 ? { error: 'parts takes no arguments' } : partsNow()),
  // The case stage pills: `stage walls on`, `stage hardware off`; the stages cascade as the pills do.
  stage: (args) => {
    const stage = args.length === 2 && (args[0] === 'walls' || args[0] === 'hardware') ? args[0] : null;
    const on = args.length === 2 && (args[1] === 'on' || args[1] === 'off') ? args[1] === 'on' : null;
    if (stage === null || on === null) return { error: 'stage takes <walls|hardware> <on|off>' };
    useGeometryStore.getState().setCaseStageLive(stage, on);
    return caseNow();
  },
  case: (args) => (args.length > 0 ? { error: 'case takes no arguments' } : caseNow()),
  perimeter: (args) => perimeterNow(args),
  buildLog: (args) => buildLogNow(args),
  bar: (args) => (args.length > 0 ? { error: 'bar takes no arguments' } : barNow()),
  history: (args) => (args.length > 0 ? { error: 'history takes no arguments' } : historyNow()),
  unsaved: async (args) => {
    if (args.length > 0) return { error: 'unsaved takes no arguments' };
    const held = useLeaveStore.getState().held;
    const guard = unsavedDetailNow();
    const file = await unsavedFileNow();
    return { ok: true, ...guard, held: held === null ? null : { what: held.what, blocks: held.blocks }, file };
  },
  shot: async (args) => (args.length > 0 ? { error: 'shot takes no arguments' } : shotNow()),
  ...MARKUP_COMMANDS,
  ...BAKE_COMMANDS,
  ...MARKS_COMMANDS,
  ...DOTS_COMMANDS,
  ...SELECT_COMMANDS,
  ...DRAG_COMMANDS,
  ...EDIT_WINDOW_COMMANDS,
  ...THUMB_CLUSTER_COMMANDS,
  ...HEIGHT_COMMANDS,
  ...BOARD_OPEN_COMMANDS,
  ...SELECTABLE_COMMANDS,
  ...FLAT_CASE_COMMANDS,
  ...CRAFT_COMMANDS,
  ...FEET_COMMANDS,
};

/** Runs one queued command; never throws (a throw comes back as `{ error }`). */
export async function runCommand(command: QueuedCommand): Promise<CommandOutcome> {
  const run = Object.prototype.hasOwnProperty.call(COMMANDS, command.name) ? COMMANDS[command.name] : undefined;
  if (!run) return { error: `unknown command \`${command.name}\`` };
  if (!Array.isArray(command.args) || !command.args.every((a) => typeof a === 'string')) return { error: 'bad args' };
  try {
    return await run(command.args);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
