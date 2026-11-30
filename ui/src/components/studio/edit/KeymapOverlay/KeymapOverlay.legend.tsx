/**
 * KeymapOverlay.legend -- under the matrix: what each non-standard key of the tab does. A standard key carries no
 * legend and is not listed. Each is named by what its key shape prints (an international key the keymap's language
 * places a character on, by that character).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { InfoPopover } from '@/components/common/InfoPopover';
import { qmkKeysOfTab, type QmkTabId } from '@/data/qmk';
import { LEGEND_INFO } from './KeymapOverlay.info';
import { useKeymapCharacters } from './KeymapOverlay.keyShape';
import { printedSymbol } from './KeymapOverlay.search';

interface KeymapLegendProps {
  tab: QmkTabId;
  lit: ReadonlySet<string>;
}

export const KeymapLegend: React.FC<KeymapLegendProps> = ({ tab, lit }) => {
  const characters = useKeymapCharacters();
  const entries = qmkKeysOfTab(tab).filter((k) => k.legend !== undefined);
  if (entries.length === 0) return null;
  return (
    <div className="bg-forest/60 border border-aurora/20 rounded-lg p-3 space-y-2 font-sans">
      <div className="flex items-center gap-1.5 text-2xs uppercase tracking-wider text-aurora font-bold">
        <span>Legend</span>
        <InfoPopover title="Legend" content={LEGEND_INFO} />
      </div>
      <dl className="grid gap-x-4 gap-y-1 text-xs-plus" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(18rem, 1fr))' }}>
        {entries.map((k) => (
          <div key={k.name} className="flex gap-2 min-w-0">
            <dt className={`shrink-0 font-bold ${lit.has(k.name) ? 'text-sage' : 'text-pastel'}`}>{printedSymbol(k, characters)}</dt>
            <dd className="min-w-0 text-wool">
              <span className="text-pastel">{k.label}</span>
              {': '}
              {k.legend}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
};
