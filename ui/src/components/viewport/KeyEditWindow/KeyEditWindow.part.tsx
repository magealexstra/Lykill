/**
 * KeyEditWindow.part -- the key edit window's socket choice on a rotary part of the board: the picker's own control (the
 * socket tile and its sideways strip, `PartPickerModal.sockets.tsx`, over the slot `rotarySocketSlot` builds), listing every
 * socket the part takes with the one it is set in lit. A tap on an entry writes what the picker's Apply writes
 * for a placed part (`addWallPart` on the instance, its seat and cut kept), in one undo step, and closes the strip. A part
 * that takes one socket only shows nothing.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { NO_PLACEMENT } from '@/data/wallPartKinds';
import { TONE_FRAME, TOOL_THEME } from '@/components/common/toneSteps';
import { addWallPart } from '../PartPickerModal/partPicker.add';
import { rotarySocketSlot } from '../PartPickerModal/partPicker.sockets';
import { bodyOf, placementViewOf, wallPickerPartOf, wallSocketOf } from '../PartPickerModal/partPicker.wallParts';
import { SocketImage, SocketStrip, socketNameOf } from '../PartPickerModal/PartPickerModal.sockets';

const FRAME_BORDER = TONE_FRAME[TOOL_THEME.frame];

/** The socket choice of the part `id` of the board. */
export const PartSocketChoice: React.FC<{ id: string }> = ({ id }) => {
  const instance = useKeyboardStore((s) => s.parts.find((p) => p.id === id));
  const board = useBoardStore((s) => s.activeBoard);
  const [open, setOpen] = useState(false);
  const part = instance ? wallPickerPartOf(`${instance.kind}:${instance.type}`) : undefined;
  if (!instance || !part?.option.socketOptions) return null;

  const held = wallSocketOf(part, instance);
  const slot = rotarySocketSlot(part, held ?? null, (socket) => {
    if ((socket ?? undefined) === held) return;
    const view = placementViewOf(board, part, instance, NO_PLACEMENT, { picked: null, held: bodyOf(instance) });
    addWallPart(part, view, instance, socket ?? undefined, undefined);
  });

  return (
    <section className={`bg-forest/60 border ${FRAME_BORDER.group} rounded-lg p-3 space-y-3`}>
      <h3 className="text-2xs font-bold uppercase tracking-wider text-pastel">Socket</h3>
      <SocketImage slot={slot} name={socketNameOf(slot, '')} open={open} onToggle={() => setOpen((o) => !o)} />
      {open && (
        <SocketStrip
          slot={slot}
          onPick={(choice) => {
            slot.onPick(choice);
            setOpen(false);
          }}
        />
      )}
    </section>
  );
};
