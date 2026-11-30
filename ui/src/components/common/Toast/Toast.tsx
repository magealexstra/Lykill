/**
 * Toast -- draws the toast store's notice at the foot of the viewport, centred, over the canvas. It leaves by itself
 * (`TOAST_DURATION_MS`) and on a click. Mounted once, inside the viewport's pane. Theme tokens only.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React, { useEffect } from 'react';
import { CircleCheck, CircleAlert } from 'lucide-react';
import { clearToast, TOAST_DURATION_MS, useToastStore } from './toast.store';

export const Toast: React.FC = () => {
  const notice = useToastStore((s) => s.notice);
  const id = notice?.id;
  const kind = notice?.kind;
  const durationMs = notice?.durationMs;

  useEffect(() => {
    if (id === undefined || kind === undefined) return undefined;
    const timer = window.setTimeout(clearToast, durationMs ?? TOAST_DURATION_MS[kind]);
    return () => window.clearTimeout(timer);
  }, [id, kind, durationMs]);

  if (!notice) return null;
  const failed = notice.kind === 'failed';
  const Icon = failed ? CircleAlert : CircleCheck;
  return (
    <div className="absolute inset-x-0 bottom-6 z-50 flex justify-center px-4 pointer-events-none">
      <div
        role={failed ? 'alert' : 'status'}
        onClick={clearToast}
        className={`pointer-events-auto flex items-center gap-2 min-w-0 max-w-full px-3 py-2 rounded-lg bg-forest-surface border shadow-xl `
          + `text-xs font-mono font-semibold text-pastel cursor-pointer select-none ${failed ? 'border-coral/60' : 'border-sage/60'}`}
      >
        <Icon className={`w-4 h-4 shrink-0 ${failed ? 'text-coral' : 'text-sage'}`} />
        <span className="min-w-0 break-words">{notice.text}</span>
      </div>
    </div>
  );
};
