/**
 * ExportBlockDialog -- the stop on a board's first export when the case would be cut without a part it cuts for (the MCU,
 * a split board's link, any other part the board's file lists). It names the missing part, points to the part picker where it is selected and placed, and
 * carries the one checkbox that lets the export go without it. Exporting from here is the user's own bypass.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER } from '@/components/common/toneSteps';

interface ExportBlockDialogProps {
  /** The missing parts in words (`MCU`, `MCU and link jack`). */
  partNames: string;
  /** What a split board's link can be, where the link is what is missing; `null` otherwise. */
  linkNote: string | null;
  boardName: string;
  onClose: () => void;
  /** Opens the part picker, where the part is selected and its placement adjusted. */
  onOpenPicker: () => void;
  /** The user ticked the box and confirmed: export without the part. */
  onExportWithout: () => void;
}

export const ExportBlockDialog: React.FC<ExportBlockDialogProps> = ({ partNames, linkNote, boardName, onClose, onOpenPicker, onExportWithout }) => {
  const [without, setWithout] = useState(false);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-block-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-void/75 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="relative flex flex-col w-full max-w-md rounded-xl bg-forest-surface border-2 border-rust shadow-2xl font-mono overflow-hidden">
        <div className="border-b border-rust/20 p-4 space-y-2">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-coral" />
              <h2 id="export-block-title" className="text-sm font-bold uppercase tracking-wider text-pastel">
                No {partNames} selected
              </h2>
            </div>
            <OverlayCloseButton onClick={onClose} ariaLabel="Close" />
          </div>
          <p className="text-xs text-wool leading-relaxed">
            The case of {boardName} is cut for its {partNames}, and none is selected, so the export would leave the opening out.
            Open the part picker, select the {partNames} and adjust its placement, then export again.
          </p>
          {linkNote !== null && <p className="text-xs text-wool leading-relaxed">{linkNote}</p>}
        </div>
        <div className="p-4 space-y-3">
          <button
            type="button"
            onClick={onOpenPicker}
            className="w-full py-2.5 px-4 rounded-lg font-mono font-bold text-xs uppercase tracking-wider transition shadow-sm bg-rust text-void hover:brightness-110 active:brightness-95"
          >
            Open the part picker
          </button>
          <label className="flex items-center gap-2 py-1 px-1.5 rounded-md cursor-pointer hover:bg-card/60 transition">
            <input
              type="checkbox"
              checked={without}
              onChange={(event) => setWithout(event.target.checked)}
              className="w-4 h-4 shrink-0 cursor-pointer accent-rust"
            />
            <span className="text-xs text-wool">Export without the {partNames}</span>
          </label>
          <button
            type="button"
            onClick={onExportWithout}
            disabled={!without}
            className={`w-full py-2 px-3 rounded-lg bg-forest ${TONE_BORDER.rust} ${TONE_HOVER.rust} ${TONE_DISABLED} text-wool hover:text-pastel font-mono text-xs transition`}
          >
            Export
          </button>
        </div>
      </div>
    </div>
  );
};
