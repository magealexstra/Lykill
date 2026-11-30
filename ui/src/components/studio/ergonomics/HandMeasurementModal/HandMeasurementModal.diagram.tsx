/**
 * Hand Measurement Intake Left-Hand Diagram.
 *
 * ONE inline SVG, schematic, back view of a LEFT hand, palm down, fingers
 * straight -- no photos, no emoji. Parameterised by a field's two landmark
 * ids (`HandMeasurementModal.fields.ts`'s `HandLandmarkId`): both are drawn
 * as filled dots and joined with a dashed line, on top of a plain hand
 * skeleton outline.
 *
 * Orientation: fingers point up (away from the wrist), matching how a
 * typist looks down at their own left hand on a keyboard -- pinky on the
 * left, thumb on the right, reaching in toward the spacebar.
 *
 * `HAND_LANDMARK_COORDINATES` is typed as `Record<HandLandmarkId, ...>`, so
 * TypeScript itself requires every landmark id the registry can reference
 * to have a coordinate -- there is no runtime path to an undefined lookup.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */
import React from 'react';
import type { Digit, FourFingerDigit, HandLandmarkId } from './HandMeasurementModal.fields';

interface HandLandmarkCoordinate {
  x: number;
  y: number;
}

const FOUR_FINGER_DIGITS: readonly FourFingerDigit[] = ['pointer', 'middle', 'ring', 'pinky'];

/** Column x-position per finger, left (pinky) to right (pointer), fingers-up orientation. */
const FINGER_X: Record<FourFingerDigit, number> = {
  pinky: 46,
  ring: 80,
  middle: 114,
  pointer: 148,
};

/** All four fingers share one knuckle-crest row for this schematic. */
const MCP_Y = 170;

/** Per-finger joint heights (mm-agnostic diagram units) -- middle longest, pinky shortest. */
const PIP_Y: Record<FourFingerDigit, number> = { pinky: 138, ring: 122, middle: 108, pointer: 120 };
const DIP_Y: Record<FourFingerDigit, number> = { pinky: 115, ring: 95, middle: 78, pointer: 92 };
const TIP_Y: Record<FourFingerDigit, number> = { pinky: 95, ring: 68, middle: 48, pointer: 65 };

const WRIST_CREASE: HandLandmarkCoordinate = { x: 97, y: 230 };

const THUMB_CMC: HandLandmarkCoordinate = { x: 172, y: 205 };
const THUMB_MCP: HandLandmarkCoordinate = { x: 188, y: 168 };
const THUMB_IP: HandLandmarkCoordinate = { x: 198, y: 136 };
const THUMB_TIP: HandLandmarkCoordinate = { x: 205, y: 108 };

function fingerMcp(digit: FourFingerDigit): HandLandmarkCoordinate {
  return { x: FINGER_X[digit], y: MCP_Y };
}
function fingerPip(digit: FourFingerDigit): HandLandmarkCoordinate {
  return { x: FINGER_X[digit], y: PIP_Y[digit] };
}
function fingerDip(digit: FourFingerDigit): HandLandmarkCoordinate {
  return { x: FINGER_X[digit], y: DIP_Y[digit] };
}
function digitTip(digit: Digit): HandLandmarkCoordinate {
  if (digit === 'thumb') return THUMB_TIP;
  return { x: FINGER_X[digit], y: TIP_Y[digit] };
}

/**
 * Every landmark id `HandMeasurementModal.fields.ts`'s registry can name,
 * resolved to a diagram coordinate. The `Record<HandLandmarkId, ...>`
 * annotation makes an incomplete map a compile error.
 */
const HAND_LANDMARK_COORDINATES: Record<HandLandmarkId, HandLandmarkCoordinate> = {
  wristCrease: WRIST_CREASE,
  'mcp:pointer': fingerMcp('pointer'),
  'mcp:middle': fingerMcp('middle'),
  'mcp:ring': fingerMcp('ring'),
  'mcp:pinky': fingerMcp('pinky'),
  'mcp:thumb': THUMB_MCP,
  'pip:pointer': fingerPip('pointer'),
  'pip:middle': fingerPip('middle'),
  'pip:ring': fingerPip('ring'),
  'pip:pinky': fingerPip('pinky'),
  'dip:pointer': fingerDip('pointer'),
  'dip:middle': fingerDip('middle'),
  'dip:ring': fingerDip('ring'),
  'dip:pinky': fingerDip('pinky'),
  'cmc:thumb': THUMB_CMC,
  'ip:thumb': THUMB_IP,
  'tip:pointer': digitTip('pointer'),
  'tip:middle': digitTip('middle'),
  'tip:ring': digitTip('ring'),
  'tip:pinky': digitTip('pinky'),
  'tip:thumb': digitTip('thumb'),
};

interface HandMeasurementDiagramProps {
  landmarkIds: readonly [HandLandmarkId, HandLandmarkId];
  className?: string;
}

/** The plain hand skeleton -- outline only, no highlights, drawn in `currentColor`. */
const HandSkeleton: React.FC = () => (
  <g stroke="currentColor" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    {/* palm outline: wrist corners up to the two outer knuckles */}
    <polygon
      points={`70,${WRIST_CREASE.y} 124,${WRIST_CREASE.y} ${FINGER_X.pointer},${MCP_Y} ${FINGER_X.pinky},${MCP_Y}`}
    />
    {/* wrist crease line */}
    <line x1={60} y1={WRIST_CREASE.y} x2={134} y2={WRIST_CREASE.y} />
    {/* four fingers, MCP -> PIP -> DIP -> tip */}
    {FOUR_FINGER_DIGITS.map((digit) => {
      const mcp = fingerMcp(digit);
      const pip = fingerPip(digit);
      const dip = fingerDip(digit);
      const tip = digitTip(digit);
      return (
        <polyline
          key={digit}
          points={`${mcp.x},${mcp.y} ${pip.x},${pip.y} ${dip.x},${dip.y} ${tip.x},${tip.y}`}
        />
      );
    })}
    {/* thumb, CMC -> MCP -> IP -> tip */}
    <polyline
      points={`${THUMB_CMC.x},${THUMB_CMC.y} ${THUMB_MCP.x},${THUMB_MCP.y} ${THUMB_IP.x},${THUMB_IP.y} ${THUMB_TIP.x},${THUMB_TIP.y}`}
    />
  </g>
);

/**
 * One inline SVG left-hand diagram, highlighting the two landmarks named by
 * `landmarkIds`: proximal in `text-sage`, distal in `text-rust`, joined by a
 * dashed line. Reused for every field via the InfoPopover card.
 */
export const HandMeasurementDiagram: React.FC<HandMeasurementDiagramProps> = ({ landmarkIds, className }) => {
  const [proximalId, distalId] = landmarkIds;
  const proximal = HAND_LANDMARK_COORDINATES[proximalId];
  const distal = HAND_LANDMARK_COORDINATES[distalId];

  return (
    <svg
      viewBox="0 0 220 300"
      role="img"
      aria-label="Schematic back view of a left hand, palm down, showing the two measurement landmarks"
      className={`text-wool ${className ?? ''}`}
    >
      <HandSkeleton />
      <g>
        <line
          x1={proximal.x}
          y1={proximal.y}
          x2={distal.x}
          y2={distal.y}
          stroke="currentColor"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          className="text-pastel/70"
        />
        <circle cx={proximal.x} cy={proximal.y} r={5} fill="currentColor" className="text-sage" />
        <circle cx={distal.x} cy={distal.y} r={5} fill="currentColor" className="text-rust" />
      </g>
    </svg>
  );
};
