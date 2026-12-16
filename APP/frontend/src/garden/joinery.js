import * as T from 'three';

// Bake each building into indexed surfaces once. Trim, spindles and roof
// courses share draws and the same local coordinate frame as the walkways.
export function joinery(root, materials) {
  const batches = new Map(),
    color = new T.Color();
  let frame = new T.Matrix4(),
    trim = false,
    seed = 137;
  const box = new T.BoxGeometry();
  const sphere = new T.SphereGeometry(1, 10, 7);
  // A soft box with rolled edges for seat pads and throw cushions.
  const pad = new T.SphereGeometry(1, 16, 10);
  const xyz = pad.attributes.position;
  const bend = (v) => Math.sign(v) * Math.abs(v) ** 0.38;
  for (let i = 0; i < xyz.count; i++) xyz.setXYZ(i, bend(xyz.getX(i)), bend(xyz.getY(i)), bend(xyz.getZ(i)));
  pad.computeVertexNormals();
  const contact = new T.PlaneGeometry();
  const rod = new T.CylinderGeometry(1, 1, 1, 10);
  const shapes = new Map();
  const pt = new T.Vector3(),
    n = new T.Vector3(),
    yAxis = new T.Vector3(0, 1, 0);
  const matrix = new T.Matrix4(),
    normal = new T.Matrix3();
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;

  function batch(key) {
    const id = (trim ? trim + '-' : '') + key;
    if (!batches.has(id)) batches.set(id, { key, trim, pos: [], norm: [], uv: [], rgb: [], index: [] });
    return batches.get(id);
  }
  function at(x, y, z, angle, build) {
    const saved = frame;
    frame = saved.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x, y, z));
    build();
    frame = saved;
  }
  function detail(build) {
    const saved = trim;
    trim = true;
    build();
    trim = saved;
  }
  function distant(build) {
    const saved = trim;
    trim = 'far';
    build();
    trim = saved;
  }
  function mapPoint(x, z) {
    return new T.Vector3(x, 0, z).applyMatrix4(frame);
  }
  function vertex(b, p, dir, u, v, shade) {
    b.pos.push(p.x, p.y, p.z);
    b.norm.push(dir.x, dir.y, dir.z);
    b.uv.push(u, v);
    b.rgb.push(color.r * shade, color.g * shade, color.b * shade);
  }
  // Shapes carry real-world texture density, with the grain running along
  // the length of the timber. End grain and undersides are slightly darker.
  function form(key, tint, geo, x, y, z, w, h, d, orientation, lum = 1) {
    const b = batch(key),
      base = b.pos.length / 3;
    const { position, normal: normals, uv } = geo.attributes;
    const q = orientation || new T.Quaternion();
    matrix.compose(pt.set(x, y, z), q, n.set(w, h, d)).premultiply(frame);
    normal.getNormalMatrix(matrix);
    color.setHex(tint);
    const wood = key === 'wood',
      offset = random(),
      light = lum * (wood ? 0.85 + 0.26 * random() : 1);
    for (let i = 0; i < position.count; i++) {
      pt.fromBufferAttribute(position, i).applyMatrix4(matrix);
      n.fromBufferAttribute(normals, i).applyNormalMatrix(normal);
      let u = uv.getX(i),
        v = uv.getY(i);
      if (wood) {
        const px = position.getX(i) * w,
          py = position.getY(i) * h,
          pz = position.getZ(i) * d;
        u = offset + (w > h && w > d ? py + pz : px + (d > h ? py : pz)) * 1.25;
        v = offset + (w > h && w > d ? px : d > h ? pz : py) * 0.45;
      } else if (key === 'paving' || key === 'cloth') {
        u = (pt.x + pt.y) * 0.42;
        v = (pt.z + pt.y) * 0.42;
      }
      vertex(b, pt, n, u, v, light * (0.92 + 0.08 * n.y));
    }
    for (const index of geo.index.array) b.index.push(base + index);
  }
  const rotation = (rx, ry, rz) => new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
  function block(key, tint, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    form(key, tint, box, x, y, z, w, h, d, rotation(rx, ry, rz));
  }
  function oval(key, tint, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) {
    form(key, tint, sphere, x, y, z, w, h, d, rotation(rx, ry, rz));
  }
  function pillow(tint, x, y, z, w, h, d, rx = 0, rz = 0) {
    form('cloth', tint, pad, x, y, z, w, h, d, rotation(rx, 0, rz));
  }
  function shadow(x, z, w, d) {
    form('shade', 0x130e07, contact, x, 0.007, z, w, d, 1, rotation(-Math.PI / 2, 0, 0));
  }
  function drum(key, tint, x, y, z, r, h, bottom = r, sides = 16) {
    const id = bottom / r + '-' + sides;
    if (!shapes.has(id)) shapes.set(id, new T.CylinderGeometry(1, bottom / r, 1, sides));
    form(key, tint, shapes.get(id), x, y, z, r, h, r);
  }
  function beam(key, tint, a, b, w, d = w, round = false) {
    const vec = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
    const length = vec.length();
    const q = new T.Quaternion().setFromUnitVectors(yAxis, vec.normalize());
    form(
      key,
      tint,
      round ? rod : box,
      (a[0] + b[0]) * 0.5,
      (a[1] + b[1]) * 0.5,
      (a[2] + b[2]) * 0.5,
      w,
      length,
      d,
      q,
    );
  }
  function face(key, tint, points, uv, shades = [1, 1, 1, 1]) {
    const b = batch(key),
      base = b.pos.length / 3;
    const coords = points.map((p) => new T.Vector3(...p).applyMatrix4(frame));
    T.Triangle.getNormal(coords[0], coords[1], coords[2], n);
    color.setHex(tint);
    coords.forEach((p, i) => vertex(b, p, n, uv[i * 2], uv[i * 2 + 1], shades[i]));
    b.index.push(base, base + 1, base + 2);
    if (points.length === 4) b.index.push(base, base + 2, base + 3);
  }
  function finish() {
    for (const { key, trim, pos, norm, uv, rgb, index } of batches.values()) {
      const g = new T.BufferGeometry();
      for (const [k, data, size] of [
        ['position', pos, 3],
        ['normal', norm, 3],
        ['uv', uv, 2],
        ['color', rgb, 3],
      ])
        g.setAttribute(k, new T.Float32BufferAttribute(data, size));
      g.setIndex(index);
      g.computeBoundingSphere();
      const mesh = new T.Mesh(g, materials[key]);
      mesh.name = key;
      mesh.userData.detail = trim === true;
      mesh.userData.distant = trim === 'far';
      mesh.visible = trim !== 'far';
      mesh.castShadow = key !== 'lamp' && key !== 'paving' && key !== 'shade';
      mesh.receiveShadow = key !== 'lamp' && key !== 'shade';
      if (trim !== true) mesh.layers.enable(1);
      root.add(mesh);
    }
    for (const g of [box, pad, contact, sphere, rod, ...shapes.values()]) g.dispose();
  }
  return { at, detail, distant, mapPoint, pillow, shadow, block, oval, drum, beam, face, finish, random };
}

// Eight overlapping courses, staggered joints, weathered faces and a thin
// highlight at the lower lip. One seamless material across all the roofs.
function shingles() {
  const size = 512,
    data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const row = y >> 6,
        dy = y % 64,
        u = (x + 19 * (row % 2)) % 512,
        edge = u % 32;
      const board = (u >> 5) + row * 16;
      const streak = Math.sin(2.8 * edge + Math.sin(dy * 0.07) + board) * 4;
      const grit = (((x * 374761393) ^ (y * 668265263)) >>> 24) / 12;
      let shade = 192 + Math.sin(board * 133) * 19 + streak + grit + 28 * (1 - dy / 64);
      if (edge === 0) shade *= 0.48;
      if (dy < 4) shade *= 0.27;
      if (dy === 4) shade *= 1.24;
      if (dy > 46) shade *= 1 - (dy - 46) * 0.032;
      let i = (y * size + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = Math.min(255, shade);
      data[i + 3] = 255;
    }
  const map = new T.DataTexture(data, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return map;
}

function penumbra() {
  const size = 64,
    data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const d = Math.hypot((i % size) - 31.5, Math.floor(i / size) - 31.5) / 32;
    data.set([255, 255, 255, Math.round(255 * Math.max(0, 1 - d * d) ** 2)], 4 * i);
  }
  const tex = new T.DataTexture(data, size, size);
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
export function finishes(maps) {
  const finish = (options = {}) =>
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.73, ...options });
  const wood = finish({
    map: maps.oak,
    normalMap: maps['oak-n'],
    normalScale: new T.Vector2(0.24, 0.24),
    roughness: 0.62,
  });
  wood.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 grain=texture2D(map,vMapUv).rgb;
      float timber=dot(grain,vec3(4.6,9.3,2.1));
      diffuseColor.rgb*=.28+.85*clamp(timber,0.,1.33);
    `,
    );
  };
  const tile = shingles();
  const lamp = finish({ emissive: 0xffdc9f, emissiveIntensity: 0.24 });
  lamp.userData.lantern = true;
  return {
    wood,
    lamp,
    paving: finish({ map: maps.path, normalMap: maps['path-n'], normalScale: new T.Vector2(0.44, 0.44) }),
    roof: finish({ map: tile, bumpMap: tile, bumpScale: 0.014, side: T.DoubleSide, roughness: 0.82 }),
    metal: finish({ metalness: 0.57, roughness: 0.37, side: T.DoubleSide }),
    cloth: finish({ roughness: 0.96, side: T.DoubleSide }),
    leaves: new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
    shade: new T.MeshBasicMaterial({
      vertexColors: true,
      map: penumbra(),
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      toneMapped: false,
    }),
  };
}
