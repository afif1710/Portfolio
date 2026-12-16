import * as T from 'three';
import { docks, clamp, shoreDistance } from './layout';
import { joinery } from './joinery';

// The breast faces +Z. The neck, head, bill and eyes move together around
// a low pivot above the breast, with the waterline through the lower body.
function mallard(male, head, material) {
  const root = new T.Group();
  const { oval, finish, beam, random } = joinery(root, { feather: material });
  const part = (...args) => oval('feather', ...args);
  const umber = 0x392720,
    cream = 0xeee5cd;
  if (head) {
    const cap = male ? 0x10503f : 0x64442b,
      cheek = male ? 0x14614d : 0xd5ae78;
    part(cheek, 0, 0.047, 0, 0.049, 0.099, 0.055, 0.0, 0.21);
    part(cap, 0, 0.113, 0.023, 0.072, 0.077, 0.084);
    part(cheek, 0, 0.091, 0.043, 0.073, 0.054, 0.07);
    part(male ? 0x173c34 : 0x443123, 0, 0.146, 0.029, 0.058, 0.048, 0.067);
    part(male ? cream : 0xb78b56, 0, 0.008, -0.005, 0.054, 0.021, 0.059);
    // Two flattened, tapering mandibles with a dark nail and nostrils.
    part(0xa86c22, 0, 0.078, 0.131, 0.039, 0.012, 0.068, 0, 0.125);
    part(male ? 0xedb735 : 0xda8334, 0, 0.088, 0.126, 0.04, 0.018, 0.071, 0, 0.173);
    part(male ? 0xe4a830 : 0x624737, 0, 0.101, 0.09, 0.032, 0.021, 0.042, 0, 0.32);
    part(umber, 0, 0.077, 0.193, 0.015, 0.007, 0.007);
    for (const s of [-1, 1]) {
      if (!male) part(umber, s * 0.061, 0.124, 0.022, 0.012, 0.012, 0.068, s * 0.07, -0.13);
      part(male ? 0x173023 : 0xebc48d, s * 0.064, 0.122, 0.061, 0.009, 0.015, 0.016);
      part(0x120e0b, s * 0.07, 0.122, 0.061, 0.008, 0.01, 0.01);
      part(0xfff9ed, s * 0.076, 0.126, 0.064, 0.002, 0.0024, 0.0024);
      part(umber, s * 0.018, 0.108, 0.126, 0.004, 0.003, 0.009);
    }
  } else {
    const back = male ? 0x6b6155 : 0x835e41;
    part(male ? 0xbdb7a8 : 0xab8056, 0, 0.049, -0.01, 0.138, 0.131, 0.288);
    part(male ? 0x723822 : 0xb48a5c, 0, 0.084, 0.14, 0.118, 0.132, 0.137, 0, 0.19);
    part(back, 0, 0.125, -0.052, 0.112, 0.067, 0.199);
    part(cream, 0, 0.106, -0.238, 0.088, 0.054, 0.109, 0, 0.34);
    part(umber, 0, 0.133, -0.245, 0.076, 0.044, 0.092, 0, 0.24);
    for (const side of [-1, 1]) {
      part(back, side * 0.081, 0.114, -0.042, 0.058, 0.073, 0.207, -side * 0.18, 0.01);
      for (let j = 0; j < 8; j++) {
        const shade = male ? [0x847d72, 0x998f82, 0xafa898] : [0x936f49, 0x755138, 0xc19560];
        const x = side * (0.134 - 0.005 * j),
          y = 0.089 + 0.009 * j,
          z = -0.012 - 0.019 * j;
        part(shade[j % 3], x, y, z, 0.011, 0.018, 0.093, -side * 0.225, 0.155);
      }
      // Iridescent speculum bordered by narrow ivory coverts.
      for (const [y, c, h] of [
        [0.095, cream, 0.025],
        [0.098, 0x263c72, 0.0175],
        [0.125, cream, 0.005],
      ])
        part(c, side * 0.119, y, -0.147, 0.011, h, 0.071, -side * 0.36, 0.18);
      for (let j = 0; j < (male ? 9 : 30); j++) {
        const a = random() * 1.47,
          h = 0.058 + 0.097 * random();
        const scale = Math.sqrt(1 - ((h - 0.084) / 0.132) ** 2);
        part(
          male ? 0x5d3022 : 0x624021,
          side * 0.118 * scale * Math.cos(a),
          h,
          0.14 + 0.137 * scale * Math.sin(a),
          0.004,
          0.005,
          0.012,
          -side * a,
          0.24,
        );
      }
      if (male)
        beam('feather', 0x252a23, [side * 0.017, 0.153, -0.234], [side * 0.022, 0.212, -0.297], 0.013, 0.016);
    }
  }
  finish();
  return root.children[0].geometry;
}

// The pairs circle in open water just beyond each landing. Offset along
// the same course keeps the smaller bird in the wake of its companion.
export function duckCourse(i, time) {
  const pair = Math.floor(i / 2),
    dock = docks[pair],
    follower = i % 2;
  const phase = time * (0.21 + pair * 0.013) + pair * 1.29 + 2.83;
  const t = phase + 0.15 * Math.sin(phase * 1.75) - follower * 0.81;
  const side = (pair % 2 ? 1 : -1) * ((1.27 + follower * 0.32) * Math.sin(t) + 0.13 * Math.sin(2 * t));
  const forward = 6.45 + (3.29 + follower * 0.29) * Math.cos(t) + 0.16 * Math.sin(t * 3);
  const dx = Math.sin(dock.boatYaw),
    dz = -Math.cos(dock.boatYaw);
  return { x: dock.boatX + dx * forward - dz * side, z: dock.boatZ + dz * forward + dx * side };
}

const surface = (x, z, t) =>
  0.014 * Math.sin(x * 1.2 - z * 0.7 + t * 1.8) + 0.009 * Math.sin(-z * 3 - t * 2.1);
function wakeGeometry() {
  const points = [],
    colors = [],
    index = [];
  for (const side of [-1, 1])
    for (let row = 0; row < 3; row++) {
      const base = points.length / 3;
      for (let i = 0; i <= 24; i++) {
        const f = i / 24;
        const width = 0.02 * Math.sin(f * Math.PI) ** 0.46;
        const z = 0.17 - row * 0.21 - f * (1.29 - 0.25 * row);
        for (const w of [0, width]) {
          points.push(side * (0.072 + 0.57 * f ** 0.7 + w + 0.019 * Math.sin(12 * f + row)), 0, z);
          colors.push(0.64, 0.81, 0.75, (1 - f) ** 1.4 * 0.53);
        }
        const a = base + 2 * i;
        if (i) index.push(a - 2, a - 1, a, a, a - 1, a + 1);
      }
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 4));
  g.setIndex(index);
  return g;
}

export function createDucks(scene) {
  const plumage = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 });
  const foam = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const meshes = [];
  const batch = (g, m) => {
    const mesh = new T.InstancedMesh(g, m, docks.length * 2);
    mesh.frustumCulled = false;
    mesh.receiveShadow = m === plumage;
    if (m === plumage) mesh.layers.enable(1);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  const birds = [true, false].map((male) => [
    batch(mallard(male, false, plumage), plumage),
    batch(mallard(male, true, plumage), plumage),
  ]);
  const wakes = batch(wakeGeometry(), foam);
  const pose = new T.Object3D(),
    neck = new T.Object3D();
  const flock = Array.from({ length: docks.length * 2 }, (_, i) => ({ ...duckCourse(i, 0), angle: null }));
  let last = 0;
  function update(time, s, reduced) {
    const dt = clamp(time - last, 0, 0.1);
    last = time;
    for (const m of meshes) m.count = 0;
    const fx = Math.sin(s.boat.yaw),
      fz = -Math.cos(s.boat.yaw);
    for (const [i, duck] of flock.entries()) {
      const target = duckCourse(i, time),
        lead = duckCourse(i, time + 0.45);
      const desired = Math.atan2(lead.x - target.x, lead.z - target.z);
      const dx = target.x - s.boat.x,
        dz = target.z - s.boat.z;
      const distance = Math.hypot(dx, dz);
      const cross = dx * -fz + dz * fx,
        forward = fx * dx + fz * dz;
      // Yield to the moving boat gradually and drift back into formation.
      if (distance < 6 && s.mode === 'boat') {
        // Pick a side once on approach. Don't turn back across the bow.
        if (duck.pass == null) duck.pass = Math.sign(cross) || 1;
        const room = 2.05 * clamp((6 - Math.abs(forward)) / 3.4, 0, 1);
        const steer = duck.pass * Math.max(0, room - duck.pass * cross);
        target.x -= fz * steer;
        target.z += fx * steer;
      } else duck.pass = null;
      // A passing hull can push both partners toward the same spot.
      if (i % 2) {
        const partner = flock[i - 1];
        const x = target.x - partner.x,
          z = target.z - partner.z;
        const separation = Math.hypot(x, z);
        if (separation < 0.91) {
          const away = Math.atan2(x, z);
          target.x += (0.91 - separation) * Math.sin(away);
          target.z += (0.91 - separation) * Math.cos(away);
        }
      }
      const dist = Math.hypot(target.x - duck.x, target.z - duck.z);
      const movingAway = dist > 0.33;
      const heading = movingAway ? Math.atan2(target.x - duck.x, target.z - duck.z) : desired;
      if (duck.angle === null) duck.angle = heading;
      const diff = heading - duck.angle;
      duck.angle += Math.atan2(Math.sin(diff), Math.cos(diff)) * (1 - Math.exp(-6 * dt));
      const speed = Math.min(1 - Math.exp(-6.5 * dt), (dt * 2.64) / Math.max(0.001, dist));
      const x = duck.x + (target.x - duck.x) * speed,
        z = duck.z + (target.z - duck.z) * speed;
      if (shoreDistance(x, z) < -1.6) {
        duck.x = x;
        duck.z = z;
      }
      if ((duck.x - s.x) ** 2 + (duck.z - s.z) ** 2 > 66 ** 2) continue;
      const phase = time * 2.68 + i * 5.31;
      const y = surface(duck.x, duck.z, time);
      pose.position.set(duck.x, y, duck.z);
      pose.scale.setScalar(i % 2 ? 0.955 : 1.067);
      pose.rotation.set(
        reduced ? 0 : 0.031 * Math.sin(phase),
        duck.angle,
        reduced ? 0 : 0.035 * Math.cos(phase * 0.72),
        'YXZ',
      );
      pose.updateMatrix();
      const [body, head] = birds[i % 2];
      body.setMatrixAt(body.count++, pose.matrix);
      const dip = reduced ? 0 : Math.max(0, Math.sin(0.52 * time + 3.77 * i)) ** 36;
      neck.position.set(0, 0.183 - 0.066 * dip, 0.162 + 0.047 * dip);
      neck.rotation.set(
        0.72 * dip + (reduced ? 0 : 0.054 * Math.cos(phase)),
        0.32 * Math.sin(phase * 0.41),
        0,
        'YXZ',
      );
      neck.updateMatrix();
      head.setMatrixAt(head.count++, neck.matrix.premultiply(pose.matrix));
      pose.position.y = 0.019 + y * 0.42;
      pose.rotation.set(0, duck.angle, 0);
      pose.updateMatrix();
      wakes.setMatrixAt(wakes.count++, pose.matrix);
    }
    for (const m of meshes) {
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
  }
  return {
    update,
    dispose() {
      for (const mesh of meshes) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      }
      plumage.dispose();
      foam.dispose();
    },
  };
}
