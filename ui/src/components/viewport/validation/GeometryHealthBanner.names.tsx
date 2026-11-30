/**
 * GeometryHealthBanner.names.tsx -- a line's prose with the names its fields carry drawn as links. The names are the
 * line's own (`lineNames`: its keys, its parts, its pair's labels); the prose is split on exactly those, never on a
 * pattern read out of free text, so a word that is no body of the line stays plain. A link wears the line's tone and is
 * underlined on hover; a click on it picks that body alone and does not reach the card's click, which picks every body.
 * A link is text of the sentence, not a button: it selects and copies with the prose round it, and the click that ends
 * a selecting drag picks nothing (`textIsSelected`).
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import React from 'react';
import { textIsSelected } from '@/components/common/BarCard';
import type { LineName } from './collisionLinePick';

/** A stretch of a message: plain text, or a name with the body it stands for. */
type MessagePiece = { text: string; body: null } | { text: string; body: string };

/** Whether `ch` can be part of a name; a name matched inside a longer word or key id is no name. */
const inWord = (ch: string | undefined): boolean => ch !== undefined && /[A-Za-z0-9_]/.test(ch);

/**
 * `message` cut into plain stretches and the `names` it carries, left to right, the longest name first where two begin
 * at the same place. A name matches only whole: the characters either side of it are not word characters. The pieces
 * joined are the message.
 */
function splitOnNames(message: string, names: readonly LineName[]): MessagePiece[] {
  const ordered = [...names].filter((name) => name.text !== '').sort((a, b) => b.text.length - a.text.length);
  const pieces: MessagePiece[] = [];
  let plainFrom = 0;
  let at = 0;
  while (at < message.length) {
    const hit = inWord(message[at - 1]) ? undefined : ordered.find((name) => message.startsWith(name.text, at) && !inWord(message[at + name.text.length]));
    if (!hit) {
      at += 1;
      continue;
    }
    if (at > plainFrom) pieces.push({ text: message.slice(plainFrom, at), body: null });
    pieces.push({ text: hit.text, body: hit.body });
    at += hit.text.length;
    plainFrom = at;
  }
  if (plainFrom < message.length) pieces.push({ text: message.slice(plainFrom), body: null });
  return pieces;
}

export interface LinkedMessageProps {
  message: string;
  names: readonly LineName[];
  /** The line's tone as a text class (the card's `tone.text`). */
  toneClass: string;
  /** A click on a name: the body (`LineName.body`) to pick alone. */
  onPick: (body: string) => void;
}

/** The message with each name the line carries as a link in the line's tone. */
export const LinkedMessage: React.FC<LinkedMessageProps> = ({ message, names, toneClass, onPick }) => (
  <>
    {splitOnNames(message, names).map((piece, idx) => (piece.body === null
      ? <React.Fragment key={idx}>{piece.text}</React.Fragment>
      : (
        <span
          key={idx}
          role="link"
          tabIndex={0}
          className={`cursor-pointer hover:underline focus-visible:underline ${toneClass}`}
          onClick={(e) => { e.stopPropagation(); if (!textIsSelected()) onPick(piece.body); }}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            e.stopPropagation();
            onPick(piece.body);
          }}
        >
          {piece.text}
        </span>
      )))}
  </>
);
