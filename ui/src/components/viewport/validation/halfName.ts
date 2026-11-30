/**
 * halfName -- the name of a half at the head of every line that says something about it ("Left half", "Right half").
 * A leaf module: it imports nothing, so any file may take the name from here.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** The half's name as the bar and the log write it. */
export function halfName(side: 'left' | 'right'): string {
  return side === 'right' ? 'Right half' : 'Left half';
}
