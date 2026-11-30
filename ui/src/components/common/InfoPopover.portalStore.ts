/**
 * InfoPopover portal root and single-open store (`app-ui-theme-instruct.md` Section 7 (4)).
 *
 * Every popover card renders through ONE portal root mounted at the document body, never inside the trigger's
 * own DOM subtree, so nothing can clip it; the card stands at the viewport's left edge
 * (`InfoPopover.placement.ts`), not at its (i) icon. One popover is open at a time.
 *
 * `getInfoPopoverPortalRoot` lazily creates and memoizes a single `<div id="info-popover-portal-root">` appended
 * directly to `document.body`; every `InfoPopover` instance portals its card into this node. The open/close store
 * is a tiny external store (module-level singleton, read via `useSyncExternalStore`) holding the one instance id
 * that is open; a request to open another closes the one before, with no shared React context.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

const PORTAL_ROOT_ID = 'info-popover-portal-root';

let portalRoot: HTMLDivElement | null = null;

/** Lazily creates (once) and returns the single document-body portal root every InfoPopover card renders into. */
export function getInfoPopoverPortalRoot(): HTMLDivElement {
  if (portalRoot && document.body.contains(portalRoot)) {
    return portalRoot;
  }
  const existing = document.getElementById(PORTAL_ROOT_ID);
  if (existing instanceof HTMLDivElement) {
    portalRoot = existing;
    return portalRoot;
  }
  const created = document.createElement('div');
  created.id = PORTAL_ROOT_ID;
  document.body.appendChild(created);
  portalRoot = created;
  return portalRoot;
}

type OpenIdListener = (openId: string | null) => void;

let currentOpenId: string | null = null;
const listeners = new Set<OpenIdListener>();

function notify(): void {
  for (const listener of listeners) listener(currentOpenId);
}

/** Opens the popover identified by `id`; the one open before it closes (one open at a time). */
export function requestOpenInfoPopover(id: string): void {
  if (currentOpenId === id) return;
  currentOpenId = id;
  notify();
}

/** Closes the popover identified by `id`. A no-op if a different popover is the one currently open. */
export function requestCloseInfoPopover(id: string): void {
  if (currentOpenId !== id) return;
  currentOpenId = null;
  notify();
}

/** Subscribes to open-id changes; returns an unsubscribe function (the `useSyncExternalStore` subscribe contract). */
export function subscribeInfoPopoverOpenId(listener: OpenIdListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The currently open popover's instance id, or `null` if none is open (the `useSyncExternalStore` snapshot contract). */
export function getCurrentInfoPopoverOpenId(): string | null {
  return currentOpenId;
}
