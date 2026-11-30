/**
 * BillOfMaterialsCard -- the Export tab's Bill of Materials card: the live tally of the physical parts the board in
 * play takes. A readout, so the card has nothing to reset; the table is
 * the hardware's glacier inside the card's rust frame. The bumpers row shows where the board has bumpers and the
 * camera boss row where it has the boss; a board without either shows neither.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { PackageCheck } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { THEME_CLASSES } from '@/components/common/SliderCard.theme';

const CARD_INFO = 'Live tally of physical components required for fabrication, including keys, diodes, fasteners, and controller hardware.';

interface BillOfMaterialsCardProps {
  switchType: string;
  fastenerSize: string;
  keyCount: number;
  fastenerCount: number;
  controller: string;
  /** The bumpers the baseplates carry, or null before the baseplates are built; the row is not drawn for a board without bumpers. */
  bumperCount: number | null;
  hasBumpers: boolean;
  hasTripodMount: boolean;
}

const Row: React.FC<{ label: string; value: string; upper?: boolean }> = ({ label, value, upper = false }) => (
  <div className="flex justify-between items-center">
    <span className="text-wool font-mono text-xs">{label}</span>
    <span className={`text-pastel font-mono font-bold${upper ? ' uppercase' : ''}`}>{value}</span>
  </div>
);

export const BillOfMaterialsCard: React.FC<BillOfMaterialsCardProps> = ({
  switchType, fastenerSize, keyCount, fastenerCount, controller, bumperCount, hasBumpers, hasTripodMount,
}) => (
  <SliderCard title="Bill of Materials & Manifest" icon={PackageCheck} info={{ title: 'Bill of Materials', content: CARD_INFO }} colorTheme="rust">
    <div className={`bg-forest/60 border ${THEME_CLASSES.glacier.group} rounded-lg p-3 space-y-2 text-xs font-mono`}>
      <Row label={`Key Switches (${switchType}):`} value={`${keyCount} units`} />
      <Row label="Switch Diodes (1N4148):" value={`${keyCount} units`} />
      <Row label={`Heat-Set Brass Inserts (${fastenerSize}):`} value={`${fastenerCount} units`} />
      <Row label="Controller Tray:" value={controller} upper />
      {(hasBumpers || (bumperCount ?? 0) > 0) && <Row label="Silicone Anti-Slip Bumpers:" value={`${bumperCount ?? '--'} pcs`} />}
      {hasTripodMount && <Row label="Camera Boss Mount:" value={'1/4"-20 UNC'} />}
    </div>
  </SliderCard>
);
