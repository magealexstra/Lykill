/**
 * keyboardTypes.texture.ts -- the viewport's textures: ONE list for every piece that wears one (the case, the plate,
 * the baseplate, the wrist rest and the tenting wedge). A piece's own field names the texture it wears; the
 * one picker (`common/MaterialFinishCard`) lists `TEXTURES`, and `viewport/caseMaterials.ts` builds the material from a row.
 *
 * A texture is a look, never a case input: no stage's key reads it. Each colour is a `--texture-*` token in the fixed
 * block of `tokens.css`, one colour on every theme. Every row has one shape: the opaque finishes carry transmission 0
 * and opacity 1, the two clear ones (Frosted Acrylic, Clear Polycarbonate) carry the values that let the light through.
 * A row holds no thickness: the transmission's depth is the piece's own, passed to the builder.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

/** One texture: its name and description, its colour token, and the physical material's roughness, metalness, transmission
 * (0 opaque, 1 fully clear) and opacity (1 opaque). */
interface TextureSpec {
  readonly id: string;
  readonly label: string;
  readonly desc: string;
  readonly colorToken: string;
  readonly roughness: number;
  readonly metalness: number;
  readonly transmission: number;
  readonly opacity: number;
}

export const TEXTURES = [
  { id: 'slate_nylon', label: 'Slate Nylon', desc: 'MJF / SLS 3D Printed Matte', colorToken: '--texture-slate-nylon', roughness: 0.72, metalness: 0.08, transmission: 0, opacity: 1 },
  { id: 'frosted_acrylic', label: 'Frosted Acrylic', desc: 'Frosted Cast Acrylic', colorToken: '--texture-frosted-acrylic', roughness: 0.28, metalness: 0.05, transmission: 0.82, opacity: 0.72 },
  { id: 'clear_polycarbonate', label: 'Clear Polycarb', desc: 'Clear Polycarbonate', colorToken: '--texture-clear-polycarbonate', roughness: 0.12, metalness: 0.02, transmission: 0.92, opacity: 0.65 },
  { id: 'anodized_aluminum', label: 'Anodized Alu', desc: 'CNC Bead-Blasted Gunmetal', colorToken: '--texture-anodized-aluminum', roughness: 0.32, metalness: 0.88, transmission: 0, opacity: 1 },
  { id: 'mill_aluminum', label: 'Mill Aluminum', desc: 'Raw Mill-Finish Bar', colorToken: '--texture-mill-aluminum', roughness: 0.5, metalness: 0.75, transmission: 0, opacity: 1 },
  { id: 'raw_titanium', label: 'Raw Titanium', desc: 'Grade 5 Aerospace Finish', colorToken: '--texture-raw-titanium', roughness: 0.38, metalness: 0.78, transmission: 0, opacity: 1 },
  { id: 'anodized_brass', label: 'Brass', desc: 'Heavy Dense Machined Brass', colorToken: '--texture-anodized-brass', roughness: 0.26, metalness: 0.92, transmission: 0, opacity: 1 },
  { id: 'fr4_matte_black', label: 'FR4 Black', desc: 'Fiberglass Composite Matte', colorToken: '--texture-fr4-matte-black', roughness: 0.48, metalness: 0.18, transmission: 0, opacity: 1 },
  { id: 'retro_beige', label: 'Retro Beige', desc: 'Old School PC Case', colorToken: '--texture-retro-beige', roughness: 0.6, metalness: 0, transmission: 0, opacity: 1 },
  { id: 'slate_blue', label: 'Slate Blue', desc: 'Matte Blue-Grey Print', colorToken: '--texture-slate-blue', roughness: 0.76, metalness: 0.05, transmission: 0, opacity: 1 },
  { id: 'wood', label: 'Walnut Wood', desc: 'Warm & Natural', colorToken: '--texture-wood', roughness: 0.9, metalness: 0, transmission: 0, opacity: 1 },
  { id: 'river_hemlock', label: 'River Hemlock', desc: 'Deep Hemlock Matte', colorToken: '--texture-river-hemlock', roughness: 0.85, metalness: 0.02, transmission: 0, opacity: 1 },
] as const satisfies ReadonlyArray<TextureSpec>;

export type TextureId = (typeof TEXTURES)[number]['id'];

/** The row of a texture; the type makes an unknown id a compile error. */
export function textureOf(id: TextureId): (typeof TEXTURES)[number] {
  const row = TEXTURES.find((t) => t.id === id);
  if (!row) throw new Error(`Unknown texture ${id}`);
  return row;
}
