/**
 * KeyboardCanvas telemetry header bar: the board's badges (its name first), the geometry
 * health banner, and the heat-map legend chip and popout, in the canvas shell's overlay row
 * (`canvasShell.overlayRow.tsx`), which sets how the three fit the pane.
 *
 * Pure presentational: the board and the state it is shown in arrive as props, it reads no store itself; the
 * badges are called from the badge generator and nothing of the board is typed here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import type { LykillBoard } from '@/types/lykillBoard';
import { Badge } from '../../common/Badge';
import { type BadgeName, type BadgeShown, badgesNamed, generateBadges } from '../../common/boardBadges';
import type { ClearanceValidationReport } from '../validation/types';
import { GeometryHealthBanner } from '../validation';
import type { PoseReadoutSource } from '../validation/poseReadout';
import { ViewportVisibilityHUD } from '../ViewportVisibilityHUD';
import { CanvasShellOverlayRow } from '../canvasShell/canvasShell.overlayRow';
import { KeyboardCanvasHudPopout } from './KeyboardCanvas.hudPopout';

export interface KeyboardCanvasHeaderBarProps {
  /** The loaded board's file; `null` with no board loaded, and the board's badges are left out. */
  board: LykillBoard | null;
  /** How the board is shown (the mode, the switch in use, the keys and thumbs counted): the generator reads it, the bar types none of it. */
  shown: BadgeShown;
  viewportMode: string;
  validationReport: ClearanceValidationReport;
  geometryHealthBoardWarnings: string[];
  poseSource: PoseReadoutSource;
  onSelectKeyForHealth: (id: string) => void;
}

/** The board's badges the bar calls, in the order the generator gives them: the name first, then the mode, the counts, the layout and the switch. */
const BAR_BADGES: readonly BadgeName[] = ['name', 'shape', 'keys', 'thumbs', 'layout', 'switch'];

export const KeyboardCanvasHeaderBar: React.FC<KeyboardCanvasHeaderBarProps> = ({
  board,
  shown,
  viewportMode,
  validationReport,
  geometryHealthBoardWarnings,
  poseSource,
  onSelectKeyForHealth,
}) => {
  const badges = board ? badgesNamed(generateBadges(board, shown), ...BAR_BADGES) : [];
  return (
    <CanvasShellOverlayRow
      // The board's badges, its name first, wrapping inside the row's card; no card with no board.
      left={badges.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {badges.map((b) => <Badge key={`${b.name}-${b.value}`} badge={b} />)}
        </div>
      ) : undefined}
      centre={(
        <>
          <GeometryHealthBanner
            report={validationReport}
            boardWarnings={geometryHealthBoardWarnings}
            poseSource={poseSource}
            onSelectKey={onSelectKeyForHealth}
            linesSelectBodies
            acceptsCautions
            fitsBar
          />
          {/* Heat-map (thickness mode) legend chip and its popout, hung under the row as the drawer is */}
          <KeyboardCanvasHudPopout viewportMode={viewportMode} />
        </>
      )}
      right={<ViewportVisibilityHUD />}
    />
  );
};
