/**
 * touchTap.ts -- a finger tap selects in the viewport.
 *
 * React Three Fiber fires `onClick` only when the pointer moved 2 px or less between pointer-down and the
 * browser's click, a rule it hardcodes (`events.ts` `calculateDistance`). A mouse click moves 0 px; a finger
 * tap rolls a few px, the browser still synthesises a click (its own slop is about 8 px), and Fiber drops it.
 * So on touch the tap is read here, from the pointer-down and pointer-up Fiber delivers to the object under the
 * finger: the same pointer, less than `TOUCH_TAP_SLOP_PX` of travel. The mouse keeps `onClick`.
 *
 * A tap on empty canvas should clear the selection as a mouse click does (`<Canvas onPointerMissed>`, under the
 * same 2 px rule). `useTouchTapMiss` reads the tap at the DOM level and clears when no object took it: a taken tap
 * is marked by `markTouchTapTaken`, and the miss handler looks one task later, after Fiber's own listeners ran.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { ThreeEvent } from '@react-three/fiber';

/** How far a finger may roll between down and up and still be a tap (the browser's own slop is about 8 px). */
const TOUCH_TAP_SLOP_PX = 10;

interface TouchDown { id: number; x: number; y: number }

/** The time of the last tap an object took; the miss handler clears the selection only when no object did. */
let lastTakenAt = 0;

function markTouchTapTaken(): void {
  lastTakenAt = performance.now();
}

export function isTouchEvent(event: { pointerType?: string } | undefined): boolean {
  return event?.pointerType === 'touch';
}

function isTap(down: TouchDown | null, up: PointerEvent): boolean {
  return !!down && isTouchEvent(up) && up.pointerId === down.id
    && Math.hypot(up.clientX - down.x, up.clientY - down.y) <= TOUCH_TAP_SLOP_PX;
}

/**
 * Pointer handlers for a Fiber object: `onTap` runs on a finger tap on it. Spread onto the object beside its
 * `onClick`, which should then ignore touch (`isTouchEvent(e.nativeEvent)`) so a still tap is not taken twice.
 */
export function useTouchTap(onTap: (event: ThreeEvent<PointerEvent>) => void): {
  onPointerDown: (event: ThreeEvent<PointerEvent>) => void;
  onPointerUp: (event: ThreeEvent<PointerEvent>) => void;
} {
  const down = useRef<TouchDown | null>(null);
  return useMemo(() => ({
    onPointerDown: (event: ThreeEvent<PointerEvent>) => {
      const n = event.nativeEvent;
      down.current = isTouchEvent(n) ? { id: n.pointerId, x: n.clientX, y: n.clientY } : null;
    },
    onPointerUp: (event: ThreeEvent<PointerEvent>) => {
      const d = down.current;
      down.current = null;
      if (!isTap(d, event.nativeEvent)) return;
      event.stopPropagation();
      markTouchTapTaken();
      onTap(event);
    },
  }), [onTap]);
}

/** On the canvas element: a finger tap that no object took runs `onMiss` (the touch twin of `onPointerMissed`). */
export function useTouchTapMiss(canvasEl: HTMLCanvasElement | null, onMiss: () => void): void {
  const miss = useRef(onMiss);
  miss.current = onMiss;
  useEffect(() => {
    if (!canvasEl) return undefined;
    let down: TouchDown | null = null;
    const onDown = (n: PointerEvent) => {
      down = isTouchEvent(n) ? { id: n.pointerId, x: n.clientX, y: n.clientY } : null;
    };
    const onUp = (n: PointerEvent) => {
      const d = down;
      down = null;
      if (!isTap(d, n)) return;
      const at = performance.now();
      setTimeout(() => { if (lastTakenAt < at) miss.current(); }, 0);
    };
    canvasEl.addEventListener('pointerdown', onDown);
    canvasEl.addEventListener('pointerup', onUp);
    return () => {
      canvasEl.removeEventListener('pointerdown', onDown);
      canvasEl.removeEventListener('pointerup', onUp);
    };
  }, [canvasEl]);
}
