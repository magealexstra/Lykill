/**
 * TentingWedgeTexture -- the Base tab's Material and Finish card for the tenting wedge (`common/MaterialFinishCard`):
 * the wedge wears the case's texture until one of the one list is picked for it; the leading "Follows the case" row
 * puts it back to following, drawn with the case's swatch. Drawn only while the wedge is on, as the wedge card's own
 * controls are. The Reset puts the wedge back to following the case.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { INITIAL_KEYBOARD_STATE } from '@/stores/initialKeyboardState';
import { MaterialFinishCard } from '@/components/common/MaterialFinishCard';

const WEDGE_DETAIL = 'The wedge is drawn in the case\'s texture until one is picked here; Follows the case returns it to following.';

export const TentingWedgeTexture: React.FC = () => {
  const showTentingWedge = useKeyboardStore((s) => s.showTentingWedge);
  const texture = useKeyboardStore((s) => s.tentingWedgeTexture);
  const caseMaterial = useKeyboardStore((s) => s.caseMaterial);
  const updateParams = useKeyboardStore((s) => s.updateParams);
  if (!showTentingWedge) return null;
  return (
    <MaterialFinishCard
      value={texture}
      follows={caseMaterial}
      onPick={(id) => updateParams({ tentingWedgeTexture: id })}
      detail={WEDGE_DETAIL}
      onReset={() => updateParams({ tentingWedgeTexture: INITIAL_KEYBOARD_STATE.tentingWedgeTexture })}
    />
  );
};
