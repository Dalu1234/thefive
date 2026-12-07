import Phaser from 'phaser';
import { RENDER_ZOOM } from '../config/gameConfig';

const FALLBACK = '"Trebuchet MS", Verdana, sans-serif';
/**
 * Bitmap-style pixel fonts only look right at the one size they were drawn for, where every
 * font pixel lands on exactly one game pixel. So text comes in three fixed cuts, not free sizes.
 */
export const FONT_CUTS = [
  { family: 'Jersey 15', px: 15, ascent: 10, descent: 2 },
  { family: 'Jersey 20', px: 20, ascent: 14, descent: 3 },
  { family: 'Jersey 25', px: 25, ascent: 18, descent: 4 },
] as const;
export const FONT = `"Jersey 15", ${FALLBACK}`;

/** Maps a requested size to the nearest crisp cut: body, heading, title, or a doubled display size. */
function cutFor(size: number): { family: string; px: number; ascent: number; descent: number } {
  if (size <= 13) return FONT_CUTS[0];
  if (size <= 18) return FONT_CUTS[1];
  if (size <= 28) return FONT_CUTS[2];
  return { family: 'Jersey 20', px: 40, ascent: 28, descent: 6 };
}
export const INK = '#2b1b10';
export const CREAM = '#fff8eb';
export const CREAM_DARK = '#e8d4b4';

/** Text is rasterised at the render zoom so each glyph pixel maps cleanly onto the canvas. */
export const TEXT_RES = RENDER_ZOOM;

/**
 * A clean sans for text that sits on photographs and phone screens (the breakdown's film shots),
 * where a pixel font would look pasted on. Free sizes; rasterised extra-sharp so a slow push-in holds up.
 */
export function filmStyle(size: number, color: string, weight: 400 | 600 = 400, wrap?: number): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: `"Inter", ${FALLBACK}`,
    fontStyle: weight === 600 ? '600' : 'normal',
    fontSize: `${size}px`,
    color,
    resolution: TEXT_RES * 2,
    wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined,
  };
}

/** Hand lettering, like words written onto a manga page in pen. */
export function handStyle(size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: `"Patrick Hand", ${FALLBACK}`,
    fontStyle: 'normal',
    fontSize: `${size}px`,
    color,
    resolution: TEXT_RES * 2,
  };
}

export function labelStyle(size: number, color: string, wrap?: number): Phaser.Types.GameObjects.Text.TextStyle {
  const cut = cutFor(size);
  return {
    fontFamily: `"${cut.family}", ${FALLBACK}`,
    fontStyle: 'normal',
    fontSize: `${cut.px}px`,
    // The fonts carry a lot of empty space above the capitals; trim it so text sits where it is placed.
    metrics: { ascent: cut.ascent, descent: cut.descent, fontSize: cut.ascent + cut.descent },
    color,
    resolution: TEXT_RES,
    wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined,
  };
}

export function toggleFullscreen(): void {
  const node = document.documentElement;
  if (!document.fullscreenElement) {
    void node.requestFullscreen?.().catch(() => undefined);
    return;
  }
  void document.exitFullscreen?.().catch(() => undefined);
}
