/**
 * The one source for the viewport's thermal data colours.
 *
 * These are colours of the 3D render, not of the app's chrome: a thickness reads as the same red on
 * every theme, so they are named constants here rather than theme tokens. Two things read them and
 * nothing else defines them:
 * - the thickness heat-map shader (`materials/ThicknessHeatmapMaterial.ts`) builds its GLSL ramp from
 *   `THERMAL_STOPS`;
 * - the heat-map legend (`KeyboardCanvas.heatmapLegend.tsx`) draws its scale bar from the same stops.
 *
 * A colour is an sRGB triple, each channel 0 to 1. The module imports nothing, so the shader and the
 * components read it without a cycle.
 *
 * Strictly zero emojis. 100% strict TypeScript.
 */

export type Rgb = readonly [number, number, number];

/** The thickness heat-map ramp, thin to heavy: deep crimson, red, amber, emerald, cyan, royal blue. */
export const THERMAL_STOPS = {
  crimson: [0.60, 0.04, 0.08],
  red: [0.94, 0.15, 0.15],
  amber: [0.96, 0.72, 0.08],
  emerald: [0.06, 0.76, 0.38],
  cyan: [0.02, 0.71, 0.83],
  royal: [0.12, 0.28, 0.85],
} as const satisfies Record<string, Rgb>;

/** A colour as a GLSL `vec3(...)` literal. */
export function glslVec3([r, g, b]: Rgb): string {
  const f = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  return `vec3(${f(r)}, ${f(g)}, ${f(b)})`;
}

/** A colour as a CSS value (`color(srgb r g b)`, exact at any channel value). */
function cssColour([r, g, b]: Rgb): string {
  return `color(srgb ${r} ${g} ${b})`;
}

/** The heat-map legend's scale bar: the ramp's stops at the legend's five label positions. */
export const THERMAL_LEGEND_GRADIENT = 'linear-gradient(to right, '
  + `${cssColour(THERMAL_STOPS.red)} 0%, ${cssColour(THERMAL_STOPS.amber)} 28%, `
  + `${cssColour(THERMAL_STOPS.emerald)} 55%, ${cssColour(THERMAL_STOPS.cyan)} 78%, `
  + `${cssColour(THERMAL_STOPS.royal)} 100%)`;
