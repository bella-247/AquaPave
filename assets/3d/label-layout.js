/**
 * Deterministic vertical label lane layout.
 *
 * Callout labels are placed in a left or right rail. Each rail is resolved
 * independently: labels keep their anchor-relative order, receive a minimum
 * gap, and are clamped inside the viewport.
 */

export const LABEL_HEIGHT = 30;
export const LABEL_GAP = 8;
export const LABEL_PADDING = 16;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function resolveLabelLane(entries, {
  viewportHeight,
  labelHeight = LABEL_HEIGHT,
  gap = LABEL_GAP,
  padding = LABEL_PADDING
}) {
  if (!entries.length) return entries;

  const minY = padding;
  const maxY = Math.max(minY, viewportHeight - padding - labelHeight);

  const sorted = [...entries].sort((a, b) => a.anchorY - b.anchorY);

  sorted.forEach((entry) => {
    entry.desiredY = clamp(entry.anchorY - labelHeight / 2, minY, maxY);
  });

  // Forward pass: enforce minimum spacing.
  for (let i = 0; i < sorted.length; i += 1) {
    const minAllowed = i === 0
      ? minY
      : sorted[i - 1].labelY + labelHeight + gap;
    sorted[i].labelY = Math.max(sorted[i].desiredY, minAllowed);
  }

  // If the lane overflowed the bottom, pull the stack up as a block.
  const last = sorted[sorted.length - 1];
  const overflow = last.labelY - maxY;
  if (overflow > 0) {
    for (const entry of sorted) entry.labelY -= overflow;
  }

  // Backward pass: repair collisions introduced by the block shift.
  for (let i = sorted.length - 2; i >= 0; i -= 1) {
    const maxAllowed = sorted[i + 1].labelY - labelHeight - gap;
    sorted[i].labelY = Math.min(sorted[i].labelY, maxAllowed);
  }

  for (const entry of sorted) {
    entry.labelY = clamp(entry.labelY, minY, maxY);
  }

  return sorted;
}

export function partitionBySide(items, viewportWidth) {
  const left = [];
  const right = [];
  for (const item of items) {
    if (item.anchorX < viewportWidth * 0.5) {
      left.push(item);
    } else {
      right.push(item);
    }
  }
  return { left, right };
}
