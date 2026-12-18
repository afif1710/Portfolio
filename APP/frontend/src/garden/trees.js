import { bakeCanopy } from './sunlight';
import { detailLevel, upload, samplePigmentAtlas, viewSlope } from './foliage';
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
function buildTree(T, kind, detail) {
  const spec = SPECIES[kind];
  const random = generator(4391 + Object.keys(SPECIES).indexOf(kind) * 417);
  const V = T.Vector3;
  const up = new V(0, 1, 0);
  const radial = (azimuth, radius, y) => new V(Math.cos(azimuth) * radius, y, Math.sin(azimuth) * radius);
  const output = () => ({ positions: [], normals: [], uvs: [], colors: [], index: [] });
  const bark = output(),
    leaves = output(),
    fruit = [],
    forks = [];
  const height = spec.height,
    radius = height * spec.trunk;
  const middle = kind === 'birch' || kind === 'alder';
  const branchTint = kind === 'birch' ? [2.34, 2.65, 2.93] : [1, 0.99, 0.95];
  const barkTint = kind === 'bamboo' ? [0.72, 1.37, 0.4] : branchTint;

  function mesh(data) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(data.positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(data.normals, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(data.uvs, 2));
    geometry.setAttribute('color', new T.Float32BufferAttribute(data.colors, 3));
    geometry.setIndex(data.index);
    geometry.computeBoundingSphere();
    return geometry;
  }

  function limb(points, widths, sides) {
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
      const shade = p.y < 0.12 ? 0.38 : 0.85 + 0.11 * Math.sin(5 * p.y);
      for (let i = 0; i <= sides; i++) {
        const angle = (TURN * i) / sides;
        const normal = axis.clone().multiplyScalar(Math.cos(angle)).addScaledVector(cross, Math.sin(angle));
        const profile = widths[ring] * (1 + 0.063 * Math.sin(angle * 5 + p.y * 1.3));
        const pos = p.clone().addScaledVector(normal, profile);
        bark.positions.push(pos.x, pos.y, pos.z);
        bark.normals.push(normal.x, normal.y, normal.z);
        bark.uvs.push((i / sides) * Math.max(0.12, widths[0] * 2.8), distance * 0.45);
        bark.colors.push(...barkTint.map((tint) => tint * shade));
        if (ring > 0 && i < sides) {
          const a = offset + (ring - 1) * (sides + 1) + i,
            b = a + sides + 1;
          bark.index.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
  }

  // Each shoot is a bent, tapering strip along the twig's growth direction.
  // Its soft normals follow the crown, so both sides catch the morning light.
  function shoot(start, end, width, tile, twist, color, sag = 0.08) {
    const offset = leaves.positions.length / 3;
    const direction = end.clone().sub(start).normalize();
    const tangent = Math.abs(direction.y) > 0.98 ? new V(1, 0, 0) : up.clone();
    const across = direction.clone().cross(tangent).normalize().applyAxisAngle(direction, twist);
    // Orient each spray by its branch as well as its place in the crown.
    const normal = new V(end.x * 0.26, 0.32 + (end.y / height - 0.55) * 2.65, end.z * 0.26)
      .addScaledVector(direction, 0.64)
      .normalize();
    const steps = kind === 'palm' || (detail && width > 1.4) ? 2 : 1;
    for (let row = 0; row <= steps; row++) {
      const t = row / steps;
      const center = start.clone().lerp(end, t);
      center.y += 4 * t * (1 - t) * sag;
      const lateral = across.clone().applyAxisAngle(direction, 0.32 * twist * (t - 0.5));
      for (const side of [-1, 1]) {
        const point = center.clone().addScaledVector(lateral, side * width * (t === 0 ? 0.34 : 0.5));
        const n = normal
          .clone()
          .addScaledVector(across, side * 0.29)
          .normalize();
        leaves.positions.push(point.x, point.y, point.z);
        leaves.normals.push(n.x, n.y, n.z);
        leaves.uvs.push(
          ((tile % 4) + (side < 0 ? 0.002 : 0.998)) / 4,
          (1 - Math.floor(tile / 4) + 0.002 + 0.996 * t) / 2,
        );
        // Self-occlusion around the stem and a lighter, thinner growing tip.
        const exposed = Math.min(1, Math.hypot(point.x, point.z) / (height * spec.spread));
        const light = (0.49 + 0.59 * t) * (0.39 + (0.77 * end.y) / height) * (0.48 + 0.58 * exposed);
        leaves.colors.push(color[0] * light, color[1] * light, color[2] * light);
      }
      if (row) {
        const a = offset + 2 * (row - 1);
        leaves.index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }

  const trunk = [new V(0, -0.22, 0)];
  const lean = random() * TURN;
  for (let i = 0; i < 8; i++) {
    const t = [0.015, 0.07, 0.18, 0.29, 0.43, 0.57, 0.74, 0.89][i];
    const point = radial(lean + Math.sin(t * 8) * 0.54, t * height * 0.075, t * height);
    trunk.push(point);
  }
  const roots = [1.7, 1.33, 1.01, 0.92, 0.8, 0.65, 0.46, 0.28, 0.05].map((n) => radius * n);
  if (kind !== 'bamboo') {
    limb(trunk, roots, detail ? 12 : 7);
    if (detail) {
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
    const limbCount = willow ? 16 : blossom ? 17 : 16;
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
      const tip = radial(azimuth, spread, rise);
      const fork = knee
        .clone()
        .lerp(tip, 0.6)
        .add(radial(azimuth + 1.3, radius * 0.55, 0.1));
      const thickness = radius * (0.394 - 0.27 * fraction);
      // Seat small birds on the exposed portion of the lowest boughs.
      if (detail && i < 5) {
        const perch = knee.clone().lerp(fork, 0.82);
        perch.y += thickness * 0.5;
        forks.push(perch);
      }
      limb([base, knee, fork, tip], [thickness, thickness * 0.76, thickness * 0.45, 0.016], detail ? 7 : 4);
      for (let j = 0; j < twigCount; j++) {
        const along = (j + 0.43) / twigCount;
        const start =
          along < 0.5 ? knee.clone().lerp(fork, along * 2) : fork.clone().lerp(tip, (along - 0.5) * 2);
        const a = azimuth + (j % 2 ? -0.99 : 0.88) + random() * 0.75 - 0.34;
        const crown = start
          .clone()
          .add(radial(a, height * (0.045 + 0.092 * random()), height * (0.047 + 0.079 * random())));
        const elbow = start
          .clone()
          .lerp(crown, 0.45)
          .add(radial(a + 0.8, 0.21, 0.12));
        if (kind === 'fruit' && detail && (i + j) % 2 === 0) fruit.push(elbow);
        if (detail) limb([start, elbow, crown], [thickness * 0.44, thickness * 0.23, 0.009], 5);
        else limb([start, crown], [thickness * 0.38, 0.008], 3);
        const shoots = 7;
        for (let k = 0; k < shoots; k++) {
          const az = k * PHYLLOTAXIS + a;
          const attachment = elbow.clone().lerp(crown, k / (shoots - 1));
          const scale = height * (detail ? 0.121 : 0.149) * (0.71 + 0.63 * random());
          const pitch = -0.87 + random() * 1.99 + fraction * 0.23;
          const endpoint = attachment
            .clone()
            .add(radial(az, scale * Math.cos(pitch), scale * Math.sin(pitch)));
          let tile = middle ? 1 : random() < 0.38 ? 7 : 0;
          if (blossom && random() < 0.78) tile = 3;
          const red = kind === 'maple' && random() < 0.95;
          const shade = 0.68 + 0.55 * random();
          const tint =
            tile === 3
              ? [1.21 * shade, 0.89 * shade, 1.1 * shade]
              : red
                ? [1.21, 0.405, 0.53]
                : [0.82 * shade, 0.95 * shade, 1.07 * shade];
          const twist = (random() - 0.5) * 2.8;
          if (!detail && k % 2) continue;
          shoot(attachment, endpoint, scale * (middle ? 1.05 : 1.15), tile, twist, tint, scale * 0.14);
          if (willow && k % 2 === 0) {
            const tail = endpoint
              .clone()
              .add(radial(az, 0.16 + random() * 0.38, -height * (0.2 + 0.19 * random())));
            shoot(endpoint, tail, height * (0.068 + random() * 0.07), 2, az, [0.92, 1.19, 0.67], 0.08);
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
        const length = height * spec.spread * (1.05 - t * 0.79) * (0.73 + random() * 0.32);
        const elbow = base.clone().add(radial(a, length * 0.48, needle ? length * 0.25 : -0.11));
        const tip = base.clone().add(radial(a + 0.04, length, length * (needle ? 0.46 : 0.14)));
        if (detail) limb([base, elbow, tip], [0.057, 0.038, 0.01], 4);
        else limb([base, tip], [0.052, 0.01], 3);
        for (let k = 0; k < 8; k++) {
          const point = base.clone().lerp(tip, 0.07 + 0.82 * random());
          const extent = (0.52 + random() * 0.51) * (detail ? 1.3 : 1.56);
          const end = point.clone().add(radial(a + (k % 2 ? -1 : 1) * 0.8, extent, -0.27 + random() * 0.75));
          const twist = random() * 2.4 - 1.2;
          if (detail || k < 4) shoot(point, end, extent * 1.4, 4, twist, [0.6, 0.79, 0.68]);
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
    for (let i = 0; i < 37; i++) {
      const a = PHYLLOTAXIS * i;
      const t = i / 37;
      const base = trunk[8].clone();
      const reach = height * (0.18 + 0.16 * Math.sin(t * Math.PI));
      const tip = base.clone().add(radial(a, reach, height * (t * 0.47 - 0.29)));
      const arch = 0.57 + Math.sin(t * Math.PI) * 1.08;
      const mid = base.clone().lerp(tip, 0.5).addScaledVector(up, arch);
      limb([base, mid, tip], [0.065, 0.029, 0.007], 4);
      shoot(base, tip, 1.57, 6, (random() - 0.5) * 0.6, [0.76, 0.91, 0.71], arch);
    }
  }

  if (kind === 'bamboo') bamboo();
  else if (kind === 'palm') palm();
  else if (kind === 'pine' || kind === 'fir') evergreen();
  else broadleaf();
  return { wood: mesh(bark), foliage: mesh(leaves), fruit, forks };
}

function treeMaterials(T, clock, loader = new T.TextureLoader()) {
  function texture(name, color = true) {
    const map = loader.load(ASSETS + name);
    if (color) map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 2;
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
    map: texture('branches.webp'),
    alphaTest: 0.36,
    side: T.DoubleSide,
    vertexColors: true,
  });
  foliage.onBeforeCompile = (shader) => {
    shader.uniforms.treeClock = clock;
    shader.vertexShader =
      'uniform float treeClock;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 worldLeaf = (instanceMatrix * vec4(position,1.)).xyz;
          float phase=dot(worldLeaf.xz,vec2(.48,.27))-treeClock*1.28;
          float tips=fract(uv.y*2.);
          float gust=.69+.31*sin(phase*.45+worldLeaf.y*.63);
          float sweep=sin(phase)*.079*gust;
          float flutter=sin(phase*1.84+worldLeaf.y*2.12)*.026;
          float bend=min(1.,position.y*.23);
          transformed.xz+=vec2(.98,.52)*bend*(sweep*(.39+.61*tips)+flutter*tips);
          transformed.y+=bend*tips*flutter*.65;
          // Diffuse and transmitted sunlight use the shoot's curved normals.
          // Evaluating them at the vertices avoids a full light pass for each
          // overlapping layer of small, cut-out leaves.
          vec3 crownNormal=normalize(mat3(instanceMatrix)*normal);
          vec3 light=normalize(vec3(-.77,1.,-.54));
          float lit=dot(crownNormal,light);
          // Keep light on the same side of each spray when the viewer turns.
          // Through-light follows the back of a leaf, never the camera.
          vec3 beamLight=vec3(.40,.47,.51)+vec3(1.21,1.06,.76)*max(0.,lit)
            +vec3(.37,.34,.16)*max(0.,-lit)*(.53+.64*tips);
          vec2 beam=worldLeaf.xz+worldLeaf.y*vec2(.769,.538);
          float mottling=sin(beam.x*2.41+sin(beam.y*2.8))*cos(beam.y*2.02-beam.x*.51);
          vColor.rgb*=beamLight*(.97+.29*mottling);
        #endif`,
      );
  };
  Object.values(wood).forEach((material) => {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float root=1.-smoothstep(.1,1.65,position.y);
        vColor.rgb*=mix(vec3(1.),vec3(.66,.72,.54),root);
      `,
      );
    };
  });
  return { wood, foliage };
}

// The distance atlas is baked offline from the same branch geometry at two
// azimuths. Restrict it to the background beyond individual leaf visibility.
function skyline(T, kind) {
  const vertices = [],
    uv = [],
    index = [];
  const id = Object.keys(SPECIES).indexOf(kind);
  const h = SPECIES[kind].height;
  for (let side = 0; side < 2; side++) {
    const tile = id * 2 + side;
    const base = side * 4;
    for (const y of [0, 1])
      for (const x of [0, 1]) {
        const lateral = (x - 0.5) * 1.45 * h;
        vertices.push(side ? 0 : lateral, h * (y * 1.45 - 0.1), side ? -lateral : 0);
        uv.push(((tile % 6) + 0.003 + 0.994 * x) / 6, (3 - Math.floor(tile / 6) + 0.003 + 0.994 * y) / 4);
      }
    index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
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
      leafColor.r *= kind === 'maple' ? 0.91 : 0.76;
      leafColor.g *= kind === 'maple' ? 1.12 : 1.2;
      leafColor.b *= 0.94;
    }
    const shift = Math.sin(x * 1.27 + z * 0.51);
    const placement = {
      x,
      z,
      kind,
      transform: pose.matrix.clone(),
      color,
      leafColor,
      shift,
      radius: spec.spread * h,
    };
    placements.push(placement);
    if (!background) {
      const name = pick(spec.names);
      if (kind === 'fruit') placement.fruit = FRUIT[name];
      if (Math.hypot(x / 360, z / 265) < 1.01) {
        labels.push({ x, y: y + 1.63, z, name });
        colliders.push({ x, z, r: kind === 'bamboo' ? 0.8 : Math.max(0.2, h * spec.trunk * 1.11) });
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
  return { placements, colliders, labels };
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
  const texture = loader.load(ASSETS + 'grove.webp?v=pigment-1');
  texture.colorSpace = T.SRGBColorSpace;
  const backdrop = new T.MeshBasicMaterial({ map: texture, alphaTest: 0.32, side: T.DoubleSide });
  backdrop.onBeforeCompile = (shader) => {
    samplePigmentAtlas(shader);
    shader.vertexShader = shader.vertexShader.replace(
      '#include <color_vertex>',
      `
      #include <color_vertex>
      vec2 branch=(mat3(instanceMatrix)*position).xz;
      float side=dot(normalize(branch+vec2(.001)),vec2(-.82,-.57));
      // Approximate the mean irradiance of the curved leaf normals on
      // the two silhouettes. The lower boughs receive less skylight.
      float heightInTile=fract(uv.y*4.);
      vColor.rgb*=vec3(.69,.72,.63)*(.77+.42*side+.39*heightInTile);
    `,
    );
  };
  return backdrop;
}

export function createTrees(T, scene, layout, compact = false) {
  const root = new T.Group();
  root.name = 'Garden canopy';
  scene.add(root);
  const clock = { value: 0 };
  const manager = new T.LoadingManager();
  const ready = new Promise((resolve, reject) => {
    manager.onLoad = resolve;
    manager.onError = (url) => reject(new Error('Could not load ' + url));
  });
  const loader = new T.TextureLoader(manager);
  const materials = treeMaterials(T, clock, loader);
  const backdrop = distanceCanopy(T, loader);
  const { placements, colliders, labels } = plantGarden(T, layout);
  const layers = new Map();
  const branches = new Map();
  const fruitSurface = new T.MeshStandardMaterial({ roughness: 0.58 });
  const fruitPose = new T.Object3D(),
    fruitColor = new T.Color();
  let harvest, fruitPoints;

  let canopy;
  function batch(geometry, material, count, detail) {
    const mesh = new T.InstancedMesh(geometry, material, count);
    mesh.count = 0;
    // Keep the shader variant the same before and after the first visible instance.
    mesh.setColorAt(0, fruitColor);
    mesh.layers.enable(1);
    mesh.receiveShadow = detail && material !== materials.foliage;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  }
  for (const kind of Object.keys(SPECIES)) {
    const count = placements.filter((p) => p.kind === kind).length;
    if (!count) continue;
    const variants = [true, false].map((detail) => {
      const { wood, foliage, fruit, forks } = buildTree(T, kind, detail);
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
    variants.push([batch(skyline(T, kind), backdrop, count, false)]);
    layers.set(kind, variants);
  }

  let lastX = Infinity,
    lastZ = Infinity,
    lastHeading = Infinity,
    lastSlope = 0;
  function update(time, player, camera) {
    clock.value = time;
    const heading = camera ? -camera.rotation.y : player.yaw || 0;
    const x = camera?.position.x ?? player.x,
      z = camera?.position.z ?? player.z;
    const slope = viewSlope(camera);
    if (
      (x - lastX) ** 2 + (z - lastZ) ** 2 < 1 &&
      Math.abs(heading - lastHeading) < 0.12 &&
      Math.abs(lastSlope - slope) < 0.06
    )
      return;
    lastX = x;
    lastZ = z;
    lastHeading = heading;
    lastSlope = slope;
    const vx = Math.sin(heading),
      vz = -Math.cos(heading);
    for (const mesh of root.children) mesh.count = 0;
    for (const tree of placements) {
      const dx = tree.x - x,
        dz = tree.z - z;
      const d2 = dx * dx + dz * dz;
      const shift = tree.shift;
      if (d2 > (346 + 16 * shift) ** 2) continue;
      const dist = Math.sqrt(d2),
        along = vx * dx + vz * dz;
      if (along < dist * slope - tree.radius * 1.45 - 2.1) continue;
      // Select the trunk and crown together, including in pond reflections.
      const near = (compact ? 15 : 18) + shift * 2;
      const far = (compact ? 45 : 53) + shift * 6;
      tree.level = detailLevel(tree.level, dist, near, far, 1.6);
      for (const mesh of layers.get(tree.kind)[tree.level]) {
        const i = mesh.count++;
        mesh.setMatrixAt(i, tree.transform);
        mesh.setColorAt(
          i,
          mesh.material === materials.foliage || mesh.material === backdrop ? tree.leafColor : tree.color,
        );
      }
      if (tree.fruit && d2 < 17 * 17) {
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
    for (const mesh of root.children) {
      mesh.visible = mesh.count > 0;
      if (!mesh.count) continue;
      upload(mesh.instanceMatrix, mesh.count);
      upload(mesh.instanceColor, mesh.count);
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
    fruitSurface.dispose();
    root.clear();
  }
  update(0, { x: 0, z: 125 });
  return {
    ready,
    update,
    labels,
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
    bakeShade(gl) {
      canopy = bakeCanopy(gl, scene, layers, placements, materials.foliage.map, compact);
    },
    shadeGround: (field) => shadeGround(field, placements),
  };
}
