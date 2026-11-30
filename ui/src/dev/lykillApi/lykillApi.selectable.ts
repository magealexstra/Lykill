/**
 * lykillApi.selectable -- whether a text on screen can be selected and copied, read from the page as the browser
 * resolves it. Text is selectable by one rule (`styles/index.css`); where an element's text is not, some ancestor
 * switches selection off, and this read names it.
 *
 *   selectable <text...>         every drawn element whose own text contains the words given (case ignored), up to 20:
 *                                the text, the element, whether its text can be selected, and where it cannot, the
 *                                outermost ancestor that switches selection off (its tag and classes)
 *   selectable css <selector>    the same for the elements a CSS selector matches (`selectable css canvas`)
 *
 * An element's `user-select` of `auto` takes its parent's, so the answer is read up the tree, never off the element
 * alone. Nothing is selected and nothing changes.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import type { CommandOutcome } from './lykillApi.types';

/** The most elements one read answers. */
const MOST = 20;

/** The `user-select` in effect on `el`: its own where it sets one, else its parent's; the page's root selects text. */
function effectiveSelectOf(el: Element): string {
  const own = getComputedStyle(el).userSelect;
  if (own !== 'auto') return own;
  return el.parentElement === null ? 'text' : effectiveSelectOf(el.parentElement);
}

/** The outermost ancestor of `el` (or `el`) on which selection is off, so the one that switches it off for `el`. */
function switchedOffBy(el: Element): Element {
  let at = el;
  while (at.parentElement !== null && effectiveSelectOf(at.parentElement) === 'none') at = at.parentElement;
  return at;
}

/** The drawn elements whose own text nodes contain `needle` (lower case), in document order, each once. */
function elementsWithText(needle: string): Element[] {
  const found = new Set<Element>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null && found.size < MOST; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (parent === null || !(node.textContent ?? '').toLowerCase().includes(needle)) continue;
    if (parent.getClientRects().length > 0) found.add(parent);
  }
  return [...found];
}

/** One element's answer. */
function answerOf(el: Element): Record<string, unknown> {
  const userSelect = effectiveSelectOf(el);
  const off = userSelect === 'none' ? switchedOffBy(el) : null;
  return {
    text: (el.textContent ?? '').trim().slice(0, 80),
    tag: el.tagName.toLowerCase(),
    selectable: userSelect !== 'none',
    userSelect,
    switchedOffBy: off === null ? null : { tag: off.tagName.toLowerCase(), classes: off.getAttribute('class') ?? '' },
  };
}

export const SELECTABLE_COMMANDS: Record<string, (args: string[]) => CommandOutcome> = {
  selectable: (args) => {
    if (args.length === 0) return { error: 'selectable takes the words of a text on screen, or css and a selector' };
    const bySelector = args[0] === 'css';
    const asked = (bySelector ? args.slice(1) : args).join(' ');
    if (asked === '') return { error: 'selectable css takes a selector' };
    let elements: Element[];
    try {
      elements = bySelector ? [...document.querySelectorAll(asked)].slice(0, MOST) : elementsWithText(asked.toLowerCase());
    } catch (err) {
      return { error: `selectable: ${err instanceof Error ? err.message : String(err)}` };
    }
    if (elements.length === 0) {
      return { error: bySelector ? `selectable: no element matches \`${asked}\`` : `selectable: no text drawn on screen contains \`${asked}\`` };
    }
    return { ok: true, asked, count: elements.length, elements: elements.map(answerOf) };
  },
};
