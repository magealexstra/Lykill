/**
 * Reads an ASCII DXF text as its group-code pairs and cuts it into the header's `$INSUNITS` and the model space's
 * entities (each a type and its pairs; a POLYLINE carries its VERTEX entities). Nothing is interpreted beyond that.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { DxfRefusalError } from './dxf.types';

/** One group: its code and its value text. */
export interface DxfGroup {
  code: number;
  value: string;
}

/** An entity as the file wrote it. A POLYLINE's `vertices` hold its VERTEX entities in order. */
export interface DxfRawEntity {
  type: string;
  groups: DxfGroup[];
  vertices: DxfGroup[][];
}

export interface DxfSections {
  /** The header's `$INSUNITS` code, or null when the header does not carry one. */
  insUnits: number | null;
  /** The ENTITIES section's model-space entities (paper-space entities left out). */
  entities: DxfRawEntity[];
}

/** The group value of a code, or null. */
function groupValue(groups: readonly DxfGroup[], code: number): string | null {
  const found = groups.find((g) => g.code === code);
  return found ? found.value : null;
}

/** The number of a code; refuses a value that is not a number. */
export function groupNumber(groups: readonly DxfGroup[], code: number): number | null {
  const text = groupValue(groups, code);
  return text === null ? null : parseNumber(text, code);
}

export function parseNumber(text: string, code: number): number {
  const value = Number(text);
  if (text === '' || !Number.isFinite(value)) {
    throw new DxfRefusalError(`the DXF holds "${text}" where group ${code} needs a number`);
  }
  return value;
}

function readGroups(text: string): DxfGroup[] {
  if (text.startsWith('AutoCAD Binary DXF')) {
    throw new DxfRefusalError('the DXF is the binary form; export an ASCII DXF');
  }
  const lines = text.split(/\r\n|\r|\n/);
  const groups: DxfGroup[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const codeText = lines[i].trim();
    const code = Number(codeText);
    if (!Number.isInteger(code)) {
      throw new DxfRefusalError(`the file is not an ASCII DXF (line ${i + 1} reads "${codeText}" where a group code belongs)`);
    }
    groups.push({ code, value: lines[i + 1].trim() });
  }
  return groups;
}

/** The text cut into its header units and model-space entities. */
export function readSections(text: string): DxfSections {
  const groups = readGroups(text);
  let insUnits: number | null = null;
  const entities: DxfRawEntity[] = [];
  let section = '';
  let current: DxfRawEntity | null = null;
  let polyline: DxfRawEntity | null = null;
  let vertex: DxfGroup[] | null = null;

  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    if (g.code === 0 && g.value === 'EOF') break;
    if (g.code === 0 && g.value === 'SECTION') {
      section = groups[i + 1]?.code === 2 ? groups[i + 1].value : '';
      current = null;
      continue;
    }
    if (g.code === 0 && g.value === 'ENDSEC') {
      section = '';
      current = null;
      polyline = null;
      vertex = null;
      continue;
    }
    if (section === 'HEADER') {
      if (g.code === 9 && g.value === '$INSUNITS') {
        const next = groups[i + 1];
        if (!next || next.code !== 70) throw new DxfRefusalError('the header\'s $INSUNITS carries no value');
        insUnits = parseNumber(next.value, 70);
      }
      continue;
    }
    if (section !== 'ENTITIES') continue;

    if (g.code === 0) {
      if (g.value === 'VERTEX' && polyline) {
        vertex = [];
        polyline.vertices.push(vertex);
        current = null;
      } else if (g.value === 'SEQEND') {
        polyline = null;
        vertex = null;
        current = null;
      } else {
        current = { type: g.value, groups: [], vertices: [] };
        entities.push(current);
        polyline = g.value === 'POLYLINE' ? current : null;
        vertex = null;
      }
      continue;
    }
    if (vertex) vertex.push(g);
    else if (current) current.groups.push(g);
  }
  if (groups.length === 0) throw new DxfRefusalError('the file holds no DXF groups');

  return { insUnits, entities: entities.filter((e) => groupValue(e.groups, 67) !== '1') };
}
