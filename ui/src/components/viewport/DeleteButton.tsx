/**
 * 3D Billboarding DeleteButton Sprite.
 *
 * Renders high-contrast, anti-aliased circular trashcan sprites in Three.js
 * that always billboard to face the camera. Theme-reactive: the colours are the
 * theme's tokens (`--nordic-card`, `--nordic-action-destruct`, `--nordic-sprite-destruct-ink`).
 *
 * Strictly zero emojis.
 */

import React, { useMemo, useState } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { useThemeStore } from '@/stores/themeStore';
import { readSpriteToken, type SpriteThemeColors } from './AddButton';

export interface DeleteButtonProps {
  position: [number, number, number];
  scale?: number;
  onClick: () => void;
}

/** The trash sprite's colours: the destruct red on the card surface. */
function readDeleteButtonColors(): SpriteThemeColors {
  const bg = readSpriteToken('--nordic-card');
  const red = readSpriteToken('--nordic-action-destruct');
  return {
    normalBg: bg, normalBorder: red, normalIcon: red,
    hoverBg: red, hoverBorder: red, hoverIcon: readSpriteToken('--nordic-sprite-destruct-ink'),
  };
}

const deleteTextureCache = new Map<string, CanvasTexture>();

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

function createDeleteButtonTexture(
  bgColor: string,
  borderColor: string,
  iconColor: string
): CanvasTexture {
  const cacheKey = `del_${bgColor}_${borderColor}_${iconColor}`;
  if (deleteTextureCache.has(cacheKey)) {
    return deleteTextureCache.get(cacheKey)!;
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

    // Trash Can Icon
    ctx.fillStyle = iconColor;

    // 1. Top handle (loop)
    drawRoundedRect(ctx, center - 22, 52, 44, 16, 4);
    ctx.fill();

    // Clear inner cutout of handle
    ctx.fillStyle = bgColor;
    drawRoundedRect(ctx, center - 13, 59, 26, 9, 2);
    ctx.fill();

    // 2. Lid bar
    ctx.fillStyle = iconColor;
    drawRoundedRect(ctx, center - 52, 72, 104, 16, 4);
    ctx.fill();

    // 3. Can Body (trapezoid tapering downwards)
    ctx.beginPath();
    ctx.moveTo(center - 42, 94);
    ctx.lineTo(center + 42, 94);
    ctx.lineTo(center + 34, 188);
    ctx.arcTo(center + 34, 196, center + 26, 196, 6);
    ctx.lineTo(center - 26, 196);
    ctx.arcTo(center - 34, 196, center - 34, 188, 6);
    ctx.lineTo(center - 42, 94);
    ctx.closePath();
    ctx.fill();

    // 4. Vertical Cutout Stripes inside trash body for high visual recognition
    ctx.fillStyle = bgColor;
    const stripeWidth = 8;
    const stripeHeight = 72;
    const stripeY = 108;
    drawRoundedRect(ctx, center - 22, stripeY, stripeWidth, stripeHeight, 3);
    ctx.fill();
    drawRoundedRect(ctx, center - 4, stripeY, stripeWidth, stripeHeight, 3);
    ctx.fill();
    drawRoundedRect(ctx, center + 14, stripeY, stripeWidth, stripeHeight, 3);
    ctx.fill();
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  deleteTextureCache.set(cacheKey, texture);
  return texture;
}

export const DeleteButton: React.FC<DeleteButtonProps> = ({
  position,
  scale = 13.0,
  onClick,
}) => {
  const theme = useThemeStore((s) => s.theme);
  const [hovered, setHovered] = useState(false);

  const colors = useMemo(readDeleteButtonColors, [theme]);

  const texture = useMemo(() => {
    return hovered
      ? createDeleteButtonTexture(colors.hoverBg, colors.hoverBorder, colors.hoverIcon)
      : createDeleteButtonTexture(colors.normalBg, colors.normalBorder, colors.normalIcon);
  }, [hovered, colors]);

  return (
    <group position={position}>
      {/* Invisible raycasting sphere to expand interactive hit target */}
      <mesh
        onPointerEnter={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerLeave={(e) => {
          e.stopPropagation();
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        <sphereGeometry args={[scale * 0.65, 12, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Billboarding 3D Sprite */}
      <sprite
        scale={[scale, scale, 1]}
        renderOrder={1000}
        onPointerEnter={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerLeave={(e) => {
          e.stopPropagation();
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        <spriteMaterial
          map={texture}
          transparent
          depthTest={false}
          depthWrite={false}
        />
      </sprite>
    </group>
  );
};
