/**
 * PartPickerModal.info -- the picker's information about the selected part and what it sits in: a panel on the
 * modal's right on a wide screen, a strip pinned above Apply on a phone that expands when tapped. With nothing
 * selected it shows what the keys hold. The part's image and name, then its socket's, the cap style's and the cap size's: tapping a tile's image opens
 * its sideways strip beneath it (`PartPickerModal.sockets.tsx`). The facts are `partPicker.info.ts`'s; the
 * layout is the Tier 3 container of the theme doc, the specs a compact label and value list (data, not prose), any
 * description on an info popover.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { TONE_FRAME, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { MixedTag } from '@/components/studio/edit/EditKeyTab.group';
import type { InfoRow, SelectionInfo } from './partPicker.info';
import { Thumb, VariantSelect, type VariantChoice } from './PartPickerModal.cards';
import { SocketImage, SocketStrip, socketNameOf } from './PartPickerModal.sockets';
import type { SocketSlot } from './partPicker.sockets';
import { SpacingToggle, type SpacingPick } from './PartPickerModal.spacing';

/** The sizes of the size set selected, in their own dropdown (the All view lists the set once, by its main name). */
export interface SizesPick {
  /** The set's main name. */
  name: string;
  value: string;
  choices: VariantChoice[];
  onPick: (value: string) => void;
}

interface InfoViewProps {
  /** What to show: the selection, else what the keys hold; null when the keys hold different parts and nothing is selected. */
  info: SelectionInfo | null;
  /** 'Selected' or 'The keys hold'. */
  heading: string;
  /** What the part sits in and the strip of its other choices; null where the part has none to show. */
  slot: SocketSlot | null;
  /** The cap style and cap size tiles that follow the socket's; none where the keys wear no cap. */
  capSlots: SocketSlot[];
  /** The "Use switch spacing" checkbox under a switch; null where it is not offered. */
  spacing: SpacingPick | null;
  /** The selected part's sizes; null where it is no size set or the card already holds the dropdown. */
  sizes: SizesPick | null;
}

const SECTION_TITLE = 'text-2xs font-bold uppercase tracking-wider text-pastel';
const Rows: React.FC<{ title: string; rows: InfoRow[] }> = ({ title, rows }) => {
  if (rows.length === 0) return null;
  return (
    <section className="space-y-1.5">
      <h3 className={SECTION_TITLE}>{title}</h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs-plus font-mono">
        {rows.map((r) => (
          <React.Fragment key={r.label}>
            <dt className="text-wool">{r.label}</dt>
            <dd className="text-pastel flex items-center gap-1.5 min-w-0 break-words">
              <span className="min-w-0">{r.value}</span>
              {r.why && <InfoPopover title={r.label} content={r.why} ariaLabel={`About ${r.label}`} />}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
};

/** The whole of the information: the images and names, then the specs, the fit and the source. */
const InfoBody: React.FC<InfoViewProps> = ({ info, heading, slot, capSlots, spacing, sizes }) => {
  // The owner whose strip is open: a strip left open for another part is closed.
  const [openOwner, setOpenOwner] = useState<string | null>(null);
  // The strip open is the open tile's; one at a time.
  const tiles = [...(slot && info ? [slot] : []), ...capSlots];
  const openSlot = tiles.find((t) => t.owner === openOwner);
  return (
    <div className="space-y-3">
      <h3 className={SECTION_TITLE}>{heading}</h3>
      <div className="flex flex-wrap gap-3">
        {info ? (
          <div className="space-y-1 w-24 shrink-0">
            <Thumb path={info.partThumb} className="w-24 h-24" />
            <div className="text-xs-plus font-mono text-pastel font-semibold leading-tight">{info.partName}</div>
          </div>
        ) : (
          <MixedTag />
        )}
        {info && slot && (
          <SocketImage
            slot={slot}
            name={socketNameOf(slot, info.socketName)}
            open={openOwner === slot.owner}
            onToggle={() => setOpenOwner(openOwner === slot.owner ? null : slot.owner)}
          />
        )}
        {capSlots.map((t) => (
          <SocketImage
            key={t.owner}
            slot={t}
            name={t.text?.label ?? ''}
            open={openOwner === t.owner}
            onToggle={() => setOpenOwner(openOwner === t.owner ? null : t.owner)}
          />
        ))}
      </div>
      {openSlot && (
        <SocketStrip
          slot={openSlot}
          onPick={(id) => {
            openSlot.onPick(id);
            setOpenOwner(null);
          }}
        />
      )}
      {sizes && (
        <section className="space-y-1">
          <h3 className={SECTION_TITLE}>Size</h3>
          <VariantSelect label={`Sizes of ${sizes.name}`} value={sizes.value} choices={sizes.choices} onPick={sizes.onPick} />
        </section>
      )}
      {spacing && <SpacingToggle spacing={spacing} />}
      {info && (
        <>
          <Rows title="Specs" rows={info.specs} />
          <Rows title="Fit on this board" rows={info.fit} />
          <Rows title="Source" rows={info.source} />
        </>
      )}
    </div>
  );
};

/** The wide-screen panel on the modal's right. */
export const InfoPanel: React.FC<InfoViewProps> = (props) => (
  <aside
    aria-label="About the selection"
    className={`hidden md:block w-[30rem] shrink-0 m-3.5 ml-0 p-3 overflow-y-auto bg-forest/60 border ${TONE_FRAME[TOOL_THEME.frame].group} rounded-lg`}
  >
    <InfoBody {...props} />
  </aside>
);

/** The phone strip above Apply: one line (the images small, the names), expanding to the whole when tapped. */
export const InfoStrip: React.FC<InfoViewProps> = (props) => {
  const [open, setOpen] = useState(false);
  const { info, heading, slot } = props;
  return (
    <div className={`md:hidden shrink-0 border-t ${TONE_FRAME[TOOL_THEME.frame].card} bg-forest/60`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center gap-2 px-3.5 py-2 text-left font-mono"
      >
        {info ? <Thumb path={info.partThumb} className="w-9 h-9" /> : null}
        <span className="flex-1 min-w-0 text-xs-plus leading-tight">
          <span className="block text-2xs uppercase tracking-wider text-wool">{heading}</span>
          <span className="block text-pastel truncate">
            {info ? `${info.partName}${slot ? `, ${socketNameOf(slot, info.socketName)}` : ''}${info.capName ? `, ${info.capName}` : ''}` : 'Mixed'}
          </span>
        </span>
        {open ? <ChevronDown className={`w-4 h-4 ${TONE_TEXT[TOOL_THEME.action]} shrink-0`} /> : <ChevronUp className={`w-4 h-4 ${TONE_TEXT[TOOL_THEME.action]} shrink-0`} />}
      </button>
      {open && (
        <div className="px-3.5 pb-3 max-h-[45vh] overflow-y-auto">
          <InfoBody {...props} />
        </div>
      )}
    </div>
  );
};
