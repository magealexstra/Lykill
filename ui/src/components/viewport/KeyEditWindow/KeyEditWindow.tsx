/**
 * KeyEditWindow -- the key edit window, opened by the right-click menu's Edit (`KeyEditWindow.menu.tsx`): a clearer door
 * to what one key or a few carry of their own, beside the picker overlay that sets the whole board.
 * - ON KEYS: the picker's own controls on the keys it was opened on (`KeyEditWindow.keys.tsx`). Its title names the key
 *   (`R_SW22`) or the count ("4 keys selected") and says what a change writes, following the header's half selector as
 *   it stands: under Both the keys and their twins, under Left or Right only the keys clicked.
 * - ON A PART of the board, or a craft's part: that part's own details through the Edit menu's cards, never copies: the
 *   part-info card (where it stands) and the Part fit card (its box, its wall room, its cut). The cards read the
 *   selection, so the window closes once the part leaves the selection. A rotary part of the board carries the picker's
 *   own socket choice above them (`KeyEditWindow.part.tsx`).
 * - ON A PCB's MARK: the mark's card (`PcbZoneCard`), closing once the mark leaves the selection.
 * It is a modal in the picker's frame (the tool theme, flex-centred over a dimmed backdrop); the close X, Cancel and
 * Escape close it, none of which changes anything.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { craftGroupIdsOf, useCraftStore } from '@/stores/craftStore';
import { selectedPartsOf } from '@/stores/keyboardStore/selectionActions';
import { mirrorKeyPairs } from '@/stores/keyboardStore/selectionActions/selectionActions.mirror';
import { partNameOn } from '@/data/wallPartKinds';
import { craftPartOf } from '@/components/studio/craft/craftPartEdits';
import { craftPartNameOf } from '@/components/studio/craft/craftPlacing';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TONE_FRAME, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { EditPartInfo } from '@/components/studio/edit/EditPartInfo';
import { PartFitCard } from '@/components/studio/edit/PartFitCard';
import { PcbZoneCard } from '@/components/studio/edit/PcbZoneCard';
import { KeyEditKeys } from './KeyEditWindow.keys';
import { PickMenu } from './KeyEditWindow.menu';
import { PartSocketChoice } from './KeyEditWindow.part';
import { useKeyEditWindowStore, type KeyEditTarget } from './KeyEditWindow.store';

const FRAME = TOOL_THEME.frame;
const FRAME_BORDER = TONE_FRAME[FRAME];

const KEYS_INFO = 'The switch, the socket, the cap style and the cap size of the keys this window was opened on, and only those: clicking other keys in the viewport does not change what it edits. Tap a part, a socket, a style or a size, then Apply. Under Both halves each key\'s twin is written too; under Left or Right only these keys. The whole board is set from the part picker on the edit bar.';
const PART_INFO = 'This part\'s own details: the socket a rotary part is set in (a tap on an entry sets it at once), where it stands, and its box, wall room and cut, as the Edit menu shows them for the selected part. It closes when the part is no longer selected.';
const ZONE_INFO = 'The selected mark of the PCB: its facts, its assignment and the parts on it, as the Edit menu shows it. It closes when the mark is no longer selected.';

/** The title and the line under it that says what a change writes, for keys. */
function useKeysTitle(keys: readonly string[]): { title: string; scope: string | null } {
  const side = useKeyboardStore((s) => s.activeBorderSide);
  const twins = useKeyboardStore((s) => mirrorKeyPairs(s, keys).length);
  const title = keys.length === 1 ? keys[0] : `${keys.length} keys selected`;
  if (twins > 0) return { title, scope: keys.length === 1 ? 'Both halves: and its twin' : 'Both halves: and their twins' };
  if (side === 'left' || side === 'right') return { title, scope: `${side === 'left' ? 'Left' : 'Right'} half only` };
  return { title, scope: null };
}

/** Whether what `target` shows is still selected (keys are pinned and always are). */
function useStillSelected(target: KeyEditTarget): boolean {
  const keyboard = useKeyboardStore((s) => (target.kind === 'part' ? selectedPartsOf(s).some((p) => p.id === target.id && p.side === target.side)
    : target.kind === 'zone' ? s.selectedZone !== null && s.selectedKeyId === null : true));
  const craft = useCraftStore((s) => target.kind !== 'craftPart' || craftGroupIdsOf(s).includes(target.partId));
  return keyboard && craft;
}

/** The name the title gives a part or a craft's part. */
function useTargetName(target: KeyEditTarget): string {
  const parts = useKeyboardStore((s) => s.parts);
  const file = useCraftStore((s) => s.open?.file ?? null);
  if (target.kind === 'part') return partNameOn(parts, target.id, target.side) || target.id;
  if (target.kind === 'craftPart') {
    const held = file === null ? null : craftPartOf(file, target.partId);
    return held === null ? target.partId : craftPartNameOf(held.part);
  }
  return 'PCB mark';
}

const WindowFrame: React.FC<{ target: KeyEditTarget; onClose: () => void }> = ({ target, onClose }) => {
  const keysTitle = useKeysTitle(target.kind === 'keys' ? target.keys : []);
  const name = useTargetName(target);
  const still = useStillSelected(target);
  useEffect(() => {
    if (!still) onClose();
  }, [still, onClose]);
  const title = target.kind === 'keys' ? keysTitle.title : name;
  const scope = target.kind === 'keys' ? keysTitle.scope : null;
  const info = target.kind === 'keys' ? KEYS_INFO : target.kind === 'zone' ? ZONE_INFO : PART_INFO;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="key-edit-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-void/60 backdrop-blur-xs"
    >
      <div className={`flex flex-col w-full ${target.kind === 'keys' ? 'max-w-[64rem] h-[80vh]' : 'max-w-[32rem] max-h-[85vh]'} rounded-lg bg-forest-surface/80 backdrop-blur-md border ${FRAME_BORDER.card} shadow-sm font-mono overflow-hidden`}>
        <div className={`shrink-0 border-b ${FRAME_BORDER.card} px-3.5 py-3 flex items-start justify-between gap-3`}>
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <SlidersHorizontal className={`w-3.5 h-3.5 ${TONE_TEXT[FRAME]} shrink-0`} />
            <h2 id="key-edit-title" className="text-2xs font-bold uppercase tracking-wider text-pastel truncate">{title}</h2>
            {scope && (
              <span className={`px-1.5 py-0.5 rounded text-2xs font-mono font-semibold border ${FRAME_BORDER.badge} ${TONE_TEXT[FRAME]} whitespace-nowrap`}>
                {scope}
              </span>
            )}
            <InfoPopover title={target.kind === 'keys' ? 'Edit Keys' : target.kind === 'zone' ? 'Edit Mark' : 'Edit Part'} content={info} />
          </div>
          <OverlayCloseButton onClick={onClose} ariaLabel="Close" />
        </div>
        {target.kind === 'keys' ? (
          <KeyEditKeys keys={target.keys} onClose={onClose} />
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto p-3.5 flex flex-col gap-3">
            {target.kind === 'zone' ? <PcbZoneCard /> : (
              <>
                {target.kind === 'part' && <PartSocketChoice id={target.id} />}
                <EditPartInfo />
                <PartFitCard />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

/** The window while one is open. */
const KeyEditWindow: React.FC = () => {
  const target = useKeyEditWindowStore((s) => s.window);
  const closeWindow = useKeyEditWindowStore((s) => s.closeWindow);
  useEffect(() => {
    if (!target) return undefined;
    // Escape is the window's while it is open: the viewport's own Escape (on the window object, after the document)
    // does not also clear the selection.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      closeWindow();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [target, closeWindow]);
  if (!target) return null;
  // A new target is a new window: what was tapped in the last one is not carried over.
  return createPortal(<WindowFrame key={JSON.stringify(target)} target={target} onClose={closeWindow} />, document.body);
};

/** The right-click's layer, mounted once by each canvas (the keyboard's and the craft's): the menu and the window. */
export const KeyEditLayer: React.FC = () => (
  <>
    <PickMenu />
    <KeyEditWindow />
  </>
);
