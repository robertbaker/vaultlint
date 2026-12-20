let nextId = 0;

/** Returns a deterministic, monotonically increasing id suffix for inline SVG marks. */
export function nextLogoId(): number {
  return ++nextId;
}
