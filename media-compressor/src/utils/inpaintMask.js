/**
 * Expand a binary inpaint mask with a fast separable box dilation.
 *
 * Detection boxes and brush strokes usually stop on the visible glyph edge.
 * Keeping a clean safety ring around that edge prevents feathering from
 * blending fragments of the watermark back into the result.
 */
export function getAdaptiveMaskExpansion(width, height) {
  const shortSide = Math.max(1, Math.min(width, height));
  return Math.max(6, Math.min(18, Math.round(shortSide * 0.012)));
}

export function expandBinaryMask(source, width, height, radius) {
  const safeRadius = Math.max(0, Math.floor(radius));
  if (safeRadius === 0) return new Uint8Array(source);

  const horizontal = new Uint8Array(width * height);
  const expanded = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    let occupied = 0;
    for (let x = 0; x <= Math.min(width - 1, safeRadius); x++) {
      occupied += source[row + x] ? 1 : 0;
    }

    for (let x = 0; x < width; x++) {
      horizontal[row + x] = occupied > 0 ? 1 : 0;
      const leaving = x - safeRadius;
      const entering = x + safeRadius + 1;
      if (leaving >= 0) occupied -= source[row + leaving] ? 1 : 0;
      if (entering < width) occupied += source[row + entering] ? 1 : 0;
    }
  }

  for (let x = 0; x < width; x++) {
    let occupied = 0;
    for (let y = 0; y <= Math.min(height - 1, safeRadius); y++) {
      occupied += horizontal[y * width + x] ? 1 : 0;
    }

    for (let y = 0; y < height; y++) {
      expanded[y * width + x] = occupied > 0 ? 1 : 0;
      const leaving = y - safeRadius;
      const entering = y + safeRadius + 1;
      if (leaving >= 0) occupied -= horizontal[leaving * width + x] ? 1 : 0;
      if (entering < height) occupied += horizontal[entering * width + x] ? 1 : 0;
    }
  }

  return expanded;
}

export function getMaskBounds(mask, width, height) {
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  let count = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!mask[y * width + x]) continue;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  return { minX, maxX, minY, maxY, count };
}
