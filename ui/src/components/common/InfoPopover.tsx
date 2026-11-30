/**
 * Clickable Info Popover Card Component.
 *
 * Implements:
 * - Circular trigger button with an outlined info icon in Aurora Yellow
 * - Subtle yellow hover glow/highlight without delayed browser tooltips or cursor-help
 * - Click-to-toggle card, rendered through the single document-body portal
 *   root (`app-ui-theme-instruct.md` Section 7 (4)) 24 px inside
 *   the 3D viewport's left edge (slid right to clear the edit bar when the bar is mounted), vertically centred
 *   on it, above every layer including modal overlays --
 *   never anchored at the trigger, never clipped by an ancestor's
 *   `overflow-hidden`. One popover open at a time app-wide.
 * - Cobalt Blue border, Forest Surface background
 * - Representative yellow circular (i) badge in top-left corner alongside title
 * - Balanced card shape (w-72) with clean typography
 * - Dismissal on click outside (trigger or card) or Escape key
 *
 * Strictly zero emojis. 100% strict TypeScript. Pure 7-bit ASCII.
 */

import React, { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { OverlayCloseButton } from './OverlayCloseButton';
import {
  getCurrentInfoPopoverOpenId,
  getInfoPopoverPortalRoot,
  requestCloseInfoPopover,
  requestOpenInfoPopover,
  subscribeInfoPopoverOpenId,
} from './InfoPopover.portalStore';
import { measureCardPosition, CARD_INSET_PX } from './InfoPopover.placement';

interface InfoPopoverProps {
  id?: string;
  title?: string;
  content?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  iconClassName?: string;
  ariaLabel?: string;
}

export const InfoPopover: React.FC<InfoPopoverProps> = ({
  id,
  title,
  content,
  children,
  className = '',
  iconClassName = 'w-3.5 h-3.5',
  ariaLabel,
}) => {
  const instanceId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const openId = useSyncExternalStore(
    subscribeInfoPopoverOpenId,
    getCurrentInfoPopoverOpenId,
    getCurrentInfoPopoverOpenId
  );
  const isOpen = openId === instanceId;
  const [cardPos, setCardPos] = useState<{ left: number; top: number } | null>(null);

  // Measure the viewport when the card opens and on every window resize.
  useLayoutEffect(() => {
    if (!isOpen) return;
    const place = () => setCardPos(measureCardPosition(cardRef.current?.offsetHeight ?? 0));
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [isOpen]);

  // Close on click outside either the trigger or the portaled card.
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target)) return;
      if (cardRef.current?.contains(target)) return;
      requestCloseInfoPopover(instanceId);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen, instanceId]);

  // Close on Escape.
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') requestCloseInfoPopover(instanceId);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, instanceId]);

  // Never leave the singleton store pointing at an unmounted instance.
  useEffect(() => {
    return () => requestCloseInfoPopover(instanceId);
  }, [instanceId]);

  return (
    <div className={`relative inline-flex items-center ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (isOpen) {
            requestCloseInfoPopover(instanceId);
          } else {
            requestOpenInfoPopover(instanceId);
          }
        }}
        aria-label={ariaLabel || (title ? `${title} info` : 'Information')}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className={`p-0.5 rounded-full text-aurora hover:text-aurora hover:bg-aurora/10 hover:shadow-nordic-amber focus:outline-none focus:ring-1 focus:ring-aurora/50 transition cursor-pointer flex items-center justify-center flex-shrink-0 ${
          isOpen ? 'bg-aurora/15 shadow-nordic-amber' : ''
        }`}
      >
        <Info className={iconClassName} />
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={cardRef}
            role="dialog"
            aria-modal="false"
            onClick={(e) => e.stopPropagation()}
            style={{ left: cardPos?.left ?? CARD_INSET_PX, top: cardPos?.top ?? 0 }}
            className={`fixed z-[1000] w-72 p-3 rounded-xl bg-forest-surface/95 backdrop-blur-md border border-cobalt/40 shadow-xl text-pastel text-xs leading-relaxed font-sans`}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-cobalt/20">
              <div className="flex items-center gap-2">
                <div className="w-4 h-4 rounded-full bg-aurora/15 border border-aurora/60 text-aurora flex items-center justify-center text-2xs font-mono font-bold flex-shrink-0">
                  i
                </div>
                {title && (
                  <span className="font-bold text-pastel text-xs font-sans tracking-wide">
                    {title}
                  </span>
                )}
              </div>
              <OverlayCloseButton
                onClick={() => requestCloseInfoPopover(instanceId)}
                ariaLabel="Close"
                className="p-0.5"
                iconClassName="w-3.5 h-3.5"
              />
            </div>

            {/* Body Content */}
            <div className="text-pastel/90 text-xs leading-relaxed font-sans space-y-1.5">
              {content || children}
            </div>
          </div>,
          getInfoPopoverPortalRoot()
        )}
    </div>
  );
};
