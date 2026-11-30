/**
 * 3D Billboarding AddButton Sprite.
 *
 * Renders high-contrast, anti-aliased circular plus sprites in Three.js
 * that always billboard to face the camera. Theme-reactive: the colours are the
 * theme's tokens (`--nordic-card`, `--nordic-sprite-create*`).
 *
 * Strictly zero emojis.
 */

import React, { useMemo, useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThemeStore } from '@/stores/themeStore';

export interface AddButtonProps {
  position: [number, number, number];
  scale?: number;
  onClick: () => void;
  /** Drawn at half opacity, no hover and no click (the design system's disabled step): a plus frozen while an edit
   * is in progress (`AdjacencyOverlay.tsx`). */
  disabled?: boolean;
}

/** The disabled step's opacity (`TONE_DISABLED`: the whole element at 50 percent). */
const DISABLED_OPACITY = 0.5;

export interface SpriteThemeColors {
  normalBg: string;
  normalBorder: string;
  normalIcon: string;
  hoverBg: string;
  hoverBorder: string;
  hoverIcon: string;
}

/**
 * A theme token's colour string, read from the document root (three.js cannot resolve `var(...)`). The
 * caller reads again when the theme changes: `setTheme` sets `data-theme` before the store updates.
 */
export function readSpriteToken(varName: string): string {
  if (typeof document === 'undefined') return 'white';
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim() || 'white';
}

/** The plus sprite's colours: the create green on every theme, as the delete is the destruct red. */
function readAddButtonColors(): SpriteThemeColors {
  const bg = readSpriteToken('--nordic-card');
  const green = readSpriteToken('--nordic-sprite-create');
  return {
    normalBg: bg, normalBorder: green, normalIcon: green,
    hoverBg: green, hoverBorder: green, hoverIcon: readSpriteToken('--nordic-sprite-create-ink'),
  };
}

const textureCache = new Map<string, CanvasTexture>();

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function createAddButtonTexture(
  bgColor: string,
  borderColor: string,
  iconColor: string
): CanvasTexture {
  const cacheKey = `add_${bgColor}_${borderColor}_${iconColor}`;
  if (textureCache.has(cacheKey)) {
    return textureCache.get(cacheKey)!;
  }

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    const center = size / 2;
    const radius = size / 2 - 14;

    // Outer Circle Background
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, 2 * Math.PI);
    ctx.fillStyle = bgColor;
    ctx.fill();

    // Outer Border
    ctx.lineWidth = 14;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    // Plus Icon (+), crisp rounded cross
    ctx.fillStyle = iconColor;
    const barLength = 96;
    const barThickness = 20;
    const cornerRadius = 6;

    // Horizontal bar
    drawRoundedRect(
      ctx,
      center - barLength / 2,
      center - barThickness / 2,
      barLength,
      barThickness,
      cornerRadius
    );
    ctx.fill();

    // Vertical bar
    drawRoundedRect(
      ctx,
      center - barThickness / 2,
      center - barLength / 2,
      barThickness,
      barLength,
      cornerRadius
    );
    ctx.fill();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

export const AddButton: React.FC<AddButtonProps> = ({
  position,
  scale = 13.0,
  onClick,
  disabled = false,
}) => {
  const theme = useThemeStore((s) => s.theme);
  const [hoveredRaw, setHovered] = useState(false);
  const hovered = hoveredRaw && !disabled;

  const colors = useMemo(readAddButtonColors, [theme]);

  const texture = useMemo(() => {
    return hovered
      ? createAddButtonTexture(colors.hoverBg, colors.hoverBorder, colors.hoverIcon)
      : createAddButtonTexture(colors.normalBg, colors.normalBorder, colors.normalIcon);
  }, [hovered, colors]);

  // The pointer over the plus: a hand while it can be clicked, the not-allowed cursor while it is disabled.
  const handlers = {
    onPointerEnter: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHovered(true);
      document.body.style.cursor = disabled ? 'not-allowed' : 'pointer';
    },
    onPointerLeave: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      setHovered(false);
      document.body.style.cursor = 'auto';
    },
    onClick: (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      if (!disabled) onClick();
    },
  };

  return (
    <group position={position}>
      {/* Invisible raycasting sphere to expand interactive hit target */}
      <mesh {...handlers}>
        <sphereGeometry args={[scale * 0.65, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Billboarding 3D Sprite */}
      <sprite scale={[scale, scale, 1]} renderOrder={999} {...handlers}>
        <spriteMaterial
          map={texture}
          transparent
          opacity={disabled ? DISABLED_OPACITY : 1}
          depthTest={false}
          depthWrite={false}
        />
      </sprite>
    </group>
  );
};
