/**
 * The app side of the lykill dev channel. DEV ONLY: `main.tsx` imports it behind
 * `import.meta.env.DEV`, so a production build has none of it (no route, no loop, no `[ SEND ]` button). The server
 * side is `ui/vite.lykillApi/`. Never reads `process`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { registerPoseSender } from '@/components/viewport/validation/poseReadout';
import { startCommandLoop } from './lykillApi.loop';
import { postText } from './lykillApi.post';

let installed = false;

/** Registers the `[ POSE ]` entry's sender and starts the command loop. */
export function installLykillApi(): void {
  if (installed) return;
  installed = true;
  registerPoseSender((text) => postText('pose', text));
  startCommandLoop();
}
