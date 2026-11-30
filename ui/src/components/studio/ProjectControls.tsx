/**
 * Project Controls Component: the header's file actions.
 *
 * Load, in both versions: several files in one pick, each a board project, a craft file or a hand profile, told apart
 * by its content (`ProjectControls.load.ts`); a file refused is named beside the buttons and in the log. In the
 * repository version Save and Save As follow it (`ProjectControls.save.tsx`); the site version, which writes no file,
 * draws Load and, beside it, an info card that says the site keeps nothing and the work leaves as a file. Everything leaves from
 * the Export tab. The Credits button follows (`credits/CreditsButton.tsx`), in both versions.
 * Load asks the one leave confirm (`LeaveConfirm`) before a project takes away a board that differs from its file, as
 * picking another board does (`boardSave.seam`).
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState, useRef, ChangeEvent } from 'react';
import { FolderOpen, AlertCircle, X } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { releaseLeave, runLeave, useLeaveStore } from '@/components/studio/boardSave/boardSave.seam';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_TEXT } from '@/components/common/toneSteps';
import { loadPick } from './ProjectControls.load';
import { RepositorySaveControls, runSaveBoardFile } from './ProjectControls.save';
import { CreditsButton } from './credits/CreditsButton';
import { SupportButton } from './SupportButton';
import { InfoPopover } from '@/components/common/InfoPopover';

/** The site version's info card beside Load: the site keeps nothing, and where saving a board lives. */
const SITE_NOTE_TITLE = 'Keeping your work';
const SITE_NOTE = 'This site keeps nothing. Export your work from the Export tab to keep it; Load brings it back. Saving a board is for the version run from the repository.';

const LOAD_TITLE = 'Load: a board project (.lykill.json), a craft file (-lykill-smid.json) or a hand profile (-lykill-skra.json); several at once. Each loads beside what the app already has.';

/** The tone buttons of the leave confirm: Discard in the danger tone, Save and go on in the save tone. */
const LEAVE_DISCARD_CLASS = `px-3 py-1.5 rounded-lg bg-coral/20 ${TONE_BORDER.coral} ${TONE_HOVER.coral} ${TONE_TEXT.coral} hover:bg-coral/30 font-bold text-xs transition shadow-sm`;
const LEAVE_SAVE_CLASS = `px-3 py-1.5 rounded-lg bg-sage/20 ${TONE_BORDER.sage} ${TONE_HOVER.sage} ${TONE_TEXT.sage} hover:bg-sage/30 font-bold text-xs transition ${TONE_DISABLED}`;

/**
 * The one confirm of a leave that would lose something (`holdLeave`): another board picked, or a project opened, while
 * the board differs from its file. Stay drops the leave; Discard drops the board's changes (the board goes back to its
 * file) and the leave goes on. In the repository version Save and go on writes the board's file, and the leave goes on
 * only when the save worked (a save that fails names why in the collisions bar and the leave stays dropped); the site
 * version has no save, and says the board file is kept by exporting it.
 */
const LeaveConfirm: React.FC = () => {
  const held = useLeaveStore((s) => s.held);
  const boardName = useBoardStore((s) => s.activeBoard?.name);
  const [busy, setBusy] = useState<boolean>(false);
  if (!held) return null;
  const discard = () => {
    releaseLeave();
    useKeyboardStore.getState().resetBoard();
    runLeave(held.go);
  };
  const saveAndGo = __LYKILL_SITE__ ? null : async () => {
    setBusy(true);
    const saved = await runSaveBoardFile(undefined);
    setBusy(false);
    releaseLeave();
    if (saved) runLeave(held.go);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-void/60 backdrop-blur-xs p-4">
      <div className="bg-card border border-glacier/30 rounded-xl p-5 w-full max-w-sm shadow-nordic text-pastel font-mono space-y-4">
        <div className="flex items-center gap-2 text-coral border-b border-glacier/20 pb-2">
          <AlertCircle className="w-4 h-4" />
          <h3 className="text-sm font-bold uppercase tracking-wider">Unsaved Changes</h3>
        </div>
        <p className="text-xs text-wool leading-relaxed">
          <strong className="text-pastel">{boardName ?? 'The board'}</strong> differs from its file ({held.blocks.join(', ')}). {held.what} leaves those changes behind.
          {__LYKILL_SITE__ && ' To keep them, Stay and export the board file from the Export tab first.'}
        </p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button type="button" onClick={releaseLeave} disabled={busy} className={`px-3 py-1.5 rounded-lg border border-glacier/20 text-wool hover:text-pastel text-xs transition ${TONE_DISABLED}`}>Stay</button>
          <button type="button" onClick={discard} disabled={busy} className={`${LEAVE_DISCARD_CLASS} ${TONE_DISABLED}`}>Discard</button>
          {saveAndGo !== null && <button type="button" onClick={() => void saveAndGo()} disabled={busy} className={LEAVE_SAVE_CLASS}>Save and go on</button>}
        </div>
      </div>
    </div>
  );
};

/** `iconOnly`: the header has no room for the words Load and Credits (`AppHeader`); each button keeps its title.
 * `supportIconOnly`: nor for the Support button's, which are the first to go. */
export const ProjectControls: React.FC<{ iconOnly?: boolean; supportIconOnly?: boolean }> = ({ iconOnly = false, supportIconOnly = false }) => {
  // The lines the last pick's refused files were refused with; shown until dismissed.
  const [refusals, setRefusals] = useState<readonly string[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (files.length === 0) return;
    setRefusals([]);
    await loadPick(files, (lines) => setRefusals((before) => [...before, ...lines]));
  };

  return (
    <div className="flex items-center gap-2 min-w-0">
      <div className="flex items-center gap-1 bg-form rounded-lg border border-glacier/25 p-0.5 shadow-sm">
        <button type="button" onClick={() => fileInputRef.current?.click()} className="flex items-center gap-1 px-2 py-1 rounded text-xs font-mono text-wool hover:text-pastel hover:bg-card/60 transition" title={LOAD_TITLE}>
          <FolderOpen className="w-3.5 h-3.5 text-waters" />
          {!iconOnly && <span className="hidden sm:inline">Load</span>}
        </button>
        <label htmlFor="project-load-file-input" className="sr-only">Load a board project, a craft file or a hand profile</label>
        <input
          id="project-load-file-input"
          name="projectLoadFile"
          ref={fileInputRef}
          type="file"
          multiple
          accept=".json,application/json"
          onChange={(e) => void handleFileChange(e)}
          className="hidden"
        />
        {__LYKILL_SITE__
          ? <InfoPopover title={SITE_NOTE_TITLE} content={SITE_NOTE} ariaLabel="Keeping your work: the site keeps nothing" />
          : <RepositorySaveControls />}
      </div>

      <CreditsButton iconOnly={iconOnly} />
      <SupportButton iconOnly={supportIconOnly || iconOnly} />

      {refusals.length > 0 && (
        <div className="flex items-center gap-1 px-2 py-1 rounded bg-coral/20 border border-coral/40 text-coral text-xs font-mono min-w-0" title={refusals.join('\n')}>
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{refusals.length === 1 ? refusals[0] : `${refusals[0]} (and ${refusals.length - 1} more, in the log)`}</span>
          <button type="button" onClick={() => setRefusals([])} className="ml-1 shrink-0" aria-label="Dismiss"><X className="w-3 h-3" /></button>
        </div>
      )}

      <LeaveConfirm />
    </div>
  );
};
