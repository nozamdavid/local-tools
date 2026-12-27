/** Converts a pointer position to a share of the element's size on screen, which can differ from the canvas size. */
export function pointInElement(
  pointer: { clientX: number; clientY: number },
  rect: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  const share = (offset: number, size: number) => (size > 0 ? Math.max(0, Math.min(1, offset / size)) : 0);
  return { x: share(pointer.clientX - rect.left, rect.width), y: share(pointer.clientY - rect.top, rect.height) };
}
