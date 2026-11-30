/**
 * poseReadout.view.tsx -- the body of the collisions bar's `[ POSE ]` entry.
 *
 * Reads the key nodes the viewport hands it and prints `poseTextOf`'s lines in a monospace scroll box: the same text
 * Copy puts on the clipboard. Hold keeps the block in `usePoseHoldStore`; while one is held every line also carries
 * its deltas against it. Reads, never solves. Send (dev only) posts the same text to the dev channel; it shows only
 * while the dev module has registered a sender, so a production build has no button. Each switch with a stage record
 * has an expander: open, its stage lines print under it, and Copy and Send carry them. The selected switches' rows
 * are marked.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Copy, Pin, PinOff, Send } from 'lucide-react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { usePoseHoldStore } from '@/stores/poseHoldStore';
import { InfoPopover } from '../../../common/InfoPopover';
import { buildPoseBlock, poseTextOf, poseTextToString } from './poseReadout.format';
import { poseHeaderOf, usePoseSender } from './poseReadout.channel';
import type { PoseChange, PoseReadoutSource } from './poseReadout.types';

const COPIED_TAG_MS = 1500;

const POSE_INFO =
  "Every switch's identity, finger column and row, flat place and posed position and rotation, read off the keys the viewport draws. Copy puts the block on the clipboard as fixed-width text. Hold keeps the numbers; while held, each switch also shows its change against them, moved ones tagged. Release clears the held numbers.";

const TAG_TEXT: Record<'copied' | 'blocked' | 'sent' | 'unsent', string> = {
  copied: '[ COPIED ]',
  blocked: '[ COPY BLOCKED ]',
  sent: '[ SENT ]',
  unsent: '[ NOT SENT ]',
};

/** The text class of a line by its change against the held block: moved stands out, unchanged is quiet. */
const LINE_TONE: Record<PoseChange, string> = {
  moved: 'text-aurora',
  new: 'text-waters',
  gone: 'text-coral/80',
  same: 'text-wool/50',
};

interface PoseReadoutViewProps {
  source: PoseReadoutSource;
  onSelectKey: (keyId: string) => void;
}

export const PoseReadoutView: React.FC<PoseReadoutViewProps> = ({ source, onSelectKey }) => {
  const activeBoardId = useBoardStore((s) => s.activeBoardId);
  const handSizePreset = useKeyboardStore((s) => s.handSizePreset);
  const ergonomicsTentingDeg = useKeyboardStore((s) => s.ergonomicsTentingDeg);
  const ergonomicsTiltDeg = useKeyboardStore((s) => s.ergonomicsTiltDeg);
  const ergonomicMode = useKeyboardStore((s) => s.ergonomicMode);
  const selectedKeyIds = useKeyboardStore((s) => s.selectedMembers);
  const useStandardPcb = useKeyboardStore((s) => s.useStandardPcb);
  const assignmentEditsByBoard = useKeyboardStore((s) => s.assignmentEditsByBoard);
  const activeBoard = useBoardStore((s) => s.activeBoard);
  const held = usePoseHoldStore((s) => s.held);
  const hold = usePoseHoldStore((s) => s.hold);
  const release = usePoseHoldStore((s) => s.release);
  const sendPose = usePoseSender();
  const [copyTag, setCopyTag] = useState<'copied' | 'blocked' | 'sent' | 'unsent' | null>(null);
  // The switches whose stage lines are open.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (keyId: string) => setExpanded((open) => {
    const next = new Set(open);
    if (!next.delete(keyId)) next.add(keyId);
    return next;
  });
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  const block = useMemo(() => buildPoseBlock(source.nodes, source.fileSwitches, poseHeaderOf({
    activeBoardId, handSizePreset, ergonomicsTentingDeg, ergonomicsTiltDeg, ergonomicMode, useStandardPcb,
    assignmentEditsByBoard,
  }, activeBoard)), [
    source, activeBoardId, handSizePreset, ergonomicsTentingDeg, ergonomicsTiltDeg, ergonomicMode,
    useStandardPcb, assignmentEditsByBoard, activeBoard,
  ]);
  const text = useMemo(() => poseTextOf(block, held, { trace: expanded }), [block, held, expanded]);
  const traced = useMemo(() => new Set(block.rows.filter((r) => r.trace !== null).map((r) => r.id)), [block]);

  const showTag = (tag: 'copied' | 'blocked' | 'sent' | 'unsent') => {
    setCopyTag(tag);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopyTag(null), COPIED_TAG_MS);
  };
  const copy = () => {
    navigator.clipboard.writeText(poseTextToString(text)).then(() => showTag('copied'), () => showTag('blocked'));
  };
  const send = () => {
    if (!sendPose) return;
    sendPose(poseTextToString(text)).then((ok) => showTag(ok ? 'sent' : 'unsent'), () => showTag('unsent'));
  };

  const buttonClass = 'flex items-center gap-1.5 px-2.5 py-1 rounded border border-glacier/25 bg-form text-wool '
    + 'hover:text-pastel hover:border-glacier/50 transition text-2xs font-bold disabled:opacity-40';

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <button type="button" onClick={copy} className={buttonClass}>
          <Copy className="w-3 h-3" />
          Copy
        </button>
        <button type="button" onClick={() => hold(block)} className={buttonClass}>
          <Pin className="w-3 h-3" />
          Hold
        </button>
        <button type="button" onClick={release} disabled={held === null} className={buttonClass}>
          <PinOff className="w-3 h-3" />
          Release
        </button>
        {sendPose && (
          <button type="button" onClick={send} className={buttonClass}>
            <Send className="w-3 h-3" />
            SEND
          </button>
        )}
        {copyTag && (
          <span className="px-1.5 py-0.5 rounded bg-sage/20 text-sage font-bold text-2xs border border-sage/30">
            {TAG_TEXT[copyTag]}
          </span>
        )}
        {held && (
          <span className="px-1.5 py-0.5 rounded bg-aurora/20 text-aurora font-bold text-2xs border border-aurora/30">
            [ HELD ]
          </span>
        )}
        <span className="flex-1" />
        <InfoPopover title="Pose Readout" content={POSE_INFO} />
      </div>

      <div className="max-h-72 overflow-auto rounded-lg bg-form border border-glacier/20 p-2 custom-scrollbar">
        <div className="w-max min-w-full text-2xs leading-snug">
          {text.header.map((line) => (
            <div key={line} className="whitespace-pre text-pastel">{line}</div>
          ))}
          <div className="whitespace-pre text-glacier/70 mt-1 pl-4">{text.columns}</div>
          {text.rows.map((row, idx) => {
            const tone = held && row.change ? LINE_TONE[row.change] : 'text-wool';
            const selected = row.keyId !== null && selectedKeyIds.includes(row.keyId);
            if (row.keyId === null) {
              return (
                <div key={`gone-${idx}`} className={`flex whitespace-pre ${tone}`}>
                  <span className="w-4 shrink-0" />
                  {row.text}
                </div>
              );
            }
            const keyId = row.keyId;
            const open = expanded.has(keyId);
            return (
              <div key={keyId}>
                <div className="flex items-center">
                  {traced.has(keyId) ? (
                    <button
                      type="button"
                      onClick={() => toggle(keyId)}
                      className="w-4 shrink-0 flex items-center text-glacier/70 hover:text-pastel"
                    >
                      {open ? <ChevronUp className="w-3.5 h-3.5 stroke-[2.5]" /> : <ChevronDown className="w-3.5 h-3.5 stroke-[2.5]" />}
                    </button>
                  ) : (
                    <span className="w-4 shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectKey(keyId)}
                    className={`block w-full text-left whitespace-pre hover:bg-glacier/10 ${selected ? 'bg-aurora/30 text-aurora font-bold' : tone}`}
                  >
                    {row.text}
                  </button>
                </div>
                {row.trace.map((line) => (
                  <div key={line} className="whitespace-pre text-glacier/70 pl-4">{`  ${line}`}</div>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
