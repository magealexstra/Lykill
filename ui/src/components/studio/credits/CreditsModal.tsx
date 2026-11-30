/**
 * The Credits and licenses window: whose work Lykill ships and under what terms, opened from the header
 * (`CreditsButton`) in both versions. It lies over the whole app as the other windows do (the scrim, the card, the
 * shared red X; Escape and a click on the scrim close it too) and fills the screen it is given at any width; its body
 * scrolls. Every row is read from the records (`credits.records.ts`, `credits.useLibraries.ts`); the window types in
 * only its headings and the sentences that say what a section is. A record with a gap is drawn with the gap marked.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import { OverlayCloseButton } from '@/components/common/OverlayCloseButton';
import { TONE_FRAME, TONE_SELECTED } from '@/components/common/toneSteps';
import {
  FONT_ROWS,
  KEYCAP_ROWS,
  LAYOUT_BOARD_ROWS,
  OTHER_PART_GROUPS,
  OWN_LICENSE,
  OWN_PARTS,
  PCB_BOARD_ROWS,
} from './credits.records';
import { BoardRows, FontRows, LibraryRows, LicenseTextBlock, PartRows, Section } from './CreditsModal.sections';
import { useLibraries } from './credits.useLibraries';

/** The window's tone: the system cobalt, as it belongs to no stage. */
const TONE = 'cobalt';

const titleCase = (text: string): string => text.replace(/[-_]/g, ' ').replace(/(^|\s)([a-z])/g, (_m, lead: string, letter: string) => lead + letter.toUpperCase());

interface CreditsModalProps {
  onClose: () => void;
}

export const CreditsModal: React.FC<CreditsModalProps> = ({ onClose }) => {
  const libraries = useLibraries();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const otherPartCount = OTHER_PART_GROUPS.reduce((sum, group) => sum + group.rows.length, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-modal-title"
      className="fixed inset-0 z-50 flex p-2 sm:p-4 bg-void/75 backdrop-blur-xs"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={`flex flex-col w-full h-full min-w-0 rounded-xl bg-void ${TONE_SELECTED[TONE]} shadow-2xl overflow-hidden select-text`}>
        <div className={`shrink-0 flex items-center justify-between gap-3 border-b ${TONE_FRAME[TONE].group} bg-forest-surface px-4 py-3`}>
          <h2 id="credits-modal-title" className="min-w-0 text-pastel font-mono font-bold text-base uppercase tracking-wider">
            Credits and licenses
          </h2>
          <OverlayCloseButton onClick={onClose} />
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4">
          <Section title="Lykill">
            <p className="text-xs text-pastel font-sans leading-relaxed">
              Lykill is free software under the GNU Affero General Public License, version 3 (AGPL-3.0). Its source is
              public, and the license text is the LICENSE file at the root of the source.
            </p>
            {OWN_LICENSE !== null
              ? <LicenseTextBlock license={OWN_LICENSE} />
              : <p className="text-xs text-coral font-mono">The source this copy was built from holds no LICENSE file at its root.</p>}
            <p className="text-xs text-wool font-sans leading-relaxed">
              The boards, the part models, the fonts and the libraries below are other people&apos;s work, or made from
              it, each under its own terms. Every line is read from the record that travels with the file it names.
            </p>
          </Section>

          <Section title="PCB boards" count={PCB_BOARD_ROWS.length} note="Each board's PCB, from its designer's published files. The license and the revision are the ones the board's record names.">
            <BoardRows rows={PCB_BOARD_ROWS} />
          </Section>

          <Section title="Layout boards" count={LAYOUT_BOARD_ROWS.length} note="Key positions and keymaps, from the sources each board's record names.">
            <BoardRows rows={LAYOUT_BOARD_ROWS} />
          </Section>

          <Section title="Part models" count={otherPartCount + OWN_PARTS.names.length} note="The models of the parts a board carries. A part that ships no model is not listed.">
            {OTHER_PART_GROUPS.map((group) => (
              <div key={group.category} className="space-y-2">
                <h4 className="text-xs-plus font-mono font-semibold uppercase tracking-wider text-wool">{titleCase(group.category)}</h4>
                <PartRows rows={group.rows} />
              </div>
            ))}
            <div className={`bg-forest/60 border ${TONE_FRAME[TONE].group} rounded-lg p-3 space-y-1.5`}>
              <h4 className="text-xs-plus font-mono font-semibold uppercase tracking-wider text-wool">Lykill&apos;s own models ({OWN_PARTS.names.length})</h4>
              <p className="text-xs text-pastel font-sans leading-relaxed">{OWN_PARTS.names.join(', ')}.</p>
              <p className="text-xs text-wool font-sans leading-relaxed">
                Drawn by the project&apos;s author. License, as their records give it: {OWN_PARTS.licenses.join('; ')}.
              </p>
            </div>
          </Section>

          <Section title="Keycap models" count={KEYCAP_ROWS.length} note="One row per keycap profile; each profile ships a model per key size.">
            <PartRows rows={KEYCAP_ROWS} />
          </Section>

          <Section title="Fonts" count={FONT_ROWS.length} note="The typefaces of the interface, the key legends and the printed gauge text, each with the license text that ships beside it.">
            <FontRows rows={FONT_ROWS} />
          </Section>

          <Section title="Libraries" count={libraries.kind === 'ready' ? libraries.list.libraries.length : undefined} note="The software packages built into this copy. The list and the full license texts are written by the build from the packages it bundled.">
            <LibraryRows state={libraries} />
          </Section>
        </div>
      </div>
    </div>
  );
};
