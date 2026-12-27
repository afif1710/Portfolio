import { winterBranches } from './winterBranches';
import { bakeCanopy } from './sunlight';
import textures from './data/textures.json';
import { detailLevel, upload, samplePigmentAtlas, shadeFolds, viewSlope } from './foliage';
const ASSETS = '/garden/trees/';
const TURN = Math.PI * 2;
const PHYLLOTAXIS = Math.PI * (3 - Math.sqrt(5));
const SPECIES = {
  oak: { height: 14, trunk: 0.033, spread: 0.43, names: ['Pedunculate oak', 'Red oak'] },
  maple: { height: 10, trunk: 0.023, spread: 0.35, names: ['Field maple', 'Red maple'] },
  beech: { height: 15, trunk: 0.025, spread: 0.32, names: ['Beech', 'Hornbeam'] },
  birch: { height: 13, trunk: 0.015, spread: 0.23, names: ['Silver birch'] },
  bloom: { height: 7, trunk: 0.024, spread: 0.43, names: ['Flowering cherry', 'Crabapple'] },
  fruit: { height: 5.8, trunk: 0.025, spread: 0.41, names: ['Apple', 'Pear', 'Plum', 'Quince'] },
  willow: { height: 11, trunk: 0.036, spread: 0.45, names: ['Weeping willow'] },
  alder: { height: 12, trunk: 0.022, spread: 0.24, names: ['Alder'] },
  pine: { height: 16, trunk: 0.016, spread: 0.22, names: ['Black pine'] },
  fir: { height: 15, trunk: 0.018, spread: 0.2, names: ['Silver fir', 'Spruce'] },
  bamboo: { height: 8.5, trunk: 0.012, spread: 0.21, names: ['Golden bamboo'] },
  palm: { height: 8.5, trunk: 0.023, spread: 0.32, names: ['Date palm'] },
};
const GROVES = {
  oak: ['oak', 'oak', 'beech', 'maple'],
  wood: ['oak', 'maple', 'beech', 'beech', 'birch', 'pine'],
  orchard: ['fruit', 'fruit', 'fruit', 'bloom'],
  willow: ['willow', 'willow', 'alder'],
  bamboo: ['bamboo'],
  birch: ['birch', 'birch', 'alder'],
  pine: ['pine', 'fir', 'pine'],
  maple: ['maple', 'maple', 'bloom', 'beech'],
  palm: ['palm'],
};
const FRUIT = {
  Apple: { color: 0xd6391b, width: 0.046, height: 0.043 },
  Pear: { color: 0xc2bf37, width: 0.045, height: 0.063 },
  Plum: { color: 0x773c76, width: 0.031, height: 0.039 },
  Quince: { color: 0xf5c842, width: 0.053, height: 0.061 },
};

function generator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Branches and twigs share two indexed meshes per species. Generate the geometry
// at its natural height in metres, then vary the age and proportions per planting.
function buildTree(T, kind, detail, winter) {
  const spec = SPECIES[kind];
  const random = generator(4391 + Object.keys(SPECIES).indexOf(kind) * 417);
  const V = T.Vector3;
  const east = new V(1, 0, 0);
  const up = new V(0, 1, 0);
  const radial = (azimuth, radius, y) => new V(Math.cos(azimuth) * radius, y, Math.sin(azimuth) * radius);
  const output = () => ({ positions: [], normals: [], uvs: [], colors: [], index: [] });
  const bark = output(),
    leaves = output(),
    fine = { ...output(), origins: [] },
    fruit = [],
    forks = [];
  const height = spec.height,
    radius = height * spec.trunk;
  const birch = kind === 'birch';
  const middle = birch || kind === 'alder';
  const leafy = middle || kind === 'beech' || kind === 'oak' || kind === 'fruit';
  const green = kind !== 'maple' && kind !== 'bloom';
  const branchTint = birch ? [3.12, 3.32, 3.42] : [1, 0.99, 0.95];
  const barkTint = kind === 'bamboo' ? [0.72, 1.37, 0.4] : kind === 'palm' ? [0.76, 0.68, 0.55] : branchTint;

  function mesh(data) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(data.normals, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(data.uvs, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(data.colors, 3));
    if (data.origins) geometry.setAttribute('twigOrigin', new T.Float32BufferAttribute(data.origins, 3));
    geometry.setIndex(data.index);
    geometry.computeBoundingSphere();
    return geometry;
  }

  function limb(points, widths, sides) {
    if (!detail) winter?.limb(points, widths);
    // Interpolate the trunk through its original branch junctions.
    if (detail && sides === 12) {
      const curve = new T.CatmullRomCurve3(points);
      points = curve.getPoints((points.length - 1) * 2);
      widths = points.map((_, i) =>
        i % 2 ? (widths[(i - 1) / 2] + widths[(i + 1) / 2]) * 0.5 : widths[i / 2],
      );
    }
    const offset = bark.positions.length / 3;
    const first = points[1].clone().sub(points[0]).normalize();
    let axis = Math.abs(first.y) < 0.9 ? up.clone() : new V(1, 0, 0);
    let distance = 0;
    for (let ring = 0; ring < points.length; ring++) {
      const p = points[ring];
      const prev = points[ring - 1] || p,
        next = points[ring + 1] || p;
      const direction = next.clone().sub(prev).normalize();
      const cross = direction.clone().cross(axis).normalize();
      axis = cross.clone().cross(direction).normalize();
      distance += p.distanceTo(prev);
      const shade = 0.45 + 0.48 * Math.min(1, Math.max(0, p.y) * 1.75);
      for (let i = 0; i <= sides; i++) {
        const angle = (TURN * i) / sides;
        const normal = axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(cross, Math.sin(angle));
        const flute = Math.sin(angle * 5 + p.y * 1.3);
        const flare = Math.max(0, 1 - p.y) * (sides >= 7 ? 0.094 : 0);
        const profile = widths[ring] * (1 + (0.063 + flare) * flute);
        const pos = p.clone().addScaledVector(normal, profile);
        bark.positions.push(pos.x, pos.y, pos.z);
        bark.normals.push(normal.x, normal.y, normal.z);
        bark.uvs.push((i / sides) * Math.max(0.12, widths[0] * 2.8), distance * 0.45);
        // The papery pale surface on mature birch stems gives way to
        // much darker twigs, especially near the outer crown.
        const age = birch ? 0.29 + 0.71 * Math.min(1, widths[ring] / 0.102) : 1;
        const grain = age * shade * (1 + flute * (0.06 + flare));
        bark.colors.push(barkTint[0] * grain, barkTint[1] * grain, barkTint[2] * grain);
        if (ring > 0 && i < sides) {
          const a = offset + (ring - 1) * (sides + 1) + i,
            b = a + sides + 1;
          bark.index.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
  }

  // The last two atlas tiles hold individual leaf and needle portraits.
  // Use a separate seed for fine growth so the coarse boughs, fruit and
  // bird perches stay registered when the additional mesh is culled.
  const buds = generator(5703 + Object.keys(SPECIES).indexOf(kind) * 973);
  const speciesLeaf = {
    maple: 0,
    oak: 1,
    birch: 2,
    alder: 2,
    willow: 3,
    pine: 4,
    fir: 4,
    beech: 5,
    bamboo: 6,
    palm: 6,
    fruit: 7,
    bloom: 7,
  }[kind];
  const leafCount = { willow: 5, bamboo: 3, pine: 4, fir: 4, palm: 4 }[kind] || 6;

  const leafLength = [0.147, 0.132, birch ? 0.072 : 0.087, 0.166, 0.216, 0.102, 0.168, 0.113][speciesLeaf];

  // Fold the two halves about a shared midrib. Six vertices suffice for
  // the silhouette, an upturned spine and a curved, slightly drooping tip.
  function blade(root, foot, axis, size, width, twist, shade, pigment) {
    const id = speciesLeaf;
    const u = (2 + Math.floor(id / 4) + 0.5 * (id % 2)) / 4;
    const v = id % 4 < 2 ? 1 / 6 : 0;
    const offset = fine.positions.length / 3;
    const side = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.96 ? east : up)
      .normalize()
      .applyAxisAngle(axis, twist);
    const face = side.clone().cross(axis).normalize();
    const bend = size * (0.1 + 0.17 * buds());
    const amber = buds() - 0.5;
    for (let j = 0; j < 3; j++) {
      for (let t = 0; t <= 1; t++) {
        const p = foot
          .clone()
          .addScaledVector(axis, t * size)
          .addScaledVector(side, (j - 1) * width);
        const fold = j === 1 ? 0 : -width * (0.21 + 0.25 * t);
        p.addScaledVector(face, fold);
        p.y -= bend * t;
        const normal = face
          .clone()
          .addScaledVector(side, (j - 1) * 0.44)
          .addScaledVector(axis, 0.45 * t)
          .normalize();
        fine.positions.push(p.x, p.y, p.z);
        fine.normals.push(normal.x, normal.y, normal.z);
        fine.uvs.push(u + (0.012 + 0.488 * j) / 8, v + (0.012 + 0.976 * t) / 6);
        fine.origins.push(root.x, root.y, root.z);
        const energy = shade * (t ? 0.99 : 0.82);
        fine.colors.push(
          energy * pigment[0] * (1 + 0.24 * amber),
          energy * pigment[1] * (1 - 0.35 * amber),
          energy * pigment[2],
        );
      }
    }
    for (let i = offset; i < offset + 4; i += 2) fine.index.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
  }

  // A tapered three-sided petiole carries leaves in pairs or alternating
  // along the terminal shoot. The root is also its animation pivot.
  function sprayTip(root, dir, colour) {
    const needle = speciesLeaf === 4,
      narrow = speciesLeaf === 3 || speciesLeaf === 6;
    const axis = dir
      .clone()
      .add(radial(buds() * TURN, 0.39, 0.11))
      .normalize();
    const side = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.96 ? east : up)
      .normalize();
    const offset = fine.positions.length / 3;
    const length = (0.16 + buds() * 0.18) * (needle ? 1.4 : 1);
    for (let j = 0; j < 4; j++) {
      const n = side.clone().applyAxisAngle(axis, (j * TURN) / 3);
      const p = j === 3 ? root.clone().addScaledVector(axis, length) : root.clone().addScaledVector(n, 0.006);
      fine.positions.push(p.x, p.y, p.z);
      fine.normals.push(n.x, n.y, n.z);
      fine.origins.push(root.x, root.y, root.z);
      // Sample a solid point in the centre of the oak master.
      fine.uvs.push(0.6875, 0.25);
      fine.colors.push(0.41, 0.26, 0.14);
      if (j < 3) fine.index.push(offset + j, offset + ((j + 1) % 3), offset + 3);
    }
    const light = (0.85 + 0.48 * buds()) * (0.7 + (0.42 * root.y) / height);
    for (let j = 0; j < leafCount; j++) {
      const t = (j + 1) / leafCount;
      const p = root.clone().addScaledVector(axis, t * length);
      const angle = (j % 2 ? -1 : 1) * (0.7 + 0.36 * buds());
      const vein = axis
        .clone()
        .multiplyScalar(j === leafCount - 1 ? 1.45 : 0.31 + 0.32 * buds())
        .addScaledVector(side, angle)
        .addScaledVector(up, buds() * 0.73 - 0.18)
        .normalize();
      const size = leafLength * (0.73 + 0.54 * buds());
      const width = size * (narrow ? 0.116 : speciesLeaf === 0 ? 0.5 : speciesLeaf === 1 ? 0.385 : 0.36);
      blade(root, p, vein, size, width, (buds() - 0.5) * 1.95, light * (0.79 + 0.4 * buds()), colour);
    }
  }

  // Each twig fans out around a curved spine. At riding distance the
  // irregular raised centre breaks the flat edge of a single leaf card.
  function shoot(start, end, width, tile, twist, color, sag = 0.08) {
    const offset = leaves.positions.length / 3;
    const direction = end.clone().sub(start).normalize();
    const tangent = Math.abs(direction.y) > 0.98 ? east : up;
    const across = direction.clone().cross(tangent).normalize().applyAxisAngle(direction, twist);
    const plane = across.clone().cross(direction).normalize();
    const normal = new V(end.x * 0.26, 0.42 + (end.y / height - 0.55) * 2.15, end.z * 0.26)
      .addScaledVector(direction, 0.45)
      .normalize();
    const exposed = Math.min(1, Math.hypot(end.x, end.z) / (height * spec.spread));
    const arch = 0.54 + 0.26 * Math.sin(3.7 * end.x + end.z * 5.6);
    const drape = tile === 2 && direction.y < -0.88;
    const steps = detail && drape ? 4 : drape || (detail && width > 0.74) ? 2 : 1;
    const folded = detail && !drape && (width > (leafy ? 0.87 : 1.16) || tile === 7 || tile === 9);
    const curlBias = leafy ? 0.13 * Math.sin(end.x * 2.7 + end.z * 4.5) : 0;
    const columns = folded ? 3 : 2;
    for (let row = 0; row <= steps; row++) {
      const t = row / steps;
      const center = start.clone().lerp(end, t);
      center.y += 4 * t * (1 - t) * sag;
      const bow = 4 * t * (1 - t);
      if (drape) center.addScaledVector(across, width * bow * (arch - 0.28));
      // Twist and camber vary by shoot. The central vein stays on the
      // twig while the two halves of the spray turn towards the light.
      const lateral = across
        .clone()
        .applyAxisAngle(direction, (0.7 * twist + 0.41 + curlBias * 4.5) * (t - 0.5));
      for (let col = 0; col < columns; col++) {
        const side = (2 * col) / (columns - 1) - 1;
        const point = center
          .clone()
          .addScaledVector(lateral, side * width * (0.37 + 0.074 * t + 0.116 * bow));
        if (detail && side !== 0) {
          point.addScaledVector(direction, width * side * (arch - 0.6) * 0.36 * (0.65 - t));
          const curl = folded ? (0.07 + arch * 0.24) * (0.74 + 0.55 * bow) : bow * 0.12;
          point.addScaledVector(plane, -width * (curl + curlBias * side * (0.17 + bow)));
          if (leafy) point.y -= width * t * (0.13 + curlBias * side);
        }
        const n = normal
          .clone()
          .addScaledVector(lateral, side * 0.51)
          .addScaledVector(plane, 0.32 * (1.35 - t))
          .addScaledVector(up, (0.56 - t) * 0.53)
          .normalize();
        leaves.positions.push(point.x, point.y, point.z);
        leaves.normals.push(n.x, n.y, n.z);
        leaves.uvs.push(
          ((tile % 4) + 0.5 + 0.496 * side) / 4,
          (2 - Math.floor(tile / 4) + 0.004 + 0.992 * t) / 3,
        );
        const interior = green ? 0.68 + 0.34 * exposed + 0.13 * t : 1;
        const light =
          (0.64 + 0.54 * t) * (0.58 + (0.6 * end.y) / height) * (0.57 + 0.52 * exposed) * interior;
        leaves.colors.push(
          color[0] * light * (0.9 + 0.13 * t),
          color[1] * light,
          color[2] * light * (1.11 - 0.16 * t),
        );
        if (row && col) {
          const a = offset + (row - 1) * columns + col - 1;
          leaves.index.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
        }
      }
    }
    if (detail && buds() < (tile === 3 ? 0.09 : tile === 2 ? 0.31 : 0.26)) {
      // Anchor inside the central stem to keep the stalk connected while bending.
      const anchor = end.clone().lerp(start, 0.17);
      anchor.y += 0.34 * sag;
      sprayTip(anchor, direction, tile === 3 ? [0.75, 1, 0.8] : color);
    }
  }

  const trunk = [new V(0, -0.22, 0)];
  const lean = random() * TURN;
  for (let i = 0; i < 8; i++) {
    const t = [0.015, 0.07, 0.18, 0.29, 0.43, 0.57, 0.74, 0.89][i];
    const point =
      kind === 'palm'
        ? radial(lean + 0.19 * t, height * 0.097 * Math.sin(t * 2.32), t * height)
        : radial(lean + Math.sin(t * 8) * 0.54, t * height * 0.075, t * height);
    trunk.push(point);
  }
  const roots = [1.7, 1.33, 1.01, 0.92, 0.8, 0.65, 0.46, 0.28, 0.05].map((n) => radius * n);
  if (kind === 'palm')
    roots.splice(
      0,
      roots.length,
      ...[1.48, 1.24, 1, 0.91, 0.86, 0.8, 0.78, 0.91, 1.07].map((n) => n * radius),
    );
  if (kind !== 'bamboo') {
    limb(trunk, roots, detail ? 12 : 7);
    if (detail && kind !== 'palm') {
      const rootRandom = generator(570);
      for (let i = 0; i < 7; i++) {
        const angle = i * PHYLLOTAXIS;
        limb(
          [
            trunk[2],
            radial(angle, radius * 1.1, radius * 0.36),
            radial(angle + 0.22, radius * (2.6 + rootRandom()), -0.12),
          ],
          [radius * 0.41, radius * 0.52, 0.013],
          5,
        );
      }
    }
  }

  function broadleaf() {
    const willow = kind === 'willow',
      blossom = kind === 'bloom';
    const limbCount = blossom ? 17 : 16;
    const twigTile = kind === 'maple' ? 7 : willow ? 2 : middle ? 1 : kind === 'oak' ? 0 : 8;
    // The fine, pendant branches of a silver birch and the spreading
    // lateral growth of an oak need different silhouettes at every LOD.
    const hang = birch ? 0.72 : middle ? 0.31 : kind === 'beech' ? 0.23 : kind === 'fruit' ? 0.32 : 0;
    // Advance the same random sequence for both LODs to keep the crown,
    // branch junctions and blossom colours stable as the camera approaches.
    const twigCount = 5;
    for (let i = 0; i < limbCount; i++) {
      const fraction = i / (limbCount - 1);
      const azimuth = PHYLLOTAXIS * i + random() * 0.54;
      const ring = 2 + Math.floor(fraction * 5.65 + 0.3);
      const base = trunk[ring].clone().lerp(trunk[ring + 1], random() * 0.75);
      const spread =
        height * spec.spread * Math.sqrt(1 - 0.93 * fraction * fraction) * (0.68 + random() * 0.4);
      const rise = height * ((willow ? 0.46 : 0.23) + fraction * (willow ? 0.36 : 0.64) + random() * 0.132);
      const knee = base
        .clone()
        .add(
          radial(
            azimuth - 0.09 + 0.42 * Math.sin(i * 4),
            spread * 0.38,
            (rise - base.y) * (0.61 + 0.22 * Math.sin(i * 1.7)),
          ),
        );
      const tip = radial(azimuth, spread, rise - hang * height * 0.046 * (1 - fraction));
      const fork = knee
        .clone()
        .lerp(tip, 0.6)
        .add(radial(azimuth + 1.3, radius * 0.55, 0.1));
      const thickness = radius * (0.394 - 0.27 * fraction) * (birch ? 0.79 : 1);
      // Seat small birds on the exposed portion of the lowest boughs.
      if (detail && i < 5) {
        const perch = knee.clone().lerp(fork, 0.82);
        perch.y += thickness * 0.5;
        forks.push(perch);
      }
      if (detail) {
        // Round the bend before the first twig. Keep the stretch used by
        // perching birds and the junctions of the outer twigs in place.
        const before = knee.clone().lerp(base, 0.32);
        const after = knee.clone().lerp(fork, 0.17);
        const elbow = new T.QuadraticBezierCurve3(before, knee, after);
        limb(
          [base, ...elbow.getPoints(3), fork, tip],
          [
            thickness,
            thickness * 0.85,
            thickness * 0.82,
            thickness * 0.76,
            thickness * 0.71,
            thickness * 0.45,
            0.016,
          ],
          7,
        );
        // Sparse young growth below the main crown. Keep it out of the
        // random sequence used for the matching distant silhouette.
        if (i < 7 && !willow) {
          const angle = azimuth + (i % 2 ? 1.17 : -1.32);
          const root = base.clone().lerp(before, 0.76);
          const node = root.clone().add(radial(angle, height * 0.032, height * 0.029));
          const end = node.clone().add(radial(angle - 0.51, height * 0.04, height * 0.023));
          limb([root, node, end], [thickness * 0.34, thickness * 0.16, 0.005], 4);
          for (let j = 0; j < 5; j++) {
            const stem = node.clone().lerp(end, j / 4);
            const size = height * (0.038 + 0.017 * Math.cos(i * 4 + j));
            const bud = stem
              .clone()
              .add(radial(angle + j * PHYLLOTAXIS, size, size * Math.sin(i + j * 1.37)));
            shoot(
              stem,
              bud,
              size * 0.95,
              blossom && j % 2 ? 3 : twigTile,
              Math.sin(i * 6 + j),
              kind === 'maple' ? [0.87, 0.79, 0.8] : [0.72, 0.88, 0.77],
              0.06,
            );
          }
        }
      } else limb([base, knee, fork, tip], [thickness, thickness * 0.76, thickness * 0.45, 0.016], 4);
      for (let j = 0; j < twigCount; j++) {
        // Carry the last fork to the tip so branches taper into the
        // canopy instead of ending in a bare stub beyond the last leaf.
        const along = j === twigCount - 1 ? 1 : (j + 0.47 + 0.15 * Math.sin(7 * i + j * 3)) / twigCount;
        const start =
          along < 0.5 ? knee.clone().lerp(fork, along * 2) : fork.clone().lerp(tip, (along - 0.5) * 2);
        const a = azimuth + (j % 2 ? -0.99 : 0.88) + random() * 0.75 - 0.34;
        const crown = start
          .clone()
          .add(radial(a, height * (0.045 + 0.092 * random()), height * (0.047 + 0.079 * random())));
        // Lift some of the main forks and leave sky between the lower
        // ones. This uses no extra triangles or per-frame calculations.
        const forkPhase = Math.sin(i * 3.8 + j * 1.62);
        if (leafy) {
          crown.y += height * (0.028 * forkPhase + 0.048 * hang * (1 - fraction));
          crown.add(radial(a, height * (0.018 * forkPhase + 0.022 * hang), 0));
        }
        const elbow = start
          .clone()
          .lerp(crown, 0.45)
          .add(radial(a + 0.8, 0.21, 0.12));
        if (kind === 'fruit' && detail && (i + j) % 2 === 0) fruit.push(elbow);
        if (detail) {
          const bend = start
            .clone()
            .lerp(elbow, 0.5)
            .add(radial(a + 1.5, 0.047 * Math.cos(5 * i + j), 0.047));
          limb([start, bend, elbow, crown], [thickness * 0.4, thickness * 0.29, thickness * 0.207, 0.006], 4);
        } else limb([start, crown], [thickness * 0.38, 0.008], 3);
        const shoots = 7;
        for (let k = 0; k < shoots; k++) {
          const az = k * PHYLLOTAXIS + a + (leafy ? 0.43 * forkPhase : 0);
          const attachment = elbow.clone().lerp(crown, k / (shoots - 1));
          const vigour = leafy ? 0.92 + 0.109 * Math.sin(3.3 * i + 2 * j + k) : 1;
          const scale = height * (detail ? 0.113 : 0.135) * (0.71 + 0.63 * random()) * vigour;
          const pitch = willow
            ? -0.78 + 0.94 * random() + fraction * 0.24
            : -0.69 + random() * 1.56 + fraction * 0.22 + 0.14 * Math.cos(i * 4 + j);
          const outer = (k + 0.5) / shoots;
          const droop = hang * (0.14 + 0.86 * outer) * (0.99 - 0.42 * fraction);
          const endpoint = attachment
            .clone()
            .add(radial(az, scale * Math.cos(pitch), scale * (Math.sin(pitch) - droop)));
          if (leafy) endpoint.y = Math.max(Math.min(1.68, attachment.y - 0.25), endpoint.y);
          if (detail)
            winter?.shoot(
              start.clone().lerp(crown, 0.45 + (0.55 * k) / (shoots - 1)),
              attachment,
              endpoint,
              k,
            );
          const second = !middle && random() < 0.44;
          let tile = kind === 'maple' && second ? 9 : twigTile;
          if (blossom && random() < 0.78) tile = 3;
          const autumn = kind === 'maple' ? random() : 0;
          const shade = 0.68 + 0.55 * random();
          const tint =
            tile === 3
              ? [1.21 * shade, 0.89 * shade, 1.1 * shade]
              : kind === 'maple'
                ? [0.87 * shade, (0.67 + 0.73 * autumn) * shade, 0.91 * shade]
                : leafy
                  ? [0.87 * shade, (0.94 + 0.07 * forkPhase) * shade, (1.12 - 0.15 * forkPhase) * shade]
                  : [0.84 * shade, 0.92 * shade, 1.08 * shade];
          const twist = (random() - 0.5) * 2.8;
          if (!detail && k % 2) continue;
          shoot(
            attachment,
            endpoint,
            scale * (willow ? 0.71 : birch ? 0.76 : middle ? 0.89 : leafy ? 0.96 : 1.03),
            tile,
            twist,
            tint,
            scale * (0.085 + 0.057 * Math.sin(3 * i + k) + droop * 0.34),
          );
          if (willow && k % 2 === 0) {
            // Long flexible stems turn down under their own weight. Let
            // the lower ones finish just above the water or the lawn.
            const tail = endpoint
              .clone()
              .add(radial(az, 0.09 + 0.35 * random(), -height * (0.23 + 0.27 * random())));
            tail.y = Math.max(0.53 + 0.28 * Math.cos(2 * i + j), tail.y);
            const width = height * (0.058 + 0.039 * random());
            if (endpoint.y > tail.y + 0.28)
              shoot(endpoint, tail, width, 2, Math.sin(az) * 0.79, [0.83, 1.05, 0.65], 0.056);
          }
        }
      }
    }
  }

  function evergreen() {
    const needle = kind === 'pine',
      tierCount = needle ? 8 : 12;
    for (let i = 0; i < tierCount; i++) {
      const t = i / tierCount;
      const y = (needle ? 0.28 + 0.61 * t : 0.075 + 0.81 * t) * height;
      const ring = trunk.findIndex((point) => point.y >= y);
      const base = trunk[ring - 1]
        .clone()
        .lerp(trunk[ring], (y - trunk[ring - 1].y) / (trunk[ring].y - trunk[ring - 1].y));
      const count = 7;
      for (let j = 0; j < count; j++) {
        const a = i * PHYLLOTAXIS + (j * TURN) / count;
        const length = height * spec.spread * (1.16 - t * 0.91) * (0.73 + random() * 0.32);
        const elbow = base.clone().add(radial(a, length * 0.48, needle ? length * 0.25 : -0.11));
        const tip = base.clone().add(radial(a + 0.04, length, length * (needle ? 0.46 : 0.14)));
        if (detail) limb([base, elbow, tip], [0.057, 0.038, 0.01], 4);
        else limb([base, tip], [0.052, 0.01], 3);
        for (let k = 0; k < 8; k++) {
          const reach = 0.07 + 0.82 * random();
          const point =
            reach < 0.5 ? base.clone().lerp(elbow, reach * 2) : elbow.clone().lerp(tip, 2 * reach - 1);
          const extent = (0.52 + random() * 0.51) * (detail ? 1.3 : 1.56);
          const end = point.clone().add(radial(a + (k % 2 ? -1 : 1) * 0.8, extent, -0.27 + random() * 0.75));
          const twist = random() * 2.4 - 1.2;
          if (detail || k < 4) shoot(point, end, extent * 1.57, 4, twist, [0.6, 0.79, 0.68]);
        }
      }
    }
  }

  function bamboo() {
    for (let i = 0; i < 8; i++) {
      const a = PHYLLOTAXIS * i;
      const stalk = radial(a, 0.2 + random() * 0.53, -0.28);
      const top = radial(a, 0.72 + random() * 1.1, height * (0.53 + random() * 0.56));
      const nodes = Array.from({ length: 15 }, (_, n) => stalk.clone().lerp(top, n / 14));
      limb(
        nodes,
        nodes.map((_, n) => 0.067 - 0.0038 * n),
        5,
      );
      for (let n = 3; n < 15; n++) {
        const p = nodes[n];
        if (detail)
          limb([p, p.clone().addScaledVector(up, 0.054)], [0.081 - 0.004 * n, 0.073 - 0.004 * n], 6);
        for (let j = 0; j < 3; j++) {
          const tip = p
            .clone()
            .add(radial(a + n * PHYLLOTAXIS + j, 0.48 + random() * 1.3, -0.21 + random() * 0.88));
          const twist = random() * 3;
          if (detail || j < 2) shoot(p, tip, 1.16, 5, twist, [0.88, 1.12, 0.77], 0.23);
        }
      }
    }
  }

  function palm() {
    // A young spear points upright. Older fronds lower and curl under
    // their own weight. Fold the two banks of leaflets around the rib.
    const crown = trunk[8],
      steps = detail ? 10 : 5;
    for (let i = 0; i < 33; i++) {
      const age = (i + 0.4) / 33,
        a = i * PHYLLOTAXIS + 0.32 * random();
      const spread = height * (0.1 + 0.283 * Math.sin(age * Math.PI * 0.94)) * (0.85 + 0.21 * random());
      const rise = height * (0.358 - 0.65 * age + 0.056 * (random() - 0.5));
      const arc = height * (0.039 + 0.089 * Math.sin(age * Math.PI) + 0.031 * random());
      const twist = (random() - 0.5) * 0.88,
        width = 0.59 + 0.21 * random();
      const base = crown.clone().add(radial(a, 0.08, -0.29 * age));
      const start = leaves.positions.length / 3;
      const rib = [],
        radii = [];
      const dry = age > 0.84 ? 0.55 : 0;
      for (let row = 0; row <= steps; row++) {
        const t = row / steps;
        const angle = a + twist * 0.38 * t * t;
        const center = base
          .clone()
          .add(radial(angle, spread * t * (1.36 - 0.36 * t), rise * t + arc * 4 * t * (1 - t)));
        rib.push(center);
        radii.push(0.062 * (1 - t) ** 1.6 + 0.005);
        const along = radial(angle, spread * (1.36 - 0.72 * t), rise + arc * 4 * (1 - 2 * t)).normalize();
        const across = radial(angle + Math.PI / 2, 1, 0).applyAxisAngle(along, twist * t);
        const n = across.clone().cross(along).normalize();
        if (detail && row > 1 && row < steps) {
          // Separate pinnae reach out past the rib on both sides.
          for (const side of [-1, 1]) {
            const stem = center.clone().lerp(rib[row - 1], buds() * 0.65);
            const pinna = along
              .clone()
              .multiplyScalar(0.35 + 0.55 * t)
              .addScaledVector(across, side)
              .normalize();
            const length = width * (0.79 + 0.29 * buds()) * (1.12 - 0.38 * t);
            blade(stem, stem, pinna, length, 0.024, (buds() - 0.5) * 1.8, 0.73 + 0.23 * buds(), [
              0.63 + dry,
              0.9,
              0.74,
            ]);
          }
        }
        for (let j = -1; j <= 1; j++) {
          const p = center.clone().addScaledVector(across, width * j * (0.72 + 0.32 * t));
          p.y -= Math.abs(j) * width * (0.34 + 0.16 * Math.sin(i + t * 4));
          const normal = n
            .clone()
            .addScaledVector(across, j * 0.47)
            .normalize();
          leaves.positions.push(p.x, p.y, p.z);
          leaves.normals.push(normal.x, normal.y, normal.z);
          leaves.uvs.push((2.5 + j * 0.497) / 4, (1.004 + 0.992 * t) / 3);
          const shade = (0.41 + 0.76 * t) * (0.84 + 0.13 * Math.sin(i * 4.9)) * (j ? 1.12 : 0.85);
          leaves.colors.push(shade * (0.59 + dry), shade * (0.87 - dry * 0.38), shade * 0.68);
          if (row && j < 1) {
            const b = start + row * 3 + j + 1;
            leaves.index.push(b - 3, b - 2, b, b, b - 2, b + 1);
          }
        }
      }
      if (detail) limb(rib, radii, 4);
      else limb([rib[0], rib[1], rib[2]], [0.063, 0.048, 0.032], 3);
    }
    if (detail) {
      for (let i = 0; i < 24; i++) {
        const a = i * PHYLLOTAXIS;
        const node = crown.clone().addScaledVector(up, -0.7 + i * 0.028);
        limb([node, node.clone().add(radial(a, 0.32, 0.19))], [0.123, 0.039], 5);
      }
    }
  }

  if (kind === 'bamboo') bamboo();
  else if (kind === 'palm') palm();
  else if (kind === 'pine' || kind === 'fir') evergreen();
  else broadleaf();
  const foliage = mesh(leaves);
  // Shade overlapping sprays once per species, before instancing.
  shadeFolds(foliage);
  return { wood: mesh(bark), foliage, tips: detail ? mesh(fine) : null, fruit, forks, trunk, roots };
}

function treeMaterials(T, clock, loader = new T.TextureLoader()) {
  function texture(name, color = true) {
    const map = loader.load(ASSETS + name);
    if (color) map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = name === textures.branches ? 1 : 2;
    return map;
  }
  const surface = (name) =>
    new T.MeshStandardMaterial({
      map: texture(name + '.webp'),
      normalMap: texture(name + '-normal.webp', false),
      normalScale: new T.Vector2(0.74, 0.74),
      roughness: 0.93,
      vertexColors: true,
    });
  const bark = surface('bark'),
    palm = surface('palm'),
    pine = surface('pine');
  const smooth = surface('smooth'),
    cherry = surface('cherry');
  const wood = {
    oak: bark,
    beech: smooth,
    birch: smooth,
    alder: smooth,
    maple: smooth,
    pine,
    fir: pine,
    bamboo: cherry,
    palm,
    willow: bark,
    bloom: cherry,
    fruit: cherry,
  };
  const foliage = new T.MeshBasicMaterial({
    map: texture(textures.branches),
    alphaTest: 0.36,
    side: T.DoubleSide,
    vertexColors: true,
  });
  // Only nearby trees draw their individual leaves. Both materials share
  // the same texture, exposure, clock and anchored motion.
  const tips = foliage.clone();
  tips.defines = { ...foliage.defines, TWIG_DETAIL: 1 };
  foliage.onBeforeCompile = tips.onBeforeCompile = (shader) => {
    shader.uniforms.treeClock = clock;
    shader.vertexShader =
      'uniform float treeClock;\n#ifdef TWIG_DETAIL\nattribute vec3 twigOrigin;\n#else\nvarying float leafBias;\n#endif\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          #ifdef TWIG_DETAIL
            float eyeDistance=distance(cameraPosition.xz,instanceMatrix[3].xz);
            float growth=1.-smoothstep(5.,10.,eyeDistance);
            transformed=mix(twigOrigin,position,growth);
          #endif
          vec3 worldLeaf = (instanceMatrix * vec4(transformed,1.)).xyz;
          float phase=dot(worldLeaf.xz,vec2(.48,.27))-treeClock*1.28;
          #ifdef TWIG_DETAIL
            float tips=1.;
          #else
            float tips=fract(uv.y*3.);
            // Each spray lies entirely inside one atlas cell. Pick its
            // detail bias once per vertex, even for a screen-filling limb.
            bool fineShoot=(uv.x<.5 && uv.y>2./3.) || (uv.x<.25 && uv.y<1./3.);
            leafBias=fineShoot ? -.55 : 0.;
          #endif
          float gust=.69+.31*sin(phase*.45+worldLeaf.y*.63);
          float sweep=sin(phase)*.079*gust;
          float flutter=sin(phase*1.84+worldLeaf.y*2.12)*.026;
          float bend=min(1.,transformed.y*.23);
          transformed.xz+=vec2(.98,.52)*bend*(sweep*(.39+.61*tips)+flutter*tips);
          transformed.y+=bend*tips*flutter*.65;
          // Wrap soft skylight around the underside. A low sun shines
          // through the thinner tips, especially when looking up through
          // the tree. Its direction matches the shadow bake on the path.
          vec3 n=normalize(mat3(instanceMatrix)*normal);
          vec3 light=gardenSun;
          float incidence=dot(n,light);
          vec2 beam=worldLeaf.xz-worldLeaf.y*light.xz/light.y;
          float mottling=sin(beam.x*2.41+sin(beam.y*2.8))*cos(beam.y*2.02-beam.x*.51);
          float sky=.83+.17*n.y;
          float sunPatch=(.85+.23*sin(beam.x*.74-beam.y*.41))*(.93+.47*mottling);
          float forward=max(0.,dot(normalize(worldLeaf-cameraPosition),light));
          forward*=forward;
          float transmission=(.25+.85*tips)*(.36+.72*abs(incidence));
          vec3 direct=vec3(1.79,1.39,.94)*max(0.,incidence);
          vec3 through=vec3(1.18,.91,.41)*transmission*(.4+1.14*forward*forward);
          vColor.rgb*=sky*(vec3(.37,.49,.58)+.31*skyState.z)+(direct+through)*sunPatch*(1.-.82*skyState.z);
        #endif`,
      );
    // The WebP is cut out on black. Compensate for the unlit edge
    // texels averaged into each mip but keep the remaining leaf opaque.
    shader.fragmentShader =
      '#ifndef TWIG_DETAIL\nvarying float leafBias;\n#endif\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      #ifndef TWIG_DETAIL
        // The small broadleaf shoots in atlas cells 0, 1 and 8 lose
        // their individual leaves when sampled one mip too coarsely.
        vec4 blade=texture2D(map,vMapUv,leafBias);
        // At grazing angles a long strip can sample the whole atlas.
        // Reduce coverage where the projected twig is almost edge-on.
        vec2 u=dFdx(vMapUv)*vec2(4.,3.), v=dFdy(vMapUv)*vec2(4.,3.);
        float area=abs(u.x*v.y-u.y*v.x);
        float span=dot(u,u)+dot(v,v);
        float coverage=.18+.82*smoothstep(.047*span,.223*span+1.e-10,area);
      #else
        vec4 blade=texture2D(map,vMapUv);
        float coverage=1.;
      #endif
      diffuseColor.a*=blade.a*coverage;
    `,
        )
        .replace(
          '#include <alphatest_fragment>',
          `
      #include <alphatest_fragment>
      diffuseColor.rgb*=blade.rgb/(.27+.73*blade.a);
    `,
        );
  };
  Object.values(wood).forEach((material) => {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying float barkHeight, barkSlope;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float root=1.-smoothstep(.1,1.75,position.y);
        barkHeight=position.y;barkSlope=normal.y;
        vColor.rgb*=mix(vec3(1.),vec3(.76,.91,.61),root);
        `,
        );
      // Reuse the bark scan for close fissures. The cross-grain sample
      // breaks up repeated bands and lets moss follow the grain at the foot.
      shader.fragmentShader =
        'varying float barkHeight, barkSlope;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
        #include <map_fragment>
        vec3 grain=texture2D(map,vMapUv*vec2(3.7,2.8)+vec2(.31,.45)).rgb;
        float pore=dot(grain,vec3(.3,.55,.15));
        diffuseColor.rgb*=.79+min(.6,pore*2.);
        float damp=1.-smoothstep(.06,1.21,barkHeight+1.22*pore);
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.65,1.26,.61),damp);
        float ice=seasons.w*smoothstep(.42,.87,barkSlope+.42*pore+.12*skyState.y-.3*weather.z);
        diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.29*weather.z),vec3(.59,.68,.77)*(.82+.46*pore),ice);
      `,
        );
    };
  });
  return { wood, foliage, tips };
}

// All distant species share a pair of intersecting planes. The frame on
// each instance gives its atlas pair, height and padded silhouette bounds.
function skyline(T, count) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0, 0, 0, 1, 0, 0, -1, 0, 1, 1, 0, 1, -1],
      3,
    ),
  );
  geometry.setIndex([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const attributes = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  geometry.setAttribute('treeFrame', attributes.setUsage(T.DynamicDrawUsage));
  return geometry;
}

function plantGarden(T, layout) {
  const random = generator(19553018);
  const placements = [],
    labels = [],
    colliders = [];
  const occupied = new Map();
  const pose = new T.Object3D();
  const pick = (items) => items[Math.floor(random() * items.length)];
  const grid = (u, v) => u * 1000 + v;

  function plant(x, z, kind, age, background = false) {
    const spec = SPECIES[kind],
      h = spec.height * age;
    const halfWidth = Math.max(1.2, h * spec.spread * 0.54);
    const ix = Math.floor(x / 10),
      iz = Math.floor(z / 10);
    if (!background) {
      if (!layout.isClear(x, z, Math.max(1.12, h * 0.11))) return;
      for (let u = ix - 1; u <= ix + 1; u++)
        for (let v = iz - 1; v <= iz + 1; v++) {
          const neighbors = occupied.get(grid(u, v)) || [];
          if (neighbors.some((p) => (x - p.x) ** 2 + (z - p.z) ** 2 < (halfWidth + p.halfWidth) ** 2)) return;
        }
      const key = grid(ix, iz);
      if (!occupied.has(key)) occupied.set(key, []);
      occupied.get(key).push({ x, z, halfWidth });
    }
    const y = layout.height(x, z);
    pose.position.set(x, y - 0.04, z);
    const volume = age * (0.87 + random() * 0.29);
    pose.scale.set(volume, age, volume * (0.84 + random() * 0.34));
    pose.rotation.set((random() - 0.5) * 0.085, random() * TURN, (random() - 0.5) * 0.071);
    pose.updateMatrix();
    const brightness = 0.83 + random() * 0.33;
    const color = new T.Color(
      brightness * (0.76 + random() * 0.34),
      brightness * 0.94,
      brightness * (0.96 + random() * 0.28),
    );
    // Keep the pigment shift identical on live leaves and the distant
    // canopy. Preserve blossom colours, bark, and the red maple accents.
    const leafColor = color.clone();
    if (kind !== 'bloom') {
      if (kind === 'maple') {
        leafColor.r *= 0.91;
        leafColor.g *= 1.12;
        leafColor.b *= 0.94;
      } else {
        // Match each tree's living crown to the silhouette across the
        // pond. A stable slight colour shift breaks up uniform groves.
        const warmth = Math.sin(x * 0.497 + z * 1.372);
        const silver = kind === 'birch' || kind === 'alder';
        leafColor.r *= (silver ? 0.68 : 0.78) + 0.066 * warmth;
        leafColor.g *= silver ? 1.09 : 1.12;
        leafColor.b *= (silver ? 1.12 : 1.09) - 0.14 * warmth;
      }
    }
    const shift = Math.sin(x * 1.27 + z * 0.51);
    // A signed seed distinguishes evergreens and spring-flowering crowns.
    // Carry it with each instance so the skyline uses the same palette.
    const seed = 0.5 + 0.49 * shift;
    const cultivar = ['pine', 'fir', 'bamboo', 'palm'].includes(kind)
      ? -seed
      : kind === 'bloom' || kind === 'fruit'
        ? 1 + seed
        : seed;
    const placement = {
      x,
      z,
      kind,
      transform: pose.matrix.clone(),
      color,
      leafColor,
      cultivar,
      shift,
      radius: spec.spread * h,
    };
    placements.push(placement);
    if (!background) {
      const name = pick(spec.names);
      if (kind === 'fruit') placement.fruit = FRUIT[name];
      if (Math.hypot(x / 360, z / 265) < 1.01) {
        labels.push({ x, y: y + 1.63, z, name });
        colliders.push({
          x,
          z,
          r: kind === 'bamboo' ? 0.8 : Math.max(0.2, h * spec.trunk * 1.11),
          material: 'wood',
        });
      }
    }
  }
  for (const side of [-1, 1]) {
    plant(side * 7.3, 113.6 - side * 0.4, 'oak', 1.19);
    plant(side * 5.94, 104 + side * 1.65, 'bloom', 1.12);
    plant(side * 10.6, 99 + side, 'bloom', 0.83);
    plant(side * 15.7, 106 + 2 * side, 'beech', 0.91);
    plant(side * 6.9, 126 - side, 'maple', 1);
    plant(side * 12.7, 78, 'willow', 0.9);
  }
  for (const grove of layout.groves) {
    const group = GROVES[grove.kind] || GROVES.wood;
    const count = Math.ceil(grove.r * grove.r * (grove.kind === 'bamboo' ? 0.114 : 0.043));
    for (let i = 0; i < count; i++) {
      const angle = random() * TURN,
        distance = Math.sqrt(random()) * grove.r;
      plant(
        grove.x + Math.cos(angle) * distance,
        grove.z + Math.sin(angle) * distance,
        pick(group),
        0.6 + random() * 0.65,
      );
    }
  }
  for (const path of layout.paths) {
    const stride = path.line.length > 200 ? 4 : 6;
    for (let i = 1; i < path.line.length; i += stride) {
      const a = path.line[i - 1],
        b = path.line[i];
      const heading = Math.atan2(b.z - a.z, b.x - a.x);
      const angle = heading + Math.PI * (random() < 0.54 ? 0.5 : -0.5);
      const distance = 5.3 + random() * 6;
      const x = a.x + Math.cos(angle) * distance,
        z = a.z + Math.sin(angle) * distance;
      if (Math.abs(x) < 9 && z > 88 && z < 130) continue;
      const kind =
        layout.shoreDistance(x, z) < 5 ? 'willow' : pick(['oak', 'birch', 'beech', 'maple', 'bloom']);
      plant(x, z, kind, 0.68 + random() * 0.49);
    }
  }
  for (let i = 0; i < 1610; i++) {
    const x = random() * 720 - 360,
      z = random() * 530 - 265;
    const distance = Math.hypot(x / 360, z / 265);
    if (distance < 0.69 && random() > 0.47) continue;
    if (Math.abs(x) < 14 && z > 88 && z < 130) continue;
    const group = Math.sin(x * 0.048 + z * 0.013) > 0.63 ? GROVES.pine : GROVES.wood;
    plant(x, z, pick(group), 0.63 + random() * 0.8);
  }
  // A canopy over the outer slopes conceals the extent of the estate.
  for (let i = 0; i < 1340; i++) {
    const a = i * PHYLLOTAXIS,
      distance = 1.05 + random() * 0.16;
    const x = Math.cos(a) * 360 * distance,
      z = Math.sin(a) * 265 * distance;
    plant(x, z, pick(GROVES.wood), 0.82 + random() * 0.73, Math.abs(x) > 365 || Math.abs(z) > 270);
  }
  const outside = (p) => !layout.reserved(p.x, p.z, 1.2);
  return {
    placements: placements.filter(outside),
    colliders: colliders.filter(outside),
    labels: labels.filter(outside),
  };
}

// Bake diffuse occlusion directly into the terrain once, including trees
// beyond the moving sunlight shadow map. No extra render pass or decals.
function shadeGround(field, trees) {
  const attrs = field.geometry.attributes;
  const position = attrs.position,
    color = attrs.color;
  const cells = new Map();
  const key = (x, z) => x * 1000 + z;
  const cell = (n) => Math.floor(n / 16);
  for (const tree of trees) {
    const { x, z, radius } = tree;
    for (let i = cell(x - radius); i <= cell(x + radius); i++) {
      for (let j = cell(z - radius); j <= cell(z + radius); j++) {
        const id = key(i, j);
        if (!cells.has(id)) cells.set(id, []);
        cells.get(id).push(tree);
      }
    }
  }
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      z = position.getZ(i);
    const treesHere = cells.get(key(cell(x), cell(z)));
    if (!treesHere) continue;
    let darkness = 0;
    for (const tree of treesHere) {
      const d2 = (x - tree.x) ** 2 + (z - tree.z) ** 2;
      const falloff = 1 - d2 / (tree.radius * tree.radius);
      if (falloff > 0) darkness += 0.39 * falloff ** 2 + 0.44 / (1 + d2 * 2);
    }
    const shade = 1 - Math.min(0.8, darkness);
    color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
  }
  color.needsUpdate = true;
}

function distanceCanopy(T, loader) {
  const texture = loader.load(ASSETS + textures.grove);
  texture.colorSpace = T.SRGBColorSpace;
  const backdrop = new T.MeshBasicMaterial({ map: texture, alphaTest: 0.32, side: T.DoubleSide });
  backdrop.onBeforeCompile = (shader) => {
    samplePigmentAtlas(shader);
    shader.vertexShader =
      'attribute vec4 treeFrame;\n' +
      shader.vertexShader
        .replace(
          '#include <uv_vertex>',
          `
      float tile=treeFrame.x+abs(position.z);
      float x=.5+(position.x-position.z)*treeFrame.z;
      float y=mix(.01,treeFrame.w,position.y);
      vMapUv=(vec2(mod(tile,6.),3.-floor(tile/6.))+.003+.994*vec2(x,y))/vec2(6.,4.);
    `,
        )
        .replace(
          '#include <begin_vertex>',
          `
      vec3 transformed=vec3(position.x*treeFrame.z*1.45,1.45*y-.1,position.z*treeFrame.z*1.45)*treeFrame.y;
    `,
        )
        .replace(
          '#include <color_vertex>',
          `
      #include <color_vertex>
      vec2 branch=(mat3(instanceMatrix)*position).xz;
      float side=dot(normalize(branch+vec2(.001)),normalize(gardenSun.xz));
      float heightInTile=fract(vMapUv.y*4.);
      vColor.rgb*=vec3(.69,.72,.63)*(.77+.42*side+.39*heightInTile);
    `,
        );
  };
  return backdrop;
}

export function createTrees(T, scene, layout, compact, loader) {
  const root = new T.Group();
  root.name = 'Garden canopy';
  scene.add(root);
  const clock = { value: 0 };
  const materials = treeMaterials(T, clock, loader);
  const backdrop = distanceCanopy(T, loader);
  for (const material of [materials.foliage, materials.tips, backdrop]) material.userData.canopy = true;
  const { placements, colliders, labels } = plantGarden(T, layout);
  const layers = new Map();
  const branches = new Map();
  const climbs = [];
  const outerLeaves = new Map();
  const fruitSurface = new T.MeshStandardMaterial({ roughness: 0.58 });
  const fruitPose = new T.Object3D(),
    fruitColor = new T.Color();
  let harvest, fruitPoints;

  const winterModels = new Map();
  const bareWood = new T.MeshLambertMaterial({ vertexColors: true });
  let canopy;
  function batch(geometry, material, count, detail) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.count = 0;
    // Keep the shader variant the same before and after the first visible instance.
    mesh.setColorAt(0, fruitColor);
    if (material.userData.canopy) {
      geometry.setAttribute(
        'seasonSeed',
        new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage),
      );
    }
    // Reflections keep the full canopy. A single leaf is subpixel in
    // the mirror, so don't submit that extra mesh a second time.
    if (material !== materials.tips) mesh.layers.enable(1);
    mesh.receiveShadow = detail && material !== materials.foliage && material !== materials.tips;
    if (material === materials.foliage || material === materials.tips) mesh.renderOrder = detail ? 2 : 3;
    if (material === backdrop) mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  }
  const distant = batch(skyline(T, placements.length), backdrop, placements.length, false);
  const frame = distant.geometry.attributes.treeFrame;
  // Submit the closest crowns first so the depth buffer can reject
  // hidden layers of woodland. Reuse buckets across camera movements.
  const bands = Array.from({ length: 46 }, () => []);
  const bounds = [0.4, 0.36, 0.32, 0.32, 0.43, 0.42, 0.45, 0.3, 0.23, 0.23, 0.26, 0.4];
  for (const [id, kind] of Object.keys(SPECIES).entries()) {
    const group = placements.filter((p) => p.kind === kind);
    const count = group.length;
    const top = kind === 'pine' || kind === 'fir' ? 0.71 : 0.95;
    const atlas = [id * 2, SPECIES[kind].height, bounds[id], top];
    for (const tree of group) tree.atlas = atlas;
    if (!count) continue;
    const winter = group[0].cultivar > 0 ? winterBranches(T, kind) : null;
    if (winter) {
      const distantWood = new T.MeshBasicMaterial({
        side: T.DoubleSide,
        alphaTest: 0.19,
        map: new T.Texture(),
      });
      const meshes = [bareWood, bareWood, distantWood].map((mat) =>
        batch(new T.BufferGeometry(), mat, count, false),
      );
      winterModels.set(kind, {
        meshes,
        build: winter.build,
        prepare() {
          const map = winter.skyline(meshes[2].geometry, SPECIES[kind].height);
          if (map) distantWood.map = map;
        },
      });
    }
    const variants = [true, false].map((detail) => {
      const { wood, foliage, tips, fruit, forks, trunk, roots } = buildTree(T, kind, detail, winter);
      // Use actual branch junctions and taper for a climbing animal, including
      // the tree instance's tilt and unequal horizontal scale.
      if (detail && ['oak', 'maple', 'beech', 'alder', 'willow', 'pine'].includes(kind)) {
        for (let i = 0; i < group.length; i += 6) {
          const tree = group[i];
          if (Math.hypot(tree.x / 360, tree.z / 265) > 1) continue;
          const scale = new T.Vector3().setFromMatrixScale(tree.transform);
          const spine = trunk.slice(0, 6).map((q, j) => ({
            center: q.clone().applyMatrix4(tree.transform),
            width: roots[j] * (scale.x + scale.z) * 0.5,
          }));
          climbs.push({ x: tree.x, z: tree.z, spine });
        }
      }
      if (tips) outerLeaves.set(kind, batch(tips, materials.tips, count, true));
      if (forks.length) branches.set(kind, forks);
      if (fruit.length) {
        fruitPoints = fruit;
        harvest = batch(new T.SphereGeometry(1, 7, 5), fruitSurface, count * fruit.length, false);
      }
      return [
        batch(wood, materials.wood[kind], count, detail),
        batch(foliage, materials.foliage, count, detail),
      ];
    });
    layers.set(kind, variants);
  }

  let lastX = Infinity,
    lastZ = Infinity,
    lastHeading = Infinity,
    lastHeight = Infinity,
    lastSlope = 0;
  let previousWinter = 0;
  const pending = Array.from(winterModels.values());
  let priorBudget = 0;
  function update(time, player, camera, winter = 0, pressure = 0) {
    const budget = Math.round(pressure * 4);
    const stage = Math.round(winter * 24);
    if (winter > 0 && pending.length) pending.pop().prepare();
    if (previousWinter !== stage) {
      lastX = Infinity;
      previousWinter = stage;
    }
    canopy?.update();
    clock.value = time;
    const heading = camera ? -camera.rotation.y : player.yaw || 0;
    const x = camera?.position.x ?? player.x,
      z = camera?.position.z ?? player.z;
    const slope = viewSlope(camera),
      altitude = Math.max(0, (camera?.position.y || 0) - 14);
    if (
      budget === priorBudget &&
      (x - lastX) ** 2 + (z - lastZ) ** 2 < 1 &&
      Math.abs(heading - lastHeading) < 0.12 &&
      Math.abs(lastHeight - altitude) < 2 &&
      Math.abs(lastSlope - slope) < 0.06
    )
      return;
    priorBudget = budget;
    lastX = x;
    lastZ = z;
    lastHeading = heading;
    lastHeight = altitude;
    lastSlope = slope;
    const vx = Math.sin(heading),
      vz = -Math.cos(heading);
    for (const mesh of root.children) mesh.count = 0;
    for (const band of bands) band.length = 0;
    for (const tree of placements) {
      const dx = tree.x - x,
        dz = tree.z - z;
      const d2 = dx * dx + dz * dz + altitude * altitude;
      const shift = tree.shift;
      if (d2 > (346 + 16 * shift) ** 2) continue;
      const dist = Math.sqrt(d2),
        along = vx * dx + vz * dz;
      if (along < dist * slope - tree.radius * 1.45 - 2.1) continue;
      // Select the trunk and crown together, including in pond reflections.
      const near = (compact ? 15 : 18) + shift * 2 - budget * 0.72;
      const far = (compact ? 45 : 53) + shift * 6 - budget * 1.75;
      tree.level = detailLevel(tree.level, dist, near, far, 1.6);
      tree.distance = dist;
      bands[Math.floor(dist / 8)].push(tree);
    }
    for (const band of bands)
      for (const tree of band) {
        const dist = tree.distance;
        // Shed the crown in the same order in both directions. Wood,
        // fruit, outer leaves and the skyline all switch on the same frame.
        const shed = tree.cultivar > 0 && stage >= 10 + Math.round(10 * (tree.cultivar % 1));
        if (shed) {
          const skeleton = winterModels.get(tree.kind);
          const mesh = skeleton.meshes[tree.level];
          if (tree.level === 2) skeleton.prepare();
          else skeleton.build(mesh.geometry, tree.level);
          mesh.setMatrixAt(mesh.count, tree.transform);
          mesh.setColorAt(mesh.count++, tree.color);
          if (tree.level === 2) continue;
        }
        if (tree.level === 2) {
          const i = distant.count++;
          distant.setMatrixAt(i, tree.transform);
          distant.setColorAt(i, tree.leafColor);
          distant.geometry.attributes.seasonSeed.setX(i, tree.cultivar);
          frame.array.set(tree.atlas, 4 * i);
          continue;
        }
        for (const mesh of layers.get(tree.kind)[tree.level]) {
          if (shed && mesh.material === materials.foliage) continue;
          const i = mesh.count++;
          mesh.setMatrixAt(i, tree.transform);
          mesh.setColorAt(i, mesh.material === materials.foliage ? tree.leafColor : tree.color);
          if (mesh.material === materials.foliage) mesh.geometry.attributes.seasonSeed.setX(i, tree.cultivar);
        }
        // Keep a metre of margin beyond the shader's ten-metre falloff
        // so the culling update cannot expose a full-size leaf cluster.
        if (shed) continue;
        if (dist < 11.25) {
          const tips = outerLeaves.get(tree.kind);
          tips.setMatrixAt(tips.count, tree.transform);
          tips.geometry.attributes.seasonSeed.setX(tips.count, tree.cultivar);
          tips.setColorAt(tips.count++, tree.leafColor);
        }
        if (tree.fruit && dist < 17) {
          const { width, height, color } = tree.fruit;
          fruitPose.scale.set(width, height, width).multiplyScalar(Math.min(1, (17 - dist) * 0.22));
          fruitColor.setHex(color);
          for (const point of fruitPoints) {
            fruitPose.position.copy(point).applyMatrix4(tree.transform);
            fruitPose.position.y -= height;
            fruitPose.updateMatrix();
            harvest.setMatrixAt(harvest.count, fruitPose.matrix);
            harvest.setColorAt(harvest.count++, fruitColor);
          }
        }
      }
    if (distant.count) upload(frame, distant.count);
    for (const mesh of root.children) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      upload(mesh.instanceMatrix, mesh.count);
      upload(mesh.instanceColor, mesh.count);
      if (mesh.geometry.attributes.seasonSeed) upload(mesh.geometry.attributes.seasonSeed, mesh.count);
    }
  }
  function dispose() {
    canopy?.dispose();
    scene.remove(root);
    for (const mesh of root.children) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const material of new Set([...Object.values(materials.wood), materials.foliage, backdrop])) {
      material.map.dispose();
      material.normalMap?.dispose();
      material.dispose();
    }
    for (const { meshes } of winterModels.values()) {
      meshes[2].material.map.dispose();
      meshes[2].material.dispose();
    }
    bareWood.dispose();
    materials.tips.dispose();
    fruitSurface.dispose();
    root.clear();
  }
  update(0, { x: 0, z: 125 });
  return {
    update,
    labels,
    climbs,
    grove: backdrop.map,
    perches() {
      const perches = [];
      for (const p of placements) {
        const forks = branches.get(p.kind);
        if (!forks || Math.hypot(p.x / 360, p.z / 265) > 1.01) continue;
        // Use the same scale, lean and azimuth as the tree instance.
        const best = forks[Math.abs(Math.floor(p.x * 73 + p.z * 11)) % forks.length];
        const seats = [best];
        if (layout.pathDistance(p.x, p.z, true) < 14 || layout.shoreDistance(p.x, p.z) < 20) {
          for (const fork of forks.slice(0, 3)) if (fork !== best) seats.push(fork);
        }
        for (const fork of seats) {
          const seat = fork.clone().applyMatrix4(p.transform);
          if (seat.y - layout.height(seat.x, seat.z) > 1.4) perches.push(seat);
        }
      }
      return perches;
    },
    colliders,
    dispose,
    bakeShade(gl, climate) {
      canopy = bakeCanopy(gl, scene, layers, placements, materials.foliage.map, compact, climate);
    },
    shadeGround: (field) => shadeGround(field, placements),
  };
}
