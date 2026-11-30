/**
 * The header's Credits button: it opens the Credits and licenses window (`CreditsModal`), in both versions. The window
 * and its records are fetched when the button is first pressed, so they are no part of the first script.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { Suspense, useState } from 'react';
import { Scale } from 'lucide-react';
import { TONE_HOVER } from '@/components/common/toneSteps';

const CreditsModal = React.lazy(() => import('./CreditsModal').then((m) => ({ default: m.CreditsModal })));

/** `iconOnly`: the header has no room for the word (`AppHeader`); the button keeps its title and its label. */
export const CreditsButton: React.FC<{ iconOnly?: boolean }> = ({ iconOnly = false }) => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Credits and licenses: whose work Lykill ships, and under what terms"
        aria-label="Credits and licenses"
        className={`flex items-center gap-1 px-2 py-1 rounded-lg bg-form border border-glacier/25 ${TONE_HOVER.cobalt} text-xs font-mono text-wool hover:text-pastel transition shadow-sm`}
      >
        <Scale className="w-3.5 h-3.5 text-cobalt" />
        {!iconOnly && <span className="hidden sm:inline">Credits</span>}
      </button>
      {open && (
        <Suspense fallback={null}>
          <CreditsModal onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
};
