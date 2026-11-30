/**
 * hardwareGauge.font.ts -- the label font and its glyphs as flat outlines.
 *
 * Atkinson Hyperlegible Bold (Braille Institute, SIL Open Font License 1.1): drawn to keep look-alike
 * characters apart, heavy enough for 0.8 mm strokes at a small cap height (`hardwareGauge.label.ts`
 * picks the smallest that holds). The app serves the TTF from
 * `assets/fonts/atkinson-hyperlegible/`, where its licence is beside it. Glyph outlines are read with opentype.js (MIT) and their
 * curves flattened to polylines for manifold's `CrossSection`.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { parse, type Font, type PathCommand } from 'opentype.js';

/** Where the app serves the label font (the repository's `assets/`, as the socket models are). */
export const GAUGE_FONT_URL = '/assets/fonts/atkinson-hyperlegible/AtkinsonHyperlegible-Bold.ttf';

/** Longest chord a flattened curve may have, mm. */
const CURVE_CHORD_MM = 0.08;
const CURVE_MAX_SEGMENTS = 48;

export type GaugeFont = Font;

/** The font from its TTF bytes (fetched from `GAUGE_FONT_URL` in the app, read off disk headlessly). */
export function parseGaugeFont(bytes: ArrayBuffer): GaugeFont {
  return parse(bytes);
}

/** The font's cap height in font units: the OS/2 table's; a font that carries none is refused. */
function capHeightUnits(font: GaugeFont): number {
  const capHeight = (font.tables.os2 as { sCapHeight?: number } | undefined)?.sCapHeight;
  if (!capHeight) throw new Error('gauge font: no cap height in its OS/2 table');
  return capHeight;
}

type Pt = [number, number];

/** Flattens one glyph path (y down, as opentype.js draws it) into closed polylines, y up. */
function flattenCommands(commands: PathCommand[]): Pt[][] {
  const contours: Pt[][] = [];
  let current: Pt[] = [];
  let pen: Pt = [0, 0];
  const push = (x: number, y: number) => {
    const last = current.at(-1);
    if (!last || Math.abs(last[0] - x) > 1e-9 || Math.abs(last[1] + y) > 1e-9) current.push([x, -y]);
    pen = [x, y];
  };
  const close = () => {
    if (current.length >= 3) {
      const a = current[0], b = current[current.length - 1];
      if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) current.pop();
      if (current.length >= 3) contours.push(current);
    }
    current = [];
  };
  const steps = (length: number) => Math.min(CURVE_MAX_SEGMENTS, Math.max(2, Math.ceil(length / CURVE_CHORD_MM)));
  for (const c of commands) {
    if (c.type === 'M') { close(); push(c.x, c.y); }
    else if (c.type === 'L') push(c.x, c.y);
    else if (c.type === 'Q') {
      const [x0, y0] = pen;
      const n = steps(Math.hypot(c.x1 - x0, c.y1 - y0) + Math.hypot(c.x - c.x1, c.y - c.y1));
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        push(u * u * x0 + 2 * u * t * c.x1 + t * t * c.x, u * u * y0 + 2 * u * t * c.y1 + t * t * c.y);
      }
    } else if (c.type === 'C') {
      const [x0, y0] = pen;
      const n = steps(Math.hypot(c.x1 - x0, c.y1 - y0) + Math.hypot(c.x2 - c.x1, c.y2 - c.y1) + Math.hypot(c.x - c.x2, c.y - c.y2));
      for (let i = 1; i <= n; i++) {
        const t = i / n, u = 1 - t;
        push(
          u * u * u * x0 + 3 * u * u * t * c.x1 + 3 * u * t * t * c.x2 + t * t * t * c.x,
          u * u * u * y0 + 3 * u * u * t * c.y1 + 3 * u * t * t * c.y2 + t * t * t * c.y,
        );
      }
    } else close();
  }
  close();
  return contours;
}

/** One glyph of a laid-out label: its contours (mm, y up). */
interface PlacedGlyph {
  contours: Pt[][];
}

/**
 * Lays `text` out at `capHeightMm`: the font's advances and kerning, plus `trackingMm` between every
 * pair of glyphs. Baseline at y 0, the first glyph's origin at x 0. Contours keep the font's own
 * winding (TrueType: outer clockwise, counters anticlockwise), so they fill correctly under the
 * non-zero rule whatever their overlaps.
 */
export function layOutGlyphs(font: GaugeFont, text: string, capHeightMm: number, trackingMm: number): PlacedGlyph[] {
  const fontSizeMm = (capHeightMm / capHeightUnits(font)) * font.unitsPerEm;
  const scale = fontSizeMm / font.unitsPerEm;
  const glyphs = font.stringToGlyphs(text);
  const out: PlacedGlyph[] = [];
  let x = 0;
  glyphs.forEach((glyph, i) => {
    const path = glyph.getPath(x, 0, fontSizeMm);
    out.push({ contours: flattenCommands(path.commands) });
    x += (glyph.advanceWidth ?? 0) * scale + trackingMm;
    const next = glyphs.at(i + 1);
    if (next) x += font.getKerningValue(glyph, next) * scale;
  });
  return out;
}
