/**
 * The preset badge: a 2D SVG wireframe thumbnail of a board or a thumb cluster, beside its badges (the name, the
 * key count, the author, the switch standards, the category), called from the badge generator through
 * `presetItemBadges`. The picture is drawn from the entry's own file: a board entry from its board file (a loaded
 * board object, or the file read for its id), a cluster entry from its cluster file.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo } from 'react';

import { Badge } from './Badge';
import { badgesNamed } from './boardBadges';
import {
  type SvgLayoutGeometry,
  boardSvgGeometryOf,
  clusterSvgGeometryOf,
} from './presetGeometryGenerators';
import { type PresetDropdownItem, isPresetClusterItem, presetItemBadges } from './presetItem';
import { useBoardFile } from './presetBoardFile';
import { TONE_OPTION, TONE_SELECTED } from './toneSteps';
import { DROPDOWN_TONE_CLASSES, type PresetDropdownTone } from './PresetSelectorDropdown.frame';
import { Check } from 'lucide-react';

const EMPTY_GEOMETRY: SvgLayoutGeometry = { switches: [], viewBox: '0 0 40 30' };

interface PresetSvgWireframeProps {
  geometry: SvgLayoutGeometry;
  isSelected: boolean;
  tone: PresetDropdownTone;
}

/** The wireframe's tone classes, written in full (the stylesheet reads whole class names): the thumbnail's border
 * resting and selected, a thumb's paint when selected, a key's paint resting and selected. */
const WIREFRAME_TONE_CLASSES: Record<PresetDropdownTone, { frame: string; frameOn: string; thumbOn: string; key: string; keyOn: string }> = {
  cobalt: { frame: 'border-cobalt/20', frameOn: 'border-cobalt/70', thumbOn: 'stroke-cobalt fill-cobalt/25', key: 'stroke-cobalt fill-cobalt/[0.12]', keyOn: 'stroke-pastel fill-cobalt/[0.12]' },
  amethyst: { frame: 'border-amethyst/20', frameOn: 'border-amethyst/70', thumbOn: 'stroke-amethyst fill-amethyst/25', key: 'stroke-amethyst fill-amethyst/[0.12]', keyOn: 'stroke-pastel fill-amethyst/[0.12]' },
};

/** The thumbnail's size, px. */
const WIREFRAME_WIDTH_PX = 64;
const WIREFRAME_HEIGHT_PX = 44;

/**
 * High-contrast 2D SVG vector wireframe thumbnail renderer.
 */
const PresetSvgWireframe: React.FC<PresetSvgWireframeProps> = ({ geometry, isSelected, tone }) => {
  const { switches, viewBox } = geometry;
  const wire = WIREFRAME_TONE_CLASSES[tone];

  return (
    <div
      className={`relative flex items-center justify-center rounded bg-forest border overflow-hidden shrink-0 transition-colors ${
        isSelected
          ? `${wire.frameOn} shadow-nordic-glow`
          : wire.frame
      }`}
      style={{ width: WIREFRAME_WIDTH_PX, height: WIREFRAME_HEIGHT_PX }}
    >
      <svg
        viewBox={viewBox}
        className="w-full h-full p-1 overflow-visible"
        preserveAspectRatio="xMidYMid meet"
      >
        {/* Switch Cutouts */}
        {switches.map((sw) => {
          // Topology's accents, as the 2D graph draws them: the dropdown's tone for a key and aurora for a thumb; a
          // selected badge turns its thumbs to the tone and lifts its keys to pastel.
          const paint = sw.isThumb
            ? isSelected
              ? wire.thumbOn
              : 'stroke-aurora fill-aurora/20'
            : isSelected
            ? wire.keyOn
            : wire.key;

          const strokeWidth = sw.isThumb ? 1.4 : 1.1;

          return (
            <g
              key={sw.id}
              transform={`translate(${sw.x}, ${sw.y}) rotate(${sw.rotationDeg})`}
            >
              <rect
                x={-sw.width / 2}
                y={-sw.height / 2}
                width={sw.width}
                height={sw.height}
                rx={1.8}
                className={paint}
                strokeWidth={strokeWidth}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
};

interface PresetDropdownBadgeProps {
  presetOrId: PresetDropdownItem;
  variant: 'compact' | 'dropdown-item';
  isSelected?: boolean;
  /** The tone of the dropdown the badge sits in: the selected row, the drawing and the check wear it. */
  tone: PresetDropdownTone;
  onClick?: () => void;
}

/**
 * All-in-one visual preset dropdown badge combining the SVG layout wireframe and the entry's badges.
 */
export const PresetDropdownBadge: React.FC<PresetDropdownBadgeProps> = ({
  presetOrId,
  variant,
  isSelected = false,
  tone,
  onClick,
}) => {
  const toneClasses = DROPDOWN_TONE_CLASSES[tone];
  const badges = useMemo(() => presetItemBadges(presetOrId), [presetOrId]);

  // A board id is read to its file; a board object and a cluster entry already hold theirs.
  const boardFile = useBoardFile(typeof presetOrId === 'string' ? presetOrId : null);

  const geometry = useMemo((): SvgLayoutGeometry => {
    if (isPresetClusterItem(presetOrId)) return clusterSvgGeometryOf(presetOrId.file, presetOrId.hand);
    const board = typeof presetOrId === 'string' ? boardFile : presetOrId;
    return board ? boardSvgGeometryOf(board) : EMPTY_GEOMETRY;
  }, [presetOrId, boardFile]);

  return (
    <div
      onClick={onClick}
      className={`flex items-center gap-3.5 w-full text-left transition-all ${
        onClick ? 'cursor-pointer' : ''
      } ${
        variant === 'dropdown-item'
          ? `p-2.5 rounded-lg ${
              isSelected
                ? `${toneClasses.chipOn} text-pastel ${TONE_SELECTED[tone]}`
                : `hover:bg-card/80 ${TONE_OPTION[tone]}`
            }`
          : ''
      }`}
    >
      <PresetSvgWireframe geometry={geometry} isSelected={isSelected} tone={tone} />
      <div className="flex-1 min-w-0 space-y-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="flex items-center gap-1.5 min-w-0">
            {badgesNamed(badges, 'name', 'project').map((b) => (
              <Badge key={b.name} badge={b} className={b.name === 'name' ? 'truncate min-w-0' : 'shrink-0'} />
            ))}
          </span>
          {isSelected && variant === 'dropdown-item' && (
            <Check className={`w-4 h-4 ${toneClasses.text} shrink-0`} />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {badgesNamed(badges, 'category', 'shape', 'keys', 'switch', 'author').map((b) => (
            <Badge key={`${b.name}-${b.value}`} badge={b} />
          ))}
        </div>
      </div>
    </div>
  );
};
