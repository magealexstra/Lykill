/**
 * AttachmentCard -- how a plate is held to its case: the one card, every place it stands supplying its own source
 * (`AttachmentCard.source.ts`). On a keyboard it is the faceplate's on the Plate tab (`placement="plate"`) and the
 * baseplate's on the Base tab (`"base"`), read from the keyboard store (`AttachmentCard.keyboard.ts`); a flat board
 * carries one on each tab, and a welled board's plate is the case top, so its Plate tab carries none and its Base tab's
 * card is every case screw. A box's Walls tab and Plate tab carry the same card (`AttachmentCardView`), its source the
 * open craft's file (`studio/craft/craftAttachmentSource.ts`).
 *
 * The card is the shared slider card (`common/SliderCard`), framed cobalt (it groups hardware and the user's own placed
 * screws), its Fine Tune section a note, in its info, saying where the hardware's fit is set
 * (the Export tab's tolerances) and its Reset every row to the declared value. Its features are titled sections in one
 * fixed order, the same in every place; a feature the place cannot have is not drawn:
 * - Fastener Type, a choice (Screws / Magnets) in its title row, the chosen type's size under it as one slider whose
 *   stops are the catalog's sizes; then, with screws, Top / Hidden (the faceplate's) and Head Style (where the heads
 *   show: hidden screws sit flat on the underside, with none)
 * - the count of Fasteners, a slider (what the rule places by itself is its floor and its default)
 * - PCB Mount, a choice between the faceplate and the baseplate, on a board with a PCB
 * - Screw Positioning, the 3D editor's switch, on a flat board
 * Every section is hardware, glacier, but Screw Positioning, handles the user drags, aurora.
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure ASCII.
 */

import React from 'react';
import { Wrench } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { SliderCardFineTune } from '@/components/common/SliderCard.fineTune';
import { SliderCardSection } from '@/components/common/SliderCard.section';
import { SliderCardSliders, type SliderCardSlider } from '@/components/common/SliderCard.sliders';
import { THEME_CLASSES } from '@/components/common/SliderCard.theme';
import { MAGNET_HARDWARE_SPECS } from '@/data/hardwareCatalog';
import type { MagnetHardwareSize } from '@/types/keyboardTypes.fastenerMode';
import { COUNT_INFO, PCB_MOUNT_INFO, TOP_HIDDEN_INFO } from './AttachmentCard.copy';
import { useKeyboardAttachmentSource, type AttachmentPlacement } from './AttachmentCard.keyboard';
import type { AttachmentSource } from './AttachmentCard.source';

/** The catalog's magnet sizes, smallest first: the magnet slider's stops. */
const MAGNET_SIZES = Object.keys(MAGNET_HARDWARE_SPECS) as MagnetHardwareSize[];

const FASTENER_OPTIONS = [{ id: 'screws', label: 'Screws' }, { id: 'magnets', label: 'Magnets' }] as const;
const TOP_HIDDEN_OPTIONS = [{ id: 'top', label: 'Top' }, { id: 'hidden', label: 'Hidden' }] as const;
const HEAD_STYLE_OPTIONS = [{ id: 'counterbored', label: 'Counterbored' }, { id: 'countersunk', label: 'Countersunk' }] as const;

/** The card on a source: the one view every place draws. */
export const AttachmentCardView: React.FC<{ source: AttachmentSource }> = ({ source }) => {
  const { copy, fastenerType, topHidden, screw, magnet, pcbMount, count, positions } = source;
  const screws = fastenerType.value === 'screws';

  const sizeSlider: SliderCardSlider = screws
    ? {
      id: 'screw-size', label: 'Screw Size', stops: screw.sizes, min: 0, max: screw.sizes.length - 1, step: 1, decimals: 0,
      value: screw.sizes.indexOf(screw.size), declared: screw.sizes.indexOf(screw.declaredSize),
      onChange: (i) => screw.selectSize(screw.sizes[Math.round(i)]),
    }
    : {
      id: 'magnet-size', label: 'Magnet Size', stops: MAGNET_SIZES, min: 0, max: MAGNET_SIZES.length - 1, step: 1, decimals: 0,
      value: MAGNET_SIZES.indexOf(magnet.size), declared: MAGNET_SIZES.indexOf(magnet.declaredSize),
      onChange: (i) => magnet.select(MAGNET_SIZES[Math.round(i)]),
    };

  const countSliders: SliderCardSlider[] = [
    ...(count && Math.max(count.ceiling, count.value) > count.floor ? [{
      id: 'fasteners', label: 'Fasteners', unit: '', value: count.value, min: count.floor, max: Math.max(count.ceiling, count.value), step: 1, decimals: 0,
      declared: count.floor, info: { title: 'Fasteners', content: COUNT_INFO }, onChange: (n: number) => count.select(Math.round(n)),
    }] : []),
  ];

  return (
    <SliderCard
      title="Attachment"
      icon={Wrench}
      info={{ content: copy.info }}
      colorTheme="cobalt"
      onReset={source.reset}
    >
      {source.pointCount !== undefined && (
        <div className={`text-2xs font-mono px-1.5 py-0.5 rounded border font-semibold w-fit ${THEME_CLASSES.glacier.badgeOn}`}>
          {source.pointCount} Attachment Points
        </div>
      )}

      <SliderCardSection
        title="Fastener Type"
        choice={{
          options: fastenerType.magnets ? FASTENER_OPTIONS : FASTENER_OPTIONS.slice(0, 1),
          value: fastenerType.value,
          onSelect: (id) => fastenerType.select(id === 'magnets' ? 'magnets' : 'screws'),
        }}
        colorTheme="glacier"
      >
        <SliderCardSliders sliders={[sizeSlider]} colorTheme="glacier" />
      </SliderCardSection>

      {screws && topHidden && (
        <SliderCardSection
          title="Top / Hidden"
          info={TOP_HIDDEN_INFO}
          choice={{ options: TOP_HIDDEN_OPTIONS, value: topHidden.value, onSelect: (id) => topHidden.select(id === 'hidden') }}
          colorTheme="glacier"
        />
      )}

      {screws && screw.headOffered && (
        <SliderCardSection
          title="Head Style"
          choice={{
            options: HEAD_STYLE_OPTIONS,
            value: screw.headStyle,
            onSelect: (id) => screw.selectHeadStyle(id === 'countersunk' ? 'countersunk' : 'counterbored'),
          }}
          colorTheme="glacier"
        />
      )}

      <SliderCardSliders sliders={countSliders} colorTheme="glacier" />

      {pcbMount && (
        <SliderCardSection
          title="PCB Mount"
          info={pcbMount.faceplateBlocked === null ? PCB_MOUNT_INFO : `${PCB_MOUNT_INFO} Here the faceplate cannot hold it: ${pcbMount.faceplateBlocked}`}
          choice={{
            options: pcbMount.faceplateBlocked === null
              ? [{ id: 'faceplate', label: 'Faceplate' }, { id: 'baseplate', label: 'Baseplate' }]
              : [{ id: 'baseplate', label: 'Baseplate' }],
            value: pcbMount.destination,
            onSelect: (id) => pcbMount.select(id === 'faceplate' ? 'faceplate' : 'baseplate'),
          }}
          colorTheme="glacier"
        />
      )}

      {positions && (
        <SliderCardSection
          title="Screw Positioning"
          info={positions.info}
          toggle={{ on: positions.active, onChange: positions.toggle }}
          colorTheme="aurora"
        />
      )}

      <SliderCardFineTune colorTheme="glacier" note={copy.fineTune} />
    </SliderCard>
  );
};

/** A keyboard's card: the faceplate's on the Plate tab, the baseplate's on the Base tab. */
export const AttachmentCard: React.FC<{ placement: AttachmentPlacement }> = ({ placement }) => (
  <AttachmentCardView source={useKeyboardAttachmentSource(placement)} />
);
