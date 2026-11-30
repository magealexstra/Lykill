/**
 * THE BOX DRAG of the viewport, over a PCB's model in Markup: a left drag on the canvas draws a box, and on the release
 * the items whose middles stand inside it on the working face become the selection (`selectPcbItems`), or with Ctrl
 * (Cmd on a Mac) held join it. A box over nothing, held without Ctrl, clears the PCB's marks and items from the
 * selection. The switches have no box of their own: this is the one, and a later target joins it as each half's items
 * do (a `BoxTarget`).
 *
 * Each half's marks layer (`pcbZones.view.tsx`) gives a target while Markup is on; the first target installs the
 * listeners on the canvas and the last one gone takes them off. A selection holds one half: a box over two halves takes
 * the half with the most items in it, and says in the log what it left. A press that travels no more than
 * `BOX_START_PX` is a click, which the marks layer reads; a drag never reaches the click (`useKeyPointerHandlers`
 * refuses a press that travelled) nor the canvas's missed click (Fiber's, under 2 px).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { useKeyboardStore } from '@/stores/keyboardStore';
import { appendLog } from '@/stores/logStore';
import type { LykillSide } from '@/types/lykillBoard.side';

/** A press becomes a box once it travels more than this, CSS px. */
const BOX_START_PX = 4;

/** A box in client px. */
interface ClientBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A half's items inside `box`, given the canvas's own box. */
export type BoxTarget = (box: ClientBox, canvas: DOMRect) => { side: LykillSide; ids: string[] };

const targets = new Set<BoxTarget>();

/** The box's outline on the page while it is drawn. */
function boxElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, {
    position: 'fixed',
    pointerEvents: 'none',
    zIndex: '60',
    border: '1px dashed var(--pcb-zone-selected)',
    background: 'color-mix(in srgb, var(--pcb-zone-selected) 12%, transparent)',
  });
  return el;
}

/** The selection the box writes from what every target holds inside it (see the header). */
function release(box: ClientBox, canvas: DOMRect, add: boolean): void {
  const found = [...targets].map((target) => target(box, canvas)).filter((half) => half.ids.length > 0)
    .sort((a, b) => b.ids.length - a.ids.length);
  const k = useKeyboardStore.getState();
  const [taken, ...left] = found;
  if (!taken) {
    if (!add) k.selectZone(null);
    return;
  }
  k.selectPcbItems(taken.side, taken.ids, add);
  if (left.length > 0) {
    appendLog({
      level: 'note',
      source: 'engine',
      message: `The box took the ${taken.ids.length} items of the ${taken.side} half and left ${left.map((half) => `${half.ids.length} of the ${half.side}`).join(', ')}: a selection holds one half.`,
    });
  }
}

/** Installs the box on `element`; answers the uninstall. */
function install(element: HTMLElement): () => void {
  let press: { x: number; y: number; outline: HTMLDivElement | null } | null = null;
  const boxOf = (e: PointerEvent): ClientBox => {
    const start = press ?? { x: e.clientX, y: e.clientY };
    return {
      left: Math.min(start.x, e.clientX), top: Math.min(start.y, e.clientY),
      right: Math.max(start.x, e.clientX), bottom: Math.max(start.y, e.clientY),
    };
  };
  const onMove = (e: PointerEvent): void => {
    if (!press) return;
    if (!press.outline && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= BOX_START_PX) return;
    if (!press.outline) press.outline = document.body.appendChild(boxElement());
    const box = boxOf(e);
    Object.assign(press.outline.style, {
      left: `${box.left}px`, top: `${box.top}px`, width: `${box.right - box.left}px`, height: `${box.bottom - box.top}px`,
    });
  };
  const onUp = (e: PointerEvent): void => {
    const held = press;
    const box = boxOf(e);
    press = null;
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    if (!held?.outline) return;
    held.outline.remove();
    release(box, element.getBoundingClientRect(), e.ctrlKey || e.metaKey);
  };
  const onDown = (e: PointerEvent): void => {
    if (e.button !== 0 || e.pointerType === 'touch' || e.altKey || press) return;
    press = { x: e.clientX, y: e.clientY, outline: null };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  element.addEventListener('pointerdown', onDown);
  return () => {
    element.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    press?.outline?.remove();
    press = null;
  };
}

let installed: { element: HTMLElement; uninstall: () => void } | null = null;

/** Gives `target` to the box while it is not null (a half's items in Markup); the box listens on the canvas while any
 * target is given. */
export function usePcbBoxTarget(target: BoxTarget | null): void {
  const element = useThree((state) => state.gl.domElement);
  useEffect(() => {
    if (!target) return undefined;
    targets.add(target);
    if (!installed) installed = { element, uninstall: install(element) };
    return () => {
      targets.delete(target);
      if (targets.size === 0 && installed) {
        installed.uninstall();
        installed = null;
      }
    };
  }, [target, element]);
}
