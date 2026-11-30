/**
 * afterNextPaint -- resolves once the browser has painted a frame (a frame callback, then a task after it), so a
 * busy state shows before a long synchronous build blocks the main thread. Shared by the Production tab's export
 * and the hardware gauge picker's Create.
 */
export function afterNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });
}
