import * as T from 'three';
import { library } from './layout';
import { books, displayed, editions, desks, shelves, deskTop, canSit, libraryArea } from './library';
import { canvasMap, shelfMap, signMap } from './bindings';

const oak = 0xf2d0a2,
  walnut = 0xbb8663,
  ebony = 0x5f402f,
  pine = 0x164c43,
  gilt = 0xd5a15a;

// One draw for ten bindings. Two triangles per cover keep the ray hit
// and its slot stable, even when that binding is out on loan.
function coverGeometry(shelf, mounted, pages) {
  const geo = new T.BufferGeometry(),
    coords = [],
    uv = [],
    indices = [];
  for (const book of books.slice(shelf.index * 10, shelf.index * 10 + 10)) {
    const n = book.index % 10;
    const binding = new T.PlaneGeometry(0.484, 0.69);
    const pose = new T.Matrix4().makeRotationFromEuler(
      new T.Euler(-0.095, 0, 0.016 * Math.sin(4.7 * book.index)),
    );
    pose.setPosition(book.x, book.y, book.z);
    binding.applyMatrix4(pose);
    const map = binding.attributes.uv;
    for (let j = 0; j < 4; j++)
      map.setXY(
        j,
        ((n % 5) + 0.007 + map.getX(j) * 0.986) / 5,
        ((n < 5 ? 1 : 0) + 0.006 + map.getY(j) * 0.988) / 2,
      );
    coords.push(...binding.attributes.position.array);
    uv.push(...map.array);
    const slot = Array.from(binding.index.array, (i) => i + 4 * n);
    indices.push(...slot);
    const page = pose.clone().multiply(new T.Matrix4().makeTranslation(0, 0, -0.063));
    pages.setMatrixAt(book.index, page);
    mounted.push({ pose, page, geo, slot });
    binding.dispose();
  }
  geo.setAttribute('position', new T.Float32BufferAttribute(coords, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  return geo;
}

export function makeLibrary(scene, kit) {
  const { place, parts, approach, blockShape, round, orb, matte, alloy, lamp, maps, structures, leaflet } =
    kit;
  const root = place(library),
    detail = new T.Group();
  root.name = 'Garden library';
  root.add(detail);
  approach(library, root, 10.9, 3.12);
  const timber = new T.MeshStandardMaterial({ map: maps.oak || null, roughness: 0.61, emissive: 0x241308 });
  timber.color.multiplyScalar(1.75);
  const roof = new T.MeshStandardMaterial({ roughness: 0.53, metalness: 0.26 });
  roof.userData.exposed = true;
  const stone = new T.MeshLambertMaterial({ map: maps.rock || null });
  const large = parts(root),
    fine = parts(detail);
  const signTextures = new Map(),
    textures = [],
    mounted = [],
    shelfMaterials = [],
    signs = [],
    targets = [];
  const plank = (x, y, z, w, h, d, color = oak, material = timber, rot, parent = large) =>
    parent.part(blockShape, material, color, x, y, z, w, h, d, rot);
  const trim = (x, y, z, w, h, d, color = gilt, mat = alloy, rot) =>
    plank(x, y, z, w, h, d, color, mat, rot, fine);
  const post = (x, y, z, r, h, color, mat = alloy, parent = fine) =>
    parent.part(round, mat, color, x, y, z, r, h, r);
  const bead = (x, y, z, r, color = gilt, mat = alloy) => fine.part(orb, mat, color, x, y, z, r, r, r);
  const lit = (x, y, z, r) =>
    structures.lanterns.push({
      ...library.world(x, z),
      y: y + library.base,
      reach: r,
      size: 0.085,
      range: 46,
    });
  function sign(parent, x, y, z, w, h, turn, title, sub) {
    const mat = new T.MeshBasicMaterial({ map: new T.Texture(), toneMapped: false });
    const label = new T.Mesh(new T.PlaneGeometry(w, h), mat);
    label.rotation.y = turn;
    label.position.set(x, y, z);
    parent.add(label);
    signs.push({ mat, title, sub, plane: label });
  }
  // Level oak deck on a low stone plinth and a gently sloping threshold.
  plank(0, 0.026, 0, 16.38, 0.22, 22.35, 0xb9b2a5, stone);
  for (let i = -40; i <= 40; i++) {
    const tint = new T.Color(i % 3 ? oak : 0xd2ad82).multiplyScalar(0.84 + 0.11 * Math.sin(i * 34.1));
    for (let j = -2; j <= 2; j++) plank(i * 0.2, 0.153, j * 4.436, 0.197, 0.055, 4.43, tint, timber);
  }
  plank(0, 0.092, 11.68, 3.24, 0.11, 1.22, oak, timber, [0.112, 0, 0]);
  // Forest green standing seams, a raised glazed ridge, paired trusses
  // and a carved gable on both open ends.
  for (const side of [-1, 1]) {
    const turn = [0, 0, -side * 0.273];
    plank(side * 4.98, 5.66, 0, 7.46, 0.175, 24, 0x27574f, roof, turn);
    plank(side * 4.98, 5.53, 0, 7.45, 0.11, 23.89, 0xb88759, timber, turn);
    for (let i = -18; i <= 18; i++)
      plank(side * 4.98, 5.774, i * 0.66, 7.49, 0.07, 0.046, 0x2c5e51, roof, turn);
    plank(side * 8.56, 4.61, 0, 0.18, 0.27, 24.08, ebony);
    plank(side * 8.57, 4.68, 0, 0.22, 0.044, 24.12, gilt, alloy);
    plank(side * 1.48, 6.57, 0, 0.19, 0.32, 24, walnut);
    for (let k = -2; k <= 2; k++) {
      const z = k * 5.5;
      plank(side * 4.98, 5.35, z, 7.42, 0.26, 0.24, walnut, timber, turn);
      plank(side * 8, 2.38, z, 0.32, 4.45, 0.32, oak);
      plank(side * 8, 0.49, z, 0.51, 0.64, 0.51, 0xa48e74, stone);
      for (const y of [0.81, 4.17, 4.39]) plank(side * 8, y, z, 0.42, 0.089, 0.42, gilt, alloy);
      plank(side * 7.4, 3.95, z, 0.2, 1.82, 0.22, walnut, timber, [0, 0, side * 0.79]);
      if (k < 2) {
        for (const y of [0.36, 1.1]) plank(side * 8, y, z + 2.75, 0.19, 0.115, 5.49, oak);
        for (let i = 1; i < 23; i++)
          post(side * 8, 0.73, z + (i * 5.5) / 23, 0.026, 0.76, pine, alloy, large);
      }
    }
    for (const z of [-11, 11]) {
      for (const y of [0.36, 1.1]) plank(side * 4.84, y, z, 6.32, 0.113, 0.18, oak);
      for (let i = 0; i < 26; i++) post(side * (1.76 + i * 0.24), 0.73, z, 0.026, 0.76, pine, alloy, large);
      plank(side * 1.67, 2.48, z, 0.285, 4.64, 0.285, oak);
      plank(side * 1.67, 0.53, z, 0.46, 0.76, 0.46, 0xa98d75, stone);
      for (const h of [0.92, 3.6, 4.34]) plank(side * 1.67, h, z, 0.355, 0.09, 0.355, gilt, alloy);
      for (let j = 0; j < 6; j++) {
        const x = 2.58 + j * 0.87;
        plank(side * x, 5.71 - x * 0.14, z, 0.095, 2.05 - 0.274 * x, 0.086, oak);
      }
    }
  }
  for (const z of [-11, -5.5, 0, 5.5, 11]) {
    plank(0, 4.53, z, 16.3, 0.27, 0.29, walnut);
    plank(0, 4.365, z, 16.3, 0.055, 0.31, gilt, alloy);
    plank(0, 5.54, z, 0.2, 2.01, 0.21, walnut);
    for (const side of [-1, 1])
      plank(side * 2.21, 5.28, z, 4.88, 0.155, 0.182, oak, timber, [0, 0, -side * 0.35]);
  }
  for (let j = -12; j <= 12; j++) plank(0, 6.68, j, 3.06, 0.075, 0.087, pine, alloy);
  // A glass ridge leaves the garden canopy and sky visible from the aisle.
  const glass = new T.MeshStandardMaterial({
    color: 0x97baa9,
    transparent: true,
    opacity: 0.24,
    roughness: 0.28,
    depthWrite: false,
    side: T.DoubleSide,
  });
  glass.userData.exposed = true;
  const skylight = new T.Mesh(new T.PlaneGeometry(3, 24), glass);
  skylight.rotation.x = -Math.PI / 2;
  skylight.position.y = 6.7;
  root.add(skylight);
  plank(0, 3.902, 11.2, 5.41, 1.076, 0.184, walnut);
  sign(root, 0, 3.9, 11.301, 5.3, 0.986, 0, 'Garden Library', 'Reading terrace');
  sign(root, 0, 3.9, 11.099, 5.29, 0.98, Math.PI, 'Reading terrace', 'Tables by the garden');
  sign(root, 0, 3.88, -10.86, 4.65, 0.861, 0, 'Garden Library', editions.length + ' volumes');
  for (let i = 0; i < 4; i++) {
    const z = 7.98 - i * 5.38;
    post(0, 4.014, z, 0.031, 1.05, gilt);
    post(0, 3.4, z, 0.25, 0.44, 0xffedc9, lamp);
    for (const h of [3.158, 3.636]) post(0, h, z, 0.302, 0.059, gilt);
    bead(0, 3.087, z, 0.08);
    lit(0, 3.4, z, 6.36);
  }
  // Handrail planters and paired entrance lamps.
  for (const side of [-1, 1]) {
    large.lantern(library, side * 1.67, 2.73, 11.29, 1.48);
    large.lantern(library, side * 1.92, 1.14, 14.1, 1.04);
    for (const x of [2.1, 6.95]) {
      post(side * x, 0.503, 10.51, 0.331, 0.61, 0xa95938, matte);
      post(side * x, 0.79, 10.51, 0.38, 0.109, 0xbc7651, matte);
      for (let j = 0; j < 16; j++) {
        const a = j * 2.4;
        fine.part(
          leaflet,
          matte,
          j % 3 ? 0x397140 : 0x70863e,
          side * x + 0.242 * Math.sin(a),
          0.96 + 0.14 * Math.sin(j),
          10.51 + 0.241 * Math.cos(a),
          0.092,
          0.39,
          0.046,
          [0.69, a, 0.11],
        );
      }
    }
  }
  // Shallow, layered contact shadows make the feet and joinery sit on the floor.
  const occlusion = new T.MeshBasicMaterial({
    map: new T.Texture(),
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    toneMapped: false,
    color: 0x20150b,
  });
  function shade(x, z, w, d) {
    const shape = new T.Mesh(new T.PlaneGeometry(w, d), occlusion);
    shape.position.set(x, 0.182, z);
    shape.rotation.x = -Math.PI / 2;
    detail.add(shape);
  }
  // A woven runner keeps the central walking line easy to follow.
  plank(0, 0.19, -1.17, 2.72, 0.016, 17.8, 0x753e31, matte);
  for (const x of [-1.31, -1.2, 1.2, 1.31]) trim(x, 0.201, -1.17, 0.03, 0.004, 17.76, 0xd1a96b, matte);
  for (let j = -23; j <= 18; j++)
    for (const side of [-1, 1])
      trim(side * 1.08, 0.202, j * 0.411, 0.076, 0.006, 0.076, 0xd1a96b, matte, [0, 0.785, 0]);

  const pageShape = new T.BoxGeometry(0.467, 0.667, 0.109);
  const paper = new T.MeshLambertMaterial({ color: 0xe4c998 });
  const pageBlocks = new T.InstancedMesh(pageShape, paper, books.length);
  const emptyMatrix = new T.Matrix4().makeScale(0, 0, 0);
  detail.add(pageBlocks);
  function onShelf(index, present) {
    const { geo, slot, page } = mounted[index];
    geo.index.array.set(present ? slot : [0, 0, 0, 0, 0, 0], (index % 10) * 6);
    geo.index.needsUpdate = true;
    pageBlocks.setMatrixAt(index, present ? page : emptyMatrix);
    pageBlocks.instanceMatrix.needsUpdate = true;
  }
  const chairHit = new T.BoxGeometry(0.67, 0.84, 0.68),
    hitMaterial = new T.MeshBasicMaterial({ visible: false });
  // Face-out editions in sliding brass cradles. A raised end panel identifies
  // the section from midway down the aisle, before the covers come into view.
  for (const shelf of shelves) {
    const { x, z, index, topic } = shelf,
      side = Math.sign(x);
    shade(x, z, 5.3, 2.15);
    plank(x, 1.45, z - 0.2, 3.62, 2.54, 0.186, 0x965b39);
    const caseFinish = index === 0 ? 0x275775 : walnut;
    plank(x, 2.64, z, 3.88, 0.172, 0.88, caseFinish);
    if (index === 0) {
      // Gilt stars and a small house-shaped pediment mark the children's case.
      for (const side of [-1, 1]) {
        trim(x + side * 0.56, 3.006, z + 0.31, 1.26, 0.091, 0.132, 0x355f79, matte, [0, 0, -side * 0.35]);
        trim(x + side * 0.55, 3.04, z + 0.319, 1.2, 0.025, 0.151, gilt, alloy, [0, 0, -side * 0.35]);
        for (let j = 0; j < 3; j++) {
          const radius = 0.083 - j * 0.014;
          for (const angle of [0, Math.PI / 4])
            trim(x + side * (1.15 + 0.214 * j), 2.46, z + 0.394, radius, radius, 0.028, gilt, alloy, [
              0,
              0,
              angle,
            ]);
        }
      }
      bead(x, 3.187, z + 0.306, 0.086);
    }
    plank(x, 2.768, z, 3.94, 0.086, 0.93, oak);
    plank(x, 0.357, z, 3.72, 0.34, 0.736, caseFinish);
    for (const dx of [-1.77, 1.77]) {
      plank(x + dx, 1.49, z, 0.176, 2.3, 0.806, oak);
      for (const dz of [-0.398, 0.398]) trim(x + dx, 1.49, z + dz, 0.037, 2.18, 0.026);
    }
    for (const y of [0.766, 1.545, 2.32]) {
      plank(x, y, z, 3.55, 0.078, 0.746, oak);
      trim(x, y, z + 0.375, 3.34, 0.018, 0.018);
    }
    for (let j = 0; j < 5; j++)
      trim(x + (j - 2) * 0.65, 0.591, z + 0.222, 0.55, 0.169, 0.052, 0x633629, timber);
    sign(detail, x, 2.466, z + 0.411, 1.766, 0.302, 0, topic);
    sign(detail, x, 2.35, z - 0.41, 2.15, 0.392, Math.PI, topic);
    plank(x - side * 1.85, 1.495, z, 0.058, 2.174, 0.693, pine, matte);
    sign(detail, x - side * 1.887, 1.59, z, 1.9, 0.45, (-side * Math.PI) / 2, topic);
    signs[signs.length - 1].plane.rotation.order = 'YXZ';
    signs[signs.length - 1].plane.rotation.z = Math.PI / 2;
    // Brass inlay and fielded panels on the return side.
    for (let j = -2; j <= 2; j++) {
      trim(x + j * 0.64, 1.395, z - 0.311, 0.609, 1.554, 0.093, walnut, timber);
      trim(x + j * 0.64, 1.395, z - 0.37, 0.515, 1.41, 0.029, oak, timber);
      trim(x + j * 0.64, 1.395, z - 0.391, 0.19, 0.19, 0.014, gilt, alloy, [0, 0, Math.PI * 0.25]);
    }
    const art = new T.MeshBasicMaterial({ map: new T.Texture() });
    shelfMaterials.push(art);
    const bindings = new T.Mesh(coverGeometry(shelf, mounted, pageBlocks), art);
    bindings.userData.shelf = shelf;
    detail.add(bindings);
    targets.push(bindings);
    // Warm strip under the cornice throws light over the front covers.
    trim(x, 2.54, z + 0.323, 3.28, 0.019, 0.023, 0xffdfb7, lamp);
    lit(x, 2.37, z + 0.66, 3.28);
  }
  for (const [i, seat] of desks.entries()) {
    const t = deskTop(seat),
      a = -seat.angle;
    const local = (x, z) => [
      seat.x + Math.cos(a) * x + Math.sin(a) * z,
      seat.z - Math.sin(a) * x + Math.cos(a) * z,
    ];
    shade(seat.x, seat.z, 1.45, 1.51);
    shade(t.x, t.z, 2.31, 2.35);
    post(t.x, 0.257, t.z, 0.321, 0.105, ebony, alloy);
    post(t.x, 0.557, t.z, 0.095, 0.577, pine, alloy);
    for (const y of [0.304, 0.402, 0.763]) post(t.x, y, t.z, 0.137, 0.042, gilt);
    const table = i % 3 === 0;
    if (table) {
      trim(t.x, 0.904, t.z, 1.37, 0.113, 1.032, oak, timber, [0, a, 0]);
      trim(t.x, 0.845, t.z, 1.33, 0.032, 1.013, gilt, alloy, [0, a, 0]);
    } else {
      post(t.x, 0.904, t.z, 0.623, 0.113, oak, timber);
      post(t.x, 0.845, t.z, 0.606, 0.032, gilt);
    }
    for (const side of [-1, 1]) {
      for (const z of [-0.21, 0.224]) {
        const [x1, z1] = local(side * 0.253, z);
        trim(x1, z > 0 ? 0.758 : 0.4, z1, 0.059, z > 0 ? 1.155 : 0.429, 0.058, walnut, timber, [0, a, 0]);
      }
      const [x1, z1] = local(side * 0.282, 0.035);
      trim(x1, 0.855, z1, 0.067, 0.058, 0.499, oak, timber, [0, a, 0]);
      const [x2, z2] = local(side * 0.282, -0.157);
      post(x2, 0.741, z2, 0.021, 0.22, gilt);
    }
    trim(seat.x, 0.59, seat.z, 0.58, 0.09, 0.533, oak, timber, [0, a, 0]);
    const finish = i % 2 ? 0x254a3c : 0x813b2a;
    trim(seat.x, 0.653, seat.z, 0.546, 0.095, 0.48, finish, matte, [0, a, 0]);
    const [bx, bz] = local(0, 0.237);
    trim(bx, 1.3, bz, 0.598, 0.111, 0.074, oak, timber, [0, a, 0]);
    trim(bx, 1.122, bz, 0.482, 0.272, 0.059, finish, matte, [0, a, 0]);
    // Banker's lamp and a gilt pull on the far side of the table.
    const [lx, lz] = local(0.385, -0.992);
    post(lx, 0.986, lz, 0.114, 0.046, gilt);
    post(lx, 1.151, lz, 0.021, 0.316, gilt);
    fine.part(orb, alloy, pine, lx, 1.346, lz, 0.205, 0.117, 0.127, [0, a, 0]);
    post(lx, 1.268, lz, 0.118, 0.033, 0xffefc4, lamp);
    lit(lx, 1.35, lz, 2.61);
    const marker = new T.Mesh(chairHit, hitMaterial);
    marker.position.set(seat.x, 0.915, seat.z);
    marker.userData.seat = seat;
    detail.add(marker);
    targets.push(marker);
  }
  large.finish();
  fine.finish();
  const held = new T.Group();
  const heldFront = new T.Mesh(
    new T.PlaneGeometry(0.484, 0.69),
    new T.MeshBasicMaterial({
      map: new T.Texture(),
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
    }),
  );
  heldFront.renderOrder = 13;
  const bottom = new T.Mesh(
    pageShape,
    new T.MeshBasicMaterial({
      color: 0xe1c599,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
    }),
  );
  bottom.position.z = -0.061;
  bottom.renderOrder = 12;
  held.add(heldFront, bottom);
  held.visible = false;
  scene.add(held);
  const dst = new T.Vector3(),
    rot = new T.Quaternion(),
    up = new T.Euler();
  let picked = null,
    raise = 0,
    occluded = false;
  function prepare(mat, map) {
    mat.map.dispose();
    mat.map = map;
    textures.push(map);
  }
  function bind(shelf, page) {
    const mat = shelfMaterials[shelf.index];
    if (mat.userData.page !== page) {
      mat.map.dispose();
      mat.map = shelfMap(shelf, page);
      mat.userData.page = page;
    }
    return mat.map;
  }
  function pick(ray, s) {
    if (!detail.visible || s.mode !== 'walk' || s.reading) return null;
    const at = library.local(s.x, s.z);
    for (const hit of ray.intersectObjects(targets, false)) {
      const { shelf, seat } = hit.object.userData;
      const book = shelf && displayed(s, shelf, Math.floor(hit.faceIndex / 2));
      if (book && !s.volume && libraryArea(s) === 'inside' && at.z > book.z) return { book };
      if (seat && s.volume && canSit(at, seat)) return { seat };
    }
    return null;
  }
  let ready = 0,
    init = 0;
  function update(s, camera, dt, reduced, dusk) {
    const d2 = (s.x - library.center.x) ** 2 + (s.z - library.center.z) ** 2;
    root.visible = d2 < 132 ** 2;
    detail.visible = d2 < 35 ** 2;
    if (root.visible && d2 < 40 ** 2 && init < signs.length) {
      const end = Math.min(signs.length, init + (detail.visible ? 4 : 1));
      while (init < end) {
        const { mat, title, sub } = signs[init++];
        if (!sub && signTextures.has(title)) {
          mat.map.dispose();
          mat.map = signTextures.get(title);
        } else {
          prepare(mat, signMap(title, sub));
          if (!sub) signTextures.set(title, mat.map);
        }
      }
    }
    if (detail.visible) {
      if (!occluded) {
        prepare(
          occlusion,
          canvasMap(64, 64, (c) => {
            const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
            g.addColorStop(0, '#fff');
            g.addColorStop(0.55, '#ffffff9f');
            g.addColorStop(1, '#fff0');
            c.fillStyle = g;
            c.fillRect(0, 0, 64, 64);
          }),
        );
        occluded = true;
      }
      if (ready < shelves.length) ready++;
      for (let i = 0; i < ready; i++) bind(shelves[i], s.shelfPages?.[i] || 0);
      for (const mat of shelfMaterials) mat.color.setScalar(1.19 + 0.37 * dusk);
    }
    if (picked !== s.volume) {
      if (picked) onShelf(picked.index, true);
      picked = s.volume;
      raise = 0;
      if (picked) {
        const source = mounted[picked.index];
        onShelf(picked.index, false);
        held.position.setFromMatrixPosition(source.pose);
        root.localToWorld(held.position);
        held.quaternion.setFromRotationMatrix(source.pose).premultiply(root.quaternion);
        heldFront.material.map = bind(picked.shelf, picked.page);
        const start = (picked.index % 10) * 8;
        heldFront.geometry.attributes.uv.array.set(source.geo.attributes.uv.array.subarray(start, start + 8));
        heldFront.geometry.attributes.uv.needsUpdate = true;
      }
    }
    held.visible = !!picked && !s.reading;
    if (held.visible) {
      raise = reduced ? 1 : Math.min(1, raise + dt * 2.12);
      const lift = 1 - (1 - raise) ** 3;
      const inspect = s.inspect;
      const extent = 0.27 * Math.tan((camera.fov * Math.PI) / 360);
      const w = extent * camera.aspect;
      const depth = inspect ? Math.min(extent * 1.09, w * 1.45) : Math.min(extent * 0.666, w * 0.64);
      dst.set(
        inspect ? 0 : w * 0.584,
        inspect
          ? extent * 0.04
          : -extent * (camera.aspect < 0.83 ? 0.245 : 0.485) +
              (reduced ? 0 : 0.0013 * s.speed * Math.sin(s.time * 5)),
        -0.27,
      );
      dst.applyQuaternion(camera.quaternion).add(camera.position);
      rot.setFromEuler(up.set(inspect ? -0.052 : -0.295, inspect ? -0.09 : -0.28, inspect ? -0.049 : -0.14));
      rot.premultiply(camera.quaternion);
      held.position.lerp(dst, lift);
      held.quaternion.slerp(rot, lift);
      held.scale.setScalar(1 + (depth / 0.69 - 1) * lift);
      heldFront.material.color.setScalar(1 - 0.24 * dusk);
    }
  }
  return {
    update,
    pick,
    dispose() {
      textures.forEach((m) => m.dispose());
      shelfMaterials.forEach((m) => m.map.dispose());
    },
  };
}
