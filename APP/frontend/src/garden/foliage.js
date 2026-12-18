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

// The two distance atlases contain the same pigment as the live meshes,
// without any baked-in sun or shadow. Each tile reserves headroom for bright
// tips and stores linear RGB weighted by coverage before sRGB encoding. Undo
// that weight after mip filtering so transparent texels never grey the edges.
export function samplePigmentAtlas(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <map_fragment>',
    `
      vec4 plant = texture2D(map, vMapUv);
      diffuseColor *= vec4(plant.rgb / (.72 * max(plant.a, .01)), plant.a);
    `,
  );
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
  const vertical = Math.tan((camera.fov * Math.PI) / 360);
  const pitch = Math.abs(camera.rotation.x);
  // Project the lower and upper corners onto the ground. At a steep
  // pitch the camera can see directly underfoot in every direction.
  const depth = Math.cos(pitch) - vertical * Math.sin(pitch);
  if (depth <= 0) return -1;
  const half = Math.atan2(vertical * camera.aspect, depth);
  return Math.cos(Math.min(Math.PI, half + 0.22));
}
