/**
 * PartPickerModal.hole.tsx -- THE CREATE HOLE chip's card: the Cutter's settings for a hole and its place.
 *
 * One card (`common/SliderCard`, in the tool theme's action tone): the SHAPE (a circle or a square) and the FACE the dot starts on,
 * each a choice group, and ONE SIZE slider, 1 to 30 mm in whole steps (a circle's diameter, a square's side: the hole
 * the print should have, the cut allowing its clearance on it). With a hole selected in the viewport the card shows
 * that hole and its shape and size write it (one undo step each); Place Hole adds a new one, Remove takes the selected
 * one off. Place Hole puts the CENTRE DOT where a new hole starts on its face, selects it and closes the picker: the dot
 * is then moved in the viewport by its drag or the gizmo, or stepped by the Edit menu's DOF card.
 * WITH A MARK SELECTED (`useSelectedMarkCentre`) the dot starts at the mark's centre projected onto the chosen face
 * (`holes.frames.ts` `holeStartAtMark`), the mirror half's at the mirror of that centre; with none, where the face starts one.
 *
 * THE HOLE SEAM (`PickerHoleSeam`): the card reads and writes one seam, the source's where the picker is handed one (a
 * craft's, `studio/craft/craftPickerSource.ts`: the face is the panel the craft has chosen, each act one undo step of
 * the craft's history), else the keyboard's (`useKeyboardHoleSeam`): the faces the shown board has built on a half the
 * header's scope names (the plate's face, a wall, the base; one it has not built is hidden), a new hole on each such
 * half where its face starts one (`holes/holes.frames.ts` `holeStartOf`), the mirror with it while the scope is both
 * halves.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useMemo, useState } from 'react';
import { SliderCard } from '@/components/common/SliderCard';
import { TONE_BORDER, TONE_DISABLED, TONE_HOVER, TONE_HOVER_TEXT, TONE_OPTION, TONE_SELECTED, TONE_TEXT, TOOL_THEME } from '@/components/common/toneSteps';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { useBoardStore } from '@/stores/boardStore';
import { borderSidesOf, isSingleBodyBoard } from '../flat/flatEdits/flatEdits.store';
import { hasHoleFace, holeStartAtMark, holeStartOf, useHoleFrames } from '../holes/holes.frames';
import { usePcbZones } from '../pcb/pcbZones.hooks';
import { HOLE_SIZE_RANGE_MM, type HolePlace, type HoleShape, type HoleSurface } from '@/types/keyboardTypes.holes';
import type { HalfSide } from '@/types/keyboardTypes.flatEdits';

/** The Create Hole card wears the tool theme: Place Hole an action, the chosen shape or face the active tone, Remove the danger tone. */
const { action: ACTION, active: ACTIVE, danger: DANGER } = TOOL_THEME;

const CARD_INFO = 'A hole through one surface: choose its shape, its size and the face it starts on, then Place Hole. '
  + 'Its dot stands on that face: drag it, or step it in the Edit menu. With a mark selected, the dot starts at the mark\'s centre. The hole cuts that surface alone; a boss, a block, a socket or a leg standing in it is left whole. '
  + 'The size is the hole cut, exactly.';

const SHAPES: readonly { id: HoleShape; label: string }[] = [{ id: 'circle', label: 'Circle' }, { id: 'square', label: 'Square' }];
const FACES: readonly { id: HoleSurface; label: string }[] = [{ id: 'plate', label: 'Plate' }, { id: 'wall', label: 'Wall' }, { id: 'base', label: 'Base' }];
const DEFAULT_SIZE_MM = 5;

/** A hole's shape and size. */
interface HoleShapeSize {
  shape: HoleShape;
  sizeMm: number;
}

/** THE HOLE SEAM (see the header): what the card shows and what its controls do. */
export interface PickerHoleSeam {
  /** The faces a new hole may start on, and the one chosen. */
  faces: readonly { id: string; label: string }[];
  face: string;
  chooseFace: (id: string) => void;
  /** The selected hole, or null. */
  selected: ({ id: string } & HoleShapeSize) | null;
  /** The card's shape and size for the next hole. */
  draft: HoleShapeSize;
  /** The card's shape or size set; with a hole selected, that hole's too, one undo step. */
  setShape: (shape: Partial<HoleShapeSize>) => void;
  /** A new hole on the chosen face, selected. */
  place: () => void;
  /** The selected hole taken off. */
  remove: () => void;
}

/** The mark selected in the viewport (`selectedZone`) and its centre in its half's frame (a one-body board's mark is
 * its left half's); null with none, and while the mark's zones load. THE ONE READ of the selected mark's centre: the zone
 * is found through `usePcbZones`, as the Markup card finds it (`PcbZoneCard.tsx`). */
function useSelectedMarkCentre(): { side: HalfSide; x: number; y: number } | null {
  const zone = useKeyboardStore((s) => s.selectedZone);
  const zones = usePcbZones(zone?.side ?? 'left');
  return useMemo(() => {
    const found = zone && zones.find((z) => z.kind === zone.kind && z.id === zone.id);
    return zone && found ? { side: zone.side === 'right' ? 'right' : 'left', x: found.x, y: found.y } : null;
  }, [zone, zones]);
}

/** The keyboard's hole seam (see the header). */
function useKeyboardHoleSeam(): PickerHoleSeam {
  const draft = useKeyboardStore((s) => s.holeDraft);
  const selected = useKeyboardStore((s) => s.selectedHole);
  const hole = useKeyboardStore((s) => (selected ? s.holes.find((h) => h.side === selected.side && h.id === selected.id) ?? null : null));
  const scope = useKeyboardStore((s) => s.activeBorderSide);
  const singleBody = useBoardStore((b) => isSingleBodyBoard(b.activeBoard));
  const frames = useHoleFrames();
  const mark = useSelectedMarkCentre();
  const halves = borderSidesOf(scope, singleBody);
  const store = useKeyboardStore.getState;
  return {
    faces: FACES.filter((f) => halves.some((h) => hasHoleFace(frames[h], f.id))),
    face: draft.surface,
    chooseFace: (id) => store().setHoleDraft({ surface: id as HoleSurface }),
    selected: hole,
    draft,
    setShape: (shape) => store().setHoleDraft(shape),
    place: () => {
      const at: Partial<Record<HalfSide, HolePlace>> = {};
      for (const h of halves) {
        const aimed = mark && holeStartAtMark(frames[h], draft.surface, { x: h === mark.side ? mark.x : -mark.x, y: mark.y });
        const start = aimed ?? holeStartOf(frames[h], draft.surface, draft);
        if (start) at[h] = start;
      }
      store().addHole(at);
    },
    remove: () => store().removeSelectedHole(),
  };
}

const optionClass = (on: boolean): string =>
  `flex-1 py-1.5 px-2 rounded-md font-mono text-xs transition cursor-pointer ${on ? `${TONE_SELECTED[ACTIVE]} ${TONE_TEXT[ACTIVE]}` : TONE_OPTION[ACTION]}`;

export const HoleChipCard: React.FC<{ onClose: () => void; seam?: PickerHoleSeam }> = ({ onClose, seam }) => {
  const keyboardSeam = useKeyboardHoleSeam();
  const { faces, face, selected: hole, draft, chooseFace, setShape, place, remove } = seam ?? keyboardSeam;
  const [dragged, setDragged] = useState<number | null>(null);

  const shape = hole?.shape ?? draft.shape;
  const sizeMm = hole?.sizeMm ?? draft.sizeMm;
  const canPlace = faces.some((f) => f.id === face);

  return (
    <SliderCard
      title={hole ? `Hole ${hole.id}` : 'Create Hole'}
      info={{ title: 'Create Hole', content: CARD_INFO }}
      colorTheme={ACTION}
      lead={(
        <div className="space-y-2">
          <div className="flex gap-1.5" role="group" aria-label="Shape">
            {SHAPES.map((s) => (
              <button key={s.id} type="button" className={optionClass(shape === s.id)} onClick={() => setShape({ shape: s.id })}>{s.label}</button>
            ))}
          </div>
          {faces.length > 0 && (
            <div className="flex gap-1.5" role="group" aria-label="Face">
              {faces.map((f) => (
                <button key={f.id} type="button" className={optionClass(face === f.id)} onClick={() => chooseFace(f.id)}>{f.label}</button>
              ))}
            </div>
          )}
        </div>
      )}
      sliders={[{
        id: 'hole:size', label: shape === 'square' ? 'Side' : 'Diameter', value: dragged ?? sizeMm, unit: 'mm', decimals: 0,
        ...HOLE_SIZE_RANGE_MM, declared: DEFAULT_SIZE_MM,
        onChange: (mm) => setDragged(mm),
        onCommit: (mm) => {
          setDragged(null);
          setShape({ sizeMm: mm });
        },
      }]}
      onReset={() => setShape({ shape: 'circle', sizeMm: DEFAULT_SIZE_MM })}
      resetDisabled={shape === 'circle' && sizeMm === DEFAULT_SIZE_MM}
    >
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!canPlace}
          onClick={() => {
            place();
            onClose();
          }}
          title={canPlace ? 'Place a new hole on the chosen face; its dot is then moved in the viewport' : 'The shown board has not built that face yet'}
          className={`flex-1 py-2 px-3 rounded-lg font-mono text-xs uppercase tracking-wider ${TONE_BORDER[ACTION]} ${TONE_HOVER[ACTION]} ${TONE_DISABLED} text-wool ${TONE_HOVER_TEXT[ACTION]} transition`}
        >
          Place Hole
        </button>
        {hole && (
          <button
            type="button"
            onClick={remove}
            title={`Take hole ${hole.id} off`}
            className={`py-2 px-3 rounded-lg font-mono text-xs uppercase tracking-wider ${TONE_BORDER[DANGER]} ${TONE_HOVER[DANGER]} ${TONE_TEXT[DANGER]} transition`}
          >
            Remove
          </button>
        )}
      </div>
    </SliderCard>
  );
};
