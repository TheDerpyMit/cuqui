/* Adapted from bilalgursen/liquid-glass (MIT License). */
import type { Box } from './runtime';

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(w, 0), Math.max(h, 0), rr);
}

/** Pill track + accent fill beneath the refracting glass lens. Returns painted bounding box. */
export function drawTrack(
  ctx: CanvasRenderingContext2D,
  o: {
    x: number;
    y: number;
    length: number;
    height: number;
    fillEnd: number;
    track: string;
    accent: string;
    fillOpacity?: number;
  },
): Box {
  const { x, y, length, height, fillEnd } = o;
  roundRect(ctx, x, y - height / 2, length, height, height / 2);
  ctx.fillStyle = o.track;
  ctx.fill();

  const end = Math.max(x + height, fillEnd);
  const box: Box = [x, y - height / 2, Math.max(x + length, end), y + height / 2];
  if (fillEnd <= x || (o.fillOpacity ?? 1) <= 0) return box;
  ctx.save();
  ctx.globalAlpha = o.fillOpacity ?? 1;
  roundRect(ctx, x, y - height / 2, end - x, height, height / 2);
  ctx.fillStyle = o.accent;
  ctx.fill();
  ctx.restore();
  return box;
}

/** Scales spatial optics proportionally to another lens height. */
export function scaleOptics<
  T extends {
    refraction: number;
    restRefraction: number;
    bevelWidth: number;
    shadowSoftness: number;
    shadowOffset: number;
  },
>(o: T, k: number): T {
  return {
    ...o,
    refraction: o.refraction * k,
    restRefraction: o.restRefraction * k,
    bevelWidth: o.bevelWidth * k,
    shadowSoftness: o.shadowSoftness * k,
    shadowOffset: o.shadowOffset * k,
  };
}
