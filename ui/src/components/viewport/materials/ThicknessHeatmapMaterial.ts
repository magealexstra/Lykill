/**
 * Dynamic Thickness Inspection Heatmap Shader Material for 3D Keyboard Viewport.
 *
 * Implements real-time color-graded structural inspection shader across 3D case shell,
 * sidewall skirts, continuous switch plate webbing, and baseplate lids.
 *
 * Color Scale Mapping (the thresholds are `heatmapThicknessFor(switchType)`, which the legend reads too):
 * - Red (below `min`): Critical thin spots (high risk of 3D print delamination / structural failure).
 * - Yellow / Green (`min` to `nominal`, the active switch's plate): Optimal structural thickness.
 * - Cyan / Blue (above `max`): Heavy structural sections and high-rigidity solid volumes.
 *
 * Features:
 * - Two-sided diffuse lighting + multi-stop thermal gradient shader.
 * - `HEATMAP_CONTOUR_STEP_MM` isoline contour bands with smoothstep edge enhancement.
 * - Thickness from an `aThickness` vertex attribute when `USE_EXPLICIT_THICKNESS` is defined (no mesh
 *   defines it yet), otherwise a procedural height-and-normal estimate.
 * - DoubleSide rendering.
 *
 * Standard CAD orientation: Z-up.
 * Strictly zero emojis. 100% strict TypeScript.
 */

import { useMemo } from 'react';
import * as THREE from 'three';
import { switchGeometrySpecOf } from '@/data/switchGeometry';
import type { SwitchType } from '@/types/keyboardTypes';
import { glslVec3, THERMAL_STOPS } from '../KeyboardCanvas/KeyboardCanvas.colours';
import { SOCKET_WEB_MIN_MM } from '../shell/socketSolid/socketSolid.webMin';

/** The ramp's red threshold (mm): thinner is critical, the web minimum the bar holds the plate to. */
const HEATMAP_MIN_MM = SOCKET_WEB_MIN_MM;

/** The ramp's cyan threshold (mm): thicker is heavy structural. */
const HEATMAP_MAX_MM = 3.5;

/** How far above `max` the ramp reaches its blue (mm). */
const HEATMAP_BLUE_SPAN_MM = 1.5;

/** The isoline spacing (mm). */
export const HEATMAP_CONTOUR_STEP_MM = 0.5;

/** The ramp's thresholds (mm): red at `min`, amber halfway to `nominal`, green at `nominal`, cyan at `max`. */
export interface HeatmapThicknessMm {
  min: number;
  nominal: number;
  max: number;
}

/**
 * The one source of the ramp's thresholds, which the shader (`CaseMeshRenderer`) and the legend both read: the
 * green `nominal` is the active switch's nominal plate thickness.
 */
export function heatmapThicknessFor(switchType: SwitchType): HeatmapThicknessMm {
  return {
    min: HEATMAP_MIN_MM,
    nominal: switchGeometrySpecOf(switchType).plateThicknessNominalMm,
    max: HEATMAP_MAX_MM,
  };
}

/** Where the ramp's amber stands: halfway from `min` to `nominal`. */
export const heatmapAmberMm = (t: HeatmapThicknessMm): number => (t.min + t.nominal) / 2;

/** Where the ramp reaches its blue. */
export const heatmapBlueMm = (t: HeatmapThicknessMm): number => t.max + HEATMAP_BLUE_SPAN_MM;

const THICKNESS_VERTEX_SHADER = `
attribute float aThickness;

varying vec3 vNormal;
varying float vThickness;

uniform float uNominalThickness;
uniform float uMinThickness;
uniform float uMaxThickness;

void main() {
  vNormal = normalize(normalMatrix * normal);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);

  #ifdef USE_EXPLICIT_THICKNESS
    vThickness = aThickness;
  #else
    // Procedural thickness estimation from local geometry Z-span and surface orientation
    // Plates typically span from Z=0 to Z=+1.5..4.0, sidewalls span from -7.0 to +1.5..4.0
    float normalZ = abs(normal.z);
    float localZ = position.z;
    
    // Estimate thickness from local height and steepness
    if (normalZ > 0.8) {
      // Top/bottom face: thickness equals nominal plate or baseplate thickness
      vThickness = uNominalThickness;
    } else {
      // Vertical or angled sidewalls: thickness modulated by local slope and height
      float heightRatio = clamp((localZ + 7.0) / 10.0, 0.0, 1.0);
      vThickness = mix(uMinThickness * 1.1, uMaxThickness, 1.0 - heightRatio * 0.4);
    }
  #endif

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const THICKNESS_FRAGMENT_SHADER = `
uniform float uMinThickness;
uniform float uNominalThickness;
uniform float uMaxThickness;
uniform float uContourStep;
uniform vec3 uLightDirection;

varying vec3 vNormal;
varying float vThickness;

// Evaluates continuous multi-stop color grading ramp
vec3 evaluateHeatmapColor(float t) {
  float tMin = uMinThickness;
  float tNom = uNominalThickness;
  float tMax = uMaxThickness;

  // Stop 1: Critical Thin (< tMin) -> Deep Crimson to Vivid Red
  if (t < tMin) {
    float f = clamp(t / max(tMin, 0.001), 0.0, 1.0);
    return mix(${glslVec3(THERMAL_STOPS.crimson)}, ${glslVec3(THERMAL_STOPS.red)}, f);
  }
  
  // Stop 2: Low-Nominal Transition (tMin - midLow) -> Vivid Red to Bright Amber/Yellow
  float midLow = (tMin + tNom) * 0.5;
  if (t < midLow) {
    float f = (t - tMin) / max(midLow - tMin, 0.001);
    return mix(${glslVec3(THERMAL_STOPS.red)}, ${glslVec3(THERMAL_STOPS.amber)}, f);
  }

  // Stop 3: Optimal Range (midLow - tNom) -> Amber/Yellow to Emerald Green
  if (t < tNom) {
    float f = (t - midLow) / max(tNom - midLow, 0.001);
    return mix(${glslVec3(THERMAL_STOPS.amber)}, ${glslVec3(THERMAL_STOPS.emerald)}, f);
  }

  // Stop 4: High-Nominal to Heavy (tNom - tMax) -> Emerald Green to Cyan
  if (t < tMax) {
    float f = (t - tNom) / max(tMax - tNom, 0.001);
    return mix(${glslVec3(THERMAL_STOPS.emerald)}, ${glslVec3(THERMAL_STOPS.cyan)}, f);
  }

  // Stop 5: Heavy Structural (> tMax) -> Cyan to Deep Royal Blue, reached blueSpan above tMax
  float f = clamp((t - tMax) / ${HEATMAP_BLUE_SPAN_MM.toFixed(3)}, 0.0, 1.0);
  return mix(${glslVec3(THERMAL_STOPS.cyan)}, ${glslVec3(THERMAL_STOPS.royal)}, f);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightDirection);

  // Two-sided diffuse lighting with ambient studio fill
  float diff = max(abs(dot(N, L)), 0.30);
  float ambient = 0.45;
  float lighting = diff * 0.55 + ambient;

  // Evaluate thermal heatmap color
  vec3 color = evaluateHeatmapColor(vThickness);

  // Isoline contour bands: a subtle dark line at each step boundary
  float contourFraction = fract(vThickness / uContourStep);
  float bandLine = smoothstep(0.0, 0.06, contourFraction) * (1.0 - smoothstep(0.94, 1.0, contourFraction));
  color = mix(color * 0.75, color, bandLine);

  gl_FragColor = vec4(color * lighting, 1.0);
}
`;

/** The shader's fixed light direction (normalised in the uniform). */
const LIGHT_DIRECTION: readonly [number, number, number] = [0.5, -0.6, 0.8];

/**
 * The thickness heat-map material for the given thresholds (its only caller is `CaseMeshRenderer`, which passes
 * `heatmapThicknessFor(switchType)`).
 */
export function useThicknessHeatmapMaterial({ min, nominal, max }: HeatmapThicknessMm): THREE.ShaderMaterial {
  return useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uMinThickness: { value: min },
        uNominalThickness: { value: nominal },
        uMaxThickness: { value: max },
        uContourStep: { value: HEATMAP_CONTOUR_STEP_MM },
        uLightDirection: { value: new THREE.Vector3(...LIGHT_DIRECTION).normalize() },
      },
      vertexShader: THICKNESS_VERTEX_SHADER,
      fragmentShader: THICKNESS_FRAGMENT_SHADER,
      side: THREE.DoubleSide,
    });
  }, [min, nominal, max]);
}
