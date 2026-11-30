/**
 * The header's Save and Save As: the repository version's alone (the site version, which writes no file, draws
 * neither and carries none of this code). Save writes the shown board into its own file; Save As writes the shown
 * board as a new board file in the app's list, on a PCB board its hand-wired copy. Both are the one save of a board
 * (`boardSave.file.ts`); what stops one is named in the collisions bar. Both save dialogs carry the Flat only checkbox
 * while the key well mode is Flat; Save As of a layout board also carries the halves selector (Left, Both, Right: the
 * part picker's Half chips), which starts on what the Matrix tab shows and offers a one-half file its half and Both.
 * While a craft is open, Save writes the craft's own file and Save As is off. A board or craft Load brought in has no
 * file of its own: Save is off for it, and a board takes Save As to become a board of the list. Save's title names the
 * blocks of the board that differ from its file (`boardSave.unsaved`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Save } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { withShownAssignment } from '@/stores/keyboardStore/keyboardStore.assignmentEdits';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { InfoPopover } from '@/components/common/InfoPopover';
import { flatOnlyReasonOf } from '@/data/boardCurvability';
import { showToast } from '@/components/common/Toast';
import { isPcbTierBoard, listBoards, readBoardFilesVersion, subscribeBoardFiles } from '@/data/boardLoader';
import { saveBoardFile } from '@/components/studio/boardSave/boardSave.file';
import { unsavedTitleOf, useUnsavedBlocks } from '@/components/studio/boardSave/boardSave.unsaved';
import { runLeave } from '@/components/studio/boardSave/boardSave.seam';
import { handWiredNameOf, nameVerdict, OWN_NAME_CONFIRM } from '@/components/studio/boardSave/boardSave.name';
import { useCraftStore } from '@/stores/craftStore';
import { saveCraftFile } from '@/components/studio/craft/craftFile';
import { isProjectBoard } from '@/data/boardLoader.projectBoards';
import { isLoadedCraft } from '@/data/smidLoader';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_TEXT } from '@/components/common/toneSteps';
import { HalfSelector } from '@/components/viewport/PartPickerModal/PartPickerModal.placement';
import { saveHalvesDefault, saveHalvesOffered } from '@/data/boardHalves';
import { selectHalvesChoice } from '@/stores/keyboardStore/helpers';
import type { BoardHalves } from '@/types/keyboardTypes.boardHalves';

const SAVE_TITLE = 'Save the board into its own file: its finger assignment, welled layout, the keys added, the parts and the pose. The hand size it opens at is kept. A PCB board\'s file takes the same, with its marks and mounting holes; Save As makes its hand-wired copy.';

/** The toast text of a save that worked: the board's name. */
function savedToastText(name: string): string {
  return `Saved ${name}`;
}

/** How long a save's toast stays when it names parts the save left out (ms): longer than a plain `Saved` to be read. */
const NOT_CARRIED_TOAST_MS = 9000;

/** The saved toast: `text`, and the lines naming what the save left out of a hand-wired board, when there are some. */
function showSavedToast(text: string, notCarried: readonly string[]): void {
  if (notCarried.length === 0) showToast('saved', text);
  else showToast('saved', `${text}. Not carried: ${notCarried.join('; ')}`, NOT_CARRIED_TOAST_MS);
}

/** Save: the loaded board into its own file (`saveBoardFile`); a toast for a save that worked, the collisions bar for one that did not. Answers whether it worked. */
export async function runSaveBoardFile(flatOnly: boolean | undefined): Promise<boolean> {
  // The board's name is read before the save, which reads the board again from its file afterwards.
  const savedText = savedToastText(useBoardStore.getState().activeBoard?.name ?? 'board');
  const outcome = await saveBoardFile(undefined, flatOnly);
  if (outcome.ok) showSavedToast(savedText, outcome.notCarried);
  return outcome.ok;
}

const FLAT_ONLY_INFO = 'Marks this board as never welled: it is listed under Flat alone and built flat, and its file carries no welled layout. The save writes the mark into the file; unticked, the file carries no mark and the board can take a key well again.';

/**
 * The Flat only checkbox of a save dialog, shown while the board is in Flat mode: `checked` is the mark the save writes.
 * `reason` is why the board is flat only whatever the mark says (`flatOnlyReasonOf`), when the file's mark is not it.
 */
const FlatOnlyCheckbox: React.FC<{ id: string; checked: boolean; reason: string | null; onChange: (on: boolean) => void }> = ({ id, checked, reason, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <label htmlFor={id} className="flex items-center gap-2 text-xs text-wool cursor-pointer select-none">
      <input
        id={id}
        name="flatOnly"
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 rounded border-glacier/40 bg-form focus:ring-amethyst cursor-pointer accent-amethyst"
      />
      <span>Flat only</span>
    </label>
    <InfoPopover title="Flat only" content={reason ? `${FLAT_ONLY_INFO} ${reason}` : FLAT_ONLY_INFO} />
  </div>
);

const HALVES_INFO = 'The halves the new board has. Left half or Right half saves that half alone as a one-body board, with its keys, moves, parts, assignment and keymap. Both halves saves the half the file has with its mirror beside it: the new half is the half mirrored in X, its assignment key for key, its keymap empty until it is assigned. The board shown and its file are left as they are. The selector starts on the halves the Matrix tab shows; a file of one half offers its half and Both.';

/** The halves selector of Save As, the part picker's Half chips (`HalfSelector`) over the halves the file offers. */
const SaveHalves: React.FC<{ value: BoardHalves; offered: readonly BoardHalves[]; onChange: (halves: BoardHalves) => void }> = ({ value, offered, onChange }) => (
  <div className="flex items-center justify-between gap-2">
    <span className="flex items-center gap-2 text-xs text-wool">
      <span>Halves</span>
      <InfoPopover title="Halves" content={HALVES_INFO} />
    </span>
    <HalfSelector value={value} oneBody={false} shown="both" offered={offered} action="Save the new board with" onChange={onChange} />
  </div>
);

const SAVE_CRAFT_TITLE = 'Save the craft into its own file: its size, outline, mounting holes and parts as they are shown.';

/** Save's title on a board Load brought in: it has no file of its own to write over. */
const SAVE_LOADED_BOARD_TITLE = 'Save is off: this board came in by Load and has no file of its own. Save As writes it as a new board under a name of your own.';

/** Save's title on a craft Load brought in: it has no file of its own to write over. */
const SAVE_LOADED_CRAFT_TITLE = 'Save is off: this craft came in by Load and has no file of its own. Export craft file on the Export tab keeps it.';

/** Save in a craft: the craft's file (`saveCraftFile`); a toast for a save that worked, the collisions bar for one that did not. */
function runSaveCraftFile(): void {
  void saveCraftFile().then((outcome) => {
    if (outcome.ok) showToast('saved', `Saved ${outcome.name}`);
  });
}

const HEADER_BUTTON = 'flex items-center gap-1 px-2 py-1 rounded text-xs font-mono text-wool hover:text-pastel hover:bg-card/60 transition disabled:opacity-50 disabled:hover:bg-transparent';

/** The header's Save and Save As, with their dialogs (see the file's head). */
export const RepositorySaveControls: React.FC = () => {
  const [showSaveModal, setShowSaveModal] = useState<boolean>(false);
  const [saveName, setSaveName] = useState<string>('');
  // Save writes the board's own file for good (a PCB board's too): it asks first. Save As makes a new board and asks
  // nothing, or under the board's own name says first that it rewrites the original.
  const [showSaveConfirm, setShowSaveConfirm] = useState<boolean>(false);
  // The Flat only mark either dialog writes: it starts at the board's mark when the dialog opens.
  const [saveFlatOnly, setSaveFlatOnly] = useState<boolean>(false);
  // The halves Save As writes the new board with: starts on what the Matrix tab shows, when the file offers it.
  const [saveHalves, setSaveHalves] = useState<BoardHalves>('both');
  // Save is off with no board open; what stops one is named in the collisions bar (`saveBoardFile`).
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const openBoard = activeBoard && activeBoard.id === activeBoardId ? activeBoard : null;
  // The name Save As is asked for, against the boards the app lists (the list follows the board files).
  const boardFilesVersion = useSyncExternalStore(subscribeBoardFiles, readBoardFilesVersion);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- file-version counter is the invalidation trigger
  const listings = useMemo(() => listBoards(), [boardFilesVersion]);
  const verdict = openBoard ? nameVerdict(saveName, openBoard.id, listings) : null;
  const openIsPcb = openBoard !== null && isPcbTierBoard(openBoard.id);
  // The halves Save As offers: a layout board's file has them (a PCB board's hand-wired copy keeps its halves; a unibody has none to choose).
  const halvesOffered = openBoard && !openIsPcb ? saveHalvesOffered(openBoard) : [];
  // While a craft is open, Save writes the craft's own file and Save As is off (a craft is saved under its own name).
  const craft = useCraftStore((s) => s.open);
  // A board or craft Load brought in has no file of its own: Save is off for it, and a board takes Save As to become one.
  const loadedBoard = openBoard !== null && isProjectBoard(openBoard.id);
  const loadedCraft = craft !== null && isLoadedCraft(craft.id);
  // The Flat only checkbox is in both save dialogs while the key well mode is Flat; on Welled the board is never marked.
  const inFlat = useKeyboardStore((s) => s.ergonomicMode) === 'flat';
  const flatOnlyToSave = inFlat ? saveFlatOnly : undefined;
  // Why the board is flat only whatever its file's mark says (the unibody rule, read off the assignment as shown), told in the checkbox's popover.
  const assignmentEditsByBoard = useKeyboardStore((s) => s.assignmentEditsByBoard);
  const flatOnlyReason = openBoard && openBoard.flatOnly !== true ? flatOnlyReasonOf(withShownAssignment(assignmentEditsByBoard, openBoard)) : null;
  // The keys deleted in the app that the file does not mark removed yet: a save keeps them in the file marked removed,
  // their spots empty on the plate (a PCB board's Save does the same, with its marks).
  const removedIds = useKeyboardStore((s) => (openBoard ? s.removedNativeSwitchIdsByBoard[openBoard.id] : undefined));
  const removedLine = useMemo(() => {
    const ids = openBoard ? (removedIds ?? []).filter((id) => !openBoard.switches.some((sw) => sw.id === id && sw.removed === true)) : [];
    const one = ids.length === 1;
    return ids.length === 0 ? null : `${ids.length} ${one ? 'key' : 'keys'} deleted here ${one ? 'is' : 'are'} saved marked removed: ${ids.join(', ')}. ${one ? 'Its spot prints' : 'Their spots print'} empty; ${one ? 'its name and cell stay' : 'their names and cells stay'}.`;
  }, [openBoard, removedIds]);

  // The blocks of the board that differ from its file, named in Save's title.
  const unsavedTitle = unsavedTitleOf(useUnsavedBlocks());
  const saveTitle = unsavedTitle === null ? SAVE_TITLE : `${unsavedTitle}. ${SAVE_TITLE}`;

  // Save asks first, for a board (a PCB board's Save writes its changes and its marks into its own file) or a craft alike.
  const handleSave = () => {
    setSaveFlatOnly(openBoard?.flatOnly === true);
    setShowSaveConfirm(true);
  };

  // Save As, the promote: the shown board, with its assignment, adds, moves, parts and pose, and the thumb cluster as
  // shown made the board's own, saved as a NEW board file in the app's list under the name's id (a PCB board's: its
  // hand-wired copy), the source board's file left as it is; under the board's own name it rewrites the original, which
  // the dialog says first (`OWN_NAME_CONFIRM`), and the board stays open, read again. The new board is opened once
  // saved; a refused save is named in the collisions bar. The project file's download is the Export tab's.
  const handleConfirmSave = async () => {
    if (!verdict || verdict.problem !== null) return;
    const outcome = await saveBoardFile(verdict.id, flatOnlyToSave, halvesOffered.length > 0 && !verdict.ownBoard ? saveHalves : undefined);
    setShowSaveModal(false);
    if (!outcome.ok) return;
    showSavedToast(`Saved as ${verdict.id}`, outcome.notCarried);
    if (verdict.ownBoard) return;
    // The copy holds the changes: opening it leaves nothing behind, so the leave is not asked.
    runLeave(() => useKeyboardStore.getState().setActiveBoardId(verdict.id));
  };

  return (
    <>
      <div className="w-[1px] h-3.5 bg-glacier/25" />
      <button
        type="button" onClick={handleSave} disabled={craft !== null ? craft.file === null || loadedCraft : openBoard === null || loadedBoard}
        title={craft !== null ? (loadedCraft ? SAVE_LOADED_CRAFT_TITLE : SAVE_CRAFT_TITLE) : loadedBoard ? SAVE_LOADED_BOARD_TITLE : saveTitle}
        className={HEADER_BUTTON}
      >
        <Save className="w-3.5 h-3.5 text-sage" />
        <span className="hidden sm:inline">Save</span>
        {craft === null && unsavedTitle !== null && <span className="w-1.5 h-1.5 rounded-full bg-coral shrink-0" aria-hidden="true" />}
      </button>
      <div className="w-[1px] h-3.5 bg-glacier/25" />
      <button
        type="button" onClick={() => { setSaveName(openBoard && openIsPcb ? handWiredNameOf(openBoard.id) : ''); setSaveFlatOnly(openBoard?.flatOnly === true); setSaveHalves(saveHalvesDefault(openBoard, selectHalvesChoice(useKeyboardStore.getState()))); setShowSaveModal(true); }} disabled={openBoard === null || craft !== null}
        title={craft !== null ? 'Save As is for boards: a craft is saved into its own file with Save' : openIsPcb ? 'Save As: make the hand-wired copy of this PCB board under a name of your own' : 'Save As: save the shown board as a new board under a name of your own'}
        className={HEADER_BUTTON}
      >
        <Save className="w-3.5 h-3.5 text-amethyst" />
        <span className="hidden sm:inline">Save As</span>
      </button>

      {/* Save As Modal Dialog */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/60 backdrop-blur-xs p-4">
          <div className="bg-card border border-glacier/30 rounded-xl p-5 w-full max-w-sm shadow-nordic text-pastel font-mono space-y-4">
            <div className="flex items-center justify-between border-b border-glacier/20 pb-2">
              <h3 className="text-sm font-bold uppercase tracking-wider flex items-center gap-2">
                <Save className="w-4 h-4 text-amethyst" />
                Save Board As
              </h3>
              <OverlayCloseButton onClick={() => setShowSaveModal(false)} ariaLabel="Close" className="p-0.5" />
            </div>
            <div>
              <label htmlFor="project-save-file-name-input" className="block text-xs text-wool mb-1.5 cursor-pointer">
                Board Name
              </label>
              <input
                id="project-save-file-name-input"
                name="projectSaveFileName"
                type="text"
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleConfirmSave();
                  if (e.key === 'Escape') setShowSaveModal(false);
                }}
                autoFocus
                className="w-full bg-form border border-glacier/30 rounded-lg px-3 py-2 text-xs text-pastel focus:outline-none focus:border-amethyst"
              />
              {!verdict?.ownBoard && (
                <p className="text-xs-plus text-wool/70 mt-1">
                  {openIsPcb
                    ? 'Makes the hand-wired copy of this PCB board: a layout board of its own, its switches as the PCB file has them, none of the PCB files'
                    : 'Saves the shown board as a new board in the list'}
                  {verdict?.id ? ` (${verdict.id})` : ''}
                </p>
              )}
              {verdict?.ownBoard && OWN_NAME_CONFIRM.map((line) => <p key={line} className="text-xs-plus font-semibold text-aurora mt-1">{line}</p>)}
              {verdict?.problem && <p className="text-xs-plus font-semibold text-coral mt-1">{verdict.problem}</p>}
              {verdict?.overwrites && (
                <p className="text-xs-plus font-semibold text-aurora mt-1">
                  {verdict.overwrites.name} is a layout board of that name: its file is replaced whole by this save
                </p>
              )}
              {removedLine && <p className="text-xs-plus font-semibold text-aurora mt-1">{removedLine}</p>}
            </div>
            {halvesOffered.length > 0 && !verdict?.ownBoard && <SaveHalves value={saveHalves} offered={halvesOffered} onChange={setSaveHalves} />}
            {inFlat && <FlatOnlyCheckbox id="save-as-flat-only" checked={saveFlatOnly} reason={flatOnlyReason} onChange={setSaveFlatOnly} />}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSaveModal(false)} className="px-3 py-1.5 rounded-lg border border-glacier/20 text-wool hover:text-pastel text-xs transition">Cancel</button>
              <button
                type="button" onClick={() => void handleConfirmSave()} disabled={!verdict || verdict.problem !== null}
                className={`px-4 py-1.5 rounded-lg bg-amethyst/20 ${TONE_TEXT.amethyst} hover:bg-amethyst/30 font-bold text-xs ${TONE_BORDER.amethyst} ${TONE_HOVER.amethyst} ${TONE_DISABLED} transition shadow-sm disabled:hover:bg-amethyst/20`}
              >
                {verdict?.ownBoard ? 'Rewrite Original' : verdict?.overwrites ? 'Save (overwrite)' : 'Save Board'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Confirmation Modal: the board's own file is written for good */}
      {showSaveConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/60 backdrop-blur-xs p-4">
          <div className="bg-card border border-glacier/30 rounded-xl p-5 w-full max-w-sm shadow-nordic text-pastel font-mono space-y-4">
            <div className="flex items-center gap-2 text-sage border-b border-glacier/20 pb-2">
              <Save className="w-4 h-4" />
              <h3 className="text-sm font-bold uppercase tracking-wider">{craft !== null ? 'Save Craft' : 'Save Board'}</h3>
            </div>
            <p className="text-xs text-wool leading-relaxed">
              {craft !== null ? (
                <>This writes <strong className="text-pastel">{craft.file?.name ?? craft.id}</strong> into its own craft file as it is shown: its size, outline, holes and parts. The change is permanent and cannot be undone.</>
              ) : openIsPcb ? (
                <>This writes <strong className="text-pastel">{activeBoard?.name ?? 'the board'}</strong> into its PCB board file as it is shown: its finger assignment, keys, moves, parts, pose and keymap, with its marks and the mounting holes set built or not built. The change is permanent and cannot be undone. Save As makes a hand-wired copy instead.</>
              ) : (
                <>This writes <strong className="text-pastel">{activeBoard?.name ?? 'the board'}</strong> into its own board file as it is shown: its finger assignment, keys, moves, parts, pose and keymap. The change is permanent and cannot be undone. Save As makes a new board instead.</>
              )}
            </p>
            {craft === null && removedLine && <p className="text-xs font-semibold text-aurora leading-relaxed">{removedLine}</p>}
            {craft === null && inFlat && <FlatOnlyCheckbox id="save-flat-only" checked={saveFlatOnly} reason={flatOnlyReason} onChange={setSaveFlatOnly} />}
            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowSaveConfirm(false)} className="px-3 py-1.5 rounded-lg border border-glacier/20 text-wool hover:text-pastel text-xs transition">Cancel</button>
              <button type="button" onClick={() => { setShowSaveConfirm(false); if (craft !== null) runSaveCraftFile(); else void runSaveBoardFile(flatOnlyToSave); }} className={`px-3 py-1.5 rounded-lg bg-sage/20 ${TONE_BORDER.sage} ${TONE_HOVER.sage} ${TONE_TEXT.sage} hover:bg-sage/30 font-bold text-xs transition`}>{craft !== null ? 'Save Craft' : 'Save Board'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
