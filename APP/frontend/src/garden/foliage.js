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

// Sample the sky between overlapping petals and leaves once per species.
// Small, sheared height fields approximate the light reaching each vertex
// from above and three sides. Both the live plants and the distance atlas
// use this same pigment, with no shadow pass as the visitor moves.
export function shadeFolds(mesh) {
  mesh.computeBoundingBox();
  const { min, max } = mesh.boundingBox;
  const { position, color } = mesh.attributes;
  const size = 32;
  const edge = Math.max(max.x - min.x, max.z - min.z, 0.01);
  const height = Math.max(max.y - min.y, 0.01);
  const scale = (size - 1) / (edge + 0.75 * height);
  const depth = new Float32Array(size * size);
  const cell = new Uint16Array(position.count);
  for (const [dx, dz] of [
    [0, 0],
    [0.71, 0],
    [-0.36, 0.62],
    [-0.36, -0.62],
  ]) {
    depth.fill(-Infinity);
    const x0 = min.x + Math.min(0, dx * height);
    const z0 = min.z + Math.min(0, dz * height);
    for (let i = 0; i < position.count; i++) {
      const y = position.getY(i) - min.y;
      const u = Math.floor((position.getX(i) - x0 + y * dx) * scale);
      const v = Math.floor((position.getZ(i) - z0 + y * dz) * scale);
      const k = u + v * size;
      cell[i] = k;
      depth[k] = Math.max(depth[k], y);
    }
    for (let i = 0; i < position.count; i++) {
      const covered = (depth[cell[i]] + min.y - position.getY(i)) * scale;
      const occlusion = Math.min(1, Math.max(0, (covered - 0.32) * 0.65));
      const light = 1.021 - occlusion * 0.132;
      color.setXYZ(
        i,
        color.getX(i) * light,
        color.getY(i) * light,
        color.getZ(i) * (light + 0.014 * occlusion),
      );
    }
  }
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
