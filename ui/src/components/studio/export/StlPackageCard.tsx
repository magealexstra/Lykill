/**
 * StlPackageCard -- the Export tab's STL Print Package card: the case as a zip of binary STL meshes; on a welled board
 * the faceplate alone as a test fit (Print Faceplate for Sizing, shown only while a welled half is in play); and, at its
 * foot, the files that leave as they are, which the caller draws (`files`: Export board file, Export hand profile). The
 * caller owns the exports (their gate, their finishing and the blocking dialog); the card draws the buttons: the STL zip
 * and the faceplate wear the solids' sage. Single actions, so the card has nothing to reset.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { Armchair, Box, Triangle, Grid3x3, Layers } from 'lucide-react';
import { SliderCard } from '@/components/common/SliderCard';
import { FINISH_ON_EXPORT_NOTE } from '../production/production.finishBeforeExport';
import { ExportActionButton } from './ExportActionButton';

const CARD_INFO = `Download the case as a zip of binary STL meshes. The zip also carries the project file (.lykill.json), which reloads through Load in the header. ${FINISH_ON_EXPORT_NOTE}`;

/** The buttons' tooltip line: the zip carries the project file. */
const STL_BUNDLE_PROJECT_NOTE = 'The zip carries the project file (.lykill.json); reload it through Load in the header.';

/** Print Faceplate for Sizing's (i). */
const FACEPLATE_INFO = 'A fast print to check the switches\' fit before printing the whole case: each welled half\'s faceplate '
  + 'alone, the plate with its sockets set in, finished as the case is, without the walls, the hardware or the baseplate. '
  + 'One STL per half in a zip, with the project file; the manifest names them a test fit.';

/** Download Wrist Rest's (i). */
const WRIST_REST_INFO = 'Each wrist rest of the halves in Export Scope as a plain STL file, the same mesh the zip carries, '
  + 'without the case. It waits only for the rest itself: one that failed its checks or is still building holds it back; '
  + 'faults on the case do not.';

/** Download Tenting Wedge's (i). */
const TENTING_WEDGE_INFO = 'The tenting wedge of each half in Export Scope as a plain STL file, the same mesh the zip carries, '
  + 'without the case; a one-body board has the one wedge. It waits only for the wedge itself: one that failed its checks or is '
  + 'still building holds it back; faults on the case do not.';

interface StlPackageCardProps {
  onDownloadStl: () => void;
  /** The STL button is off: the export is running, the collisions bar holds a blocking failure, or no half can export. */
  stlDisabled: boolean;
  /** The collisions bar's line when it blocks the export, else null. */
  barBlock: string | null;
  /** Why the STL button is off when the bar does not block it (no half has a case to export), else null. */
  stlHold: string | null;
  /** The case is sculpted: its finish note joins the STL button's title. */
  onSculptedBoard: boolean;
  isExporting: boolean;
  /** The files that leave as they are (Export board file, Export hand profile), drawn at the card's foot. */
  files: React.ReactNode;
  /** Print Faceplate for Sizing: its action and whether it is off; `null` while no welled half is in play (no button). */
  faceplate: { onPrint: () => void; disabled: boolean } | null;
  /** Download Wrist Rest: its action and the reason the rest cannot be written now (`null` when it can); `null` while the rest is off (no button). */
  wristRest: { onDownload: () => void; hold: string | null } | null;
  /** Download Tenting Wedge: as the wrist rest's; `null` unless a flat board has its wedge on (no button). */
  tentingWedge: { onDownload: () => void; hold: string | null } | null;
}

export const StlPackageCard: React.FC<StlPackageCardProps> = ({ onDownloadStl, stlDisabled, barBlock, stlHold, onSculptedBoard, isExporting, files, faceplate, wristRest, tentingWedge }) => (
  <SliderCard title="STL Print Package" icon={Box} info={{ content: CARD_INFO }} colorTheme="rust">
    <ExportActionButton
      icon={Layers}
      tone="sage"
      name="Download STL"
      hint={barBlock ?? stlHold ?? 'High-Resolution Triangulated Meshes for Direct 3D Printing'}
      title={[...(barBlock !== null ? [barBlock] : []), ...(stlHold !== null ? [stlHold] : []), STL_BUNDLE_PROJECT_NOTE, ...(onSculptedBoard ? [FINISH_ON_EXPORT_NOTE] : [])].join(' | ')}
      onClick={onDownloadStl}
      disabled={stlDisabled}
      busy={isExporting}
    />
    {faceplate && (
      <ExportActionButton
        icon={Grid3x3}
        tone="sage"
        name="Print Faceplate for Sizing"
        hint={barBlock ?? 'The faceplate with its sockets, one STL per half, a test fit'}
        title={barBlock ?? undefined}
        info={FACEPLATE_INFO}
        onClick={faceplate.onPrint}
        disabled={faceplate.disabled}
        busy={isExporting}
      />
    )}
    {wristRest && (
      <ExportActionButton
        icon={Armchair}
        tone="sage"
        name="Download Wrist Rest"
        hint={wristRest.hold ?? 'Each wrist rest as a plain STL file of its own'}
        title={wristRest.hold ?? undefined}
        info={WRIST_REST_INFO}
        onClick={wristRest.onDownload}
        disabled={wristRest.hold !== null || isExporting}
        busy={isExporting}
      />
    )}
    {tentingWedge && (
      <ExportActionButton
        icon={Triangle}
        tone="sage"
        name="Download Tenting Wedge"
        hint={tentingWedge.hold ?? 'Each tenting wedge as a plain STL file of its own'}
        title={tentingWedge.hold ?? undefined}
        info={TENTING_WEDGE_INFO}
        onClick={tentingWedge.onDownload}
        disabled={tentingWedge.hold !== null || isExporting}
        busy={isExporting}
      />
    )}
    {files}
  </SliderCard>
);
