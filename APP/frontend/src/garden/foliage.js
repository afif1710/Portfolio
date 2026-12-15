// Keep one complete opaque representation per plant. Pixel masks can only
// crossfade identical silhouettes. Petals, branches and their distant views
// have different outlines, so a screen-space mask leaves holes through them.
// Stagger the distances per root and keep the current level in a small band
// around each boundary to avoid flicker on slow turns or a rocking boat.
export function detailLevel(previous, distance, near, far, margin) {
  if (distance < near + (previous === 0 ? margin : 0)) return 0;
  if (distance < far + (previous === 1 ? margin : 0)) return 1;
  return 2;
}

export function upload(attr, count) {
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, count * attr.itemSize);
  attr.needsUpdate = true;
}

// A margin wider than the refresh step keeps the edge outside the frustum,
// including while turning or changing from portrait to landscape.
export function viewSlope(camera) {
  if (!camera) return 0;
  const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
  return Math.cos(Math.min(Math.PI, half + 0.29 + Math.abs(camera.rotation.x) * 0.92));
}
