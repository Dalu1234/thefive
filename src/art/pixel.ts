export function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingEnabled = false;
  return canvas;
}

/**
 * Returns a copy of `src` with `margin` transparent pixels on every side. Icons are padded
 * before they are outlined so the outline can wrap the whole silhouette instead of being
 * sliced off wherever the art was drawn up to the canvas edge.
 */
export function pad(src: HTMLCanvasElement, margin: number): HTMLCanvasElement {
  const out = makeCanvas(src.width + margin * 2, src.height + margin * 2);
  out.getContext('2d')!.drawImage(src, margin, margin);
  return out;
}

/**
 * Finishes a sprite: light from the top-left rims the upper/left edges and shades the
 * lower/right ones, then a selective outline is drawn whose colour is the touching
 * pixel's colour pulled deep toward `color` (so a red shirt gets a dark red line, not black).
 */
export function addOutline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color = [43, 34, 28, 255],
  shade = true,
): void {
  const image = ctx.getImageData(0, 0, width, height);
  const src = new Uint8ClampedArray(image.data);
  const d = image.data;
  const alpha = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : src[(y * width + x) * 4 + 3]);

  if (shade) {
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        if (src[i + 3] === 0) continue;
        const shadowSide = alpha(x + 1, y) === 0 || alpha(x, y + 1) === 0;
        const litSide = alpha(x - 1, y) === 0 || alpha(x, y - 1) === 0;
        if (shadowSide && !litSide) {
          // cool, slightly purple shadow
          d[i] = src[i] * 0.78;
          d[i + 1] = src[i + 1] * 0.76;
          d[i + 2] = Math.min(255, src[i + 2] * 0.84 + 6);
        } else if (litSide && !shadowSide) {
          // warm rim light
          d[i] = Math.min(255, src[i] * 1.1 + 10);
          d[i + 1] = Math.min(255, src[i + 1] * 1.08 + 7);
          d[i + 2] = Math.min(255, src[i + 2] * 1.02 + 2);
        }
      }
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      if (src[i + 3] !== 0) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx;
        const ny = y + dy;
        if (alpha(nx, ny) === 0) continue;
        const j = (ny * width + nx) * 4;
        r += src[j];
        g += src[j + 1];
        b += src[j + 2];
        n += 1;
      }
      if (!n) continue;
      const k = shade ? 0.3 : 0;
      d[i] = color[0] * (1 - k) + (r / n) * k * 0.55;
      d[i + 1] = color[1] * (1 - k) + (g / n) * k * 0.5;
      d[i + 2] = color[2] * (1 - k) + (b / n) * k * 0.6;
      d[i + 3] = color[3];
    }
  }
  ctx.putImageData(image, 0, 0);
}

export function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, outline = '#2b221c'): void {
  ctx.fillStyle = outline;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}
