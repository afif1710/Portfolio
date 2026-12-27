// Dormant deciduous trees share the exact branch junctions used by the leaf
// meshes. Store just the endpoints in summer. Expand a species once, on
// demand, into a single instanced mesh for each viewing distance.
export function winterBranches(T, kind) {
  const stems = [],
    shoots = [];
  function limb(points, widths) {
    stems.push({ points, widths });
  }
  function shoot(start, mid, end, k) {
    shoots.push({ start, mid, end, k });
  }
  // Beyond the last real fork, use two prefiltered projections instead of
  // thousands of sub-pixel triangles per tree. Draw this species once from
  // its own branch network so the winter skyline also works in reflections.
  function skyline(geometry, height) {
    if (geometry.attributes.position) return;
    const n = 192,
      width = height * 1.36,
      top = height * 1.26,
      sx = n / width,
      sy = (n - 3) / top;
    const pixels = new Uint8Array(n * n * 2 * 4);
    function line(a, b, from, to, shade) {
      for (const side of [0, 1]) {
        const x1 = (side ? a.z : a.x) * sx + n / 2;
        const y1 = a.y * sy + 1;
        const dx = (side ? b.z - a.z : b.x - a.x) * sx,
          dy = (b.y - a.y) * sy;
        const len = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 1.18));
        for (let i = 0; i <= len; i++) {
          const u = i / len,
            x = x1 + dx * u,
            y = y1 + dy * u;
          const r = (from * (1 - u) + to * u) * sx + 0.53;
          for (let v = Math.max(1, Math.floor(y - r)); v <= Math.min(n - 2, y + r + 1); v++) {
            for (let h = Math.max(1, Math.floor(x - r)); h <= Math.min(n - 2, x + r + 1); h++) {
              const coverage = Math.min(1, r + 0.41 - Math.sqrt((h - x) ** 2 + (v - y) ** 2));
              if (coverage <= 0) continue;
              const p = (v * 2 * n + n * side + h) * 4;
              if (coverage * 255 <= pixels[p + 3]) continue;
              pixels[p] = shade;
              pixels[p + 1] = shade * 0.91;
              pixels[p + 2] = shade * 0.86;
              pixels[p + 3] = coverage * 255;
            }
          }
        }
      }
    }
    for (const { points: p, widths: w } of stems)
      for (let j = 1; j < p.length; j++) {
        line(p[j - 1], p[j], w[j - 1], w[j], kind === 'birch' ? 114 : 73);
      }
    for (const { start, end, k } of shoots) {
      if (k % 2) continue;
      const tip = end.clone();
      tip.y = kind === 'willow' ? Math.max(0.65, tip.y - 1.4) : tip.y + 0.17;
      line(start, tip, 0.012, 0.003, 99);
    }
    const r = width * 0.5;
    geometry.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [-r, 0, 0, r, 0, 0, -r, top, 0, r, top, 0, 0, 0, -r, 0, 0, r, 0, top, -r, 0, top, r],
        3,
      ),
    );
    geometry.setAttribute(
      'uv',
      new T.Float32BufferAttribute([0, 0, 0.5, 0, 0, 1, 0.5, 1, 0.5, 0, 1, 0, 0.5, 1, 1, 1], 2),
    );
    geometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
    const tex = new T.DataTexture(pixels, n * 2, n);
    tex.colorSpace = T.SRGBColorSpace;
    tex.generateMipmaps = true;
    tex.minFilter = T.LinearMipmapLinearFilter;
    tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  }
  function build(geometry, level) {
    if (geometry.attributes.position) return;
    const points = [],
      normals = [],
      colors = [],
      indices = [];
    const axis = new T.Vector3(),
      across = new T.Vector3(),
      up = new T.Vector3();
    const horiz = new T.Vector3(1, 0, 0),
      vertical = new T.Vector3(0, 1, 0);
    const rim = new T.Vector3();
    // Tapered triangular sections have an upper face that can catch snow.
    function rod(a, b, r, t, shade = 1) {
      axis.subVectors(b, a).normalize();
      across.crossVectors(axis, Math.abs(axis.y) > 0.99 ? horiz : vertical).normalize();
      up.crossVectors(axis, across);
      const i = points.length / 3;
      for (let j = 0; j < 3; j++) {
        rim
          .copy(up)
          .multiplyScalar(j === 2 ? -1 : 0.5)
          .addScaledVector(across, j === 0 ? 0.866 : j === 1 ? -0.866 : 0);
        points.push(
          a.x + r * rim.x,
          a.y + r * rim.y,
          a.z + r * rim.z,
          b.x + t * rim.x,
          b.y + t * rim.y,
          b.z + t * rim.z,
        );
        for (let v = 0; v < 2; v++) {
          normals.push(rim.x, rim.y, rim.z);
          const cap = Math.max(0, rim.y) * (0.48 + 0.16 * shade);
          colors.push(0.085 * shade + cap, 0.051 * shade + cap * 1.12, 0.034 * shade + cap * 1.24);
        }
        const l = i + j * 2,
          n = i + ((j + 1) % 3) * 2;
        indices.push(l, n, l + 1, n, n + 1, l + 1);
      }
    }
    const droop = kind === 'willow';
    const bend = new T.Vector3(),
      tip = new T.Vector3(),
      fork = new T.Vector3();
    for (const { start, mid, end, k } of shoots) {
      if (level === 1 && k % 3) continue;
      const a = level === 0 ? mid : start;
      const wave = Math.sin(end.x * 7 + end.z * 3);
      tip.copy(end);
      if (droop) tip.y = Math.max(0.65, tip.y - 1.3 - 0.66 * wave);
      else tip.y += 0.21 + 0.21 * wave;
      bend.lerpVectors(a, tip, 0.55);
      bend.y += droop ? 0.54 : -0.135 + 0.087 * wave;
      bend.x += 0.117 * wave;
      bend.z += 0.102 * Math.cos(end.z * 8);
      if (level === 1 && !droop) {
        rod(a, tip, 0.041, 0.017);
        continue;
      }
      rod(a, bend, level === 0 ? 0.025 : 0.034, 0.019);
      rod(bend, tip, 0.019, level === 0 ? 0.009 : 0.014);
      if (level === 0) {
        fork.copy(bend).lerp(tip, 0.68);
        fork.x += 0.26 * wave;
        fork.z += 0.21 * Math.sin(tip.y * 4);
        fork.y += droop ? -0.32 : 0.19;
        rod(bend, fork, 0.014, 0.007);
      }
    }
    geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
  }
  return { limb, shoot, build, skyline };
}
