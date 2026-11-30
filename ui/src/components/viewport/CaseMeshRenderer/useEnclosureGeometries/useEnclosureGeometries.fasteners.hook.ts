/**
 * useEnclosureGeometries.fasteners.hook -- the fasteners stage: the key the halves' checks are made under, and the user's
 * own faceplate and baseplate placements.
 */
import { useMemo } from 'react';
import type { CaseFastenerLocation } from '../../enclosure';
import type { UseEnclosureGeometriesProps } from './useEnclosureGeometries.types';
import type { HalfGrownOutline } from './useEnclosureGeometries.outlineGrowth.hook';

export type HalfFastenerInputs = ReturnType<typeof useHalfFastenerInputs>;

export function useHalfFastenerInputs(props: UseEnclosureGeometriesProps, grown: HalfGrownOutline) {
  const { side, fastenerPositions, baseplateFastenerPositions } = props;
  const { halvesKey, growth } = grown;

  // The faceplate's one placement is stored in the left half's frame; a right half takes it mirrored in x.
  const explicitFasteners: CaseFastenerLocation[] | undefined = useMemo(() => {
    if (!fastenerPositions || fastenerPositions.length === 0) return undefined;
    return fastenerPositions.map((f) => ({
      x: side === 'right' ? -f.x : f.x,
      y: f.y,
      style: f.style,
    }));
  }, [fastenerPositions, side]);
  // What the halves' keep-out checks are made under, alike on both halves (`useEnclosureGeometries.fastenerPublish.ts`):
  // the board, every setting both halves are given, the growth and the faceplate placement. A half never meets its floor
  // on the check of another board, setting or placement, not even for a moment.
  const carryKey = `${halvesKey}|grow:${growth.growthMm.toFixed(1)}|place:${JSON.stringify(fastenerPositions ?? null)}`;

  // The baseplate's own placement, the same way.
  const explicitBaseplateFasteners: CaseFastenerLocation[] | undefined = useMemo(
    () => (baseplateFastenerPositions && baseplateFastenerPositions.length > 0
      ? baseplateFastenerPositions.map((f) => ({ x: f.x, y: f.y, style: f.style }))
      : undefined),
    [baseplateFastenerPositions]
  );

  return { carryKey, explicitFasteners, explicitBaseplateFasteners };
}
