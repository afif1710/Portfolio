import * as T from 'three';
import { TAU, gazebos, height, patioRise } from './layout';
import { joinery, finishes } from './joinery';
import { roof } from './gazeboRoofs';
import { basket, furnish } from './gazeboFurniture';

const brass = 0xb48648,
  iron = 0x352e28,
  ends = [-1, 1];
// Radii are measured from the centre to the inside line of the beams.
// The twelve-sided rotunda has the widest radius to keep its doors generous.
const designs = {
  woodland: {
    n: 4,
    rise: 1.68,
    wood: 0x865030,
    trim: 0x48281c,
    tiles: 0x506353,
    fabric: 0xc6b590,
    accent: 0x425d40,
  },
  wisteria: {
    n: 8,
    rise: 1.31,
    wood: 0xe2d4b3,
    trim: 0x747f6d,
    tiles: 0x515565,
    fabric: 0x95819d,
    accent: 0x523e64,
    flowers: [0xd3acff, 0x8f72cd, 0xf3d7ff],
  },
  reed: {
    n: 10,
    rise: 2.66,
    wood: 0xa77740,
    trim: 0x664025,
    tiles: 0xc59c5a,
    fabric: 0x839a95,
    accent: 0x264f56,
  },
  slate: {
    n: 6,
    rise: 2.08,
    wood: 0x42564a,
    trim: 0xdcb888,
    tiles: 0x445563,
    fabric: 0xe2c397,
    accent: 0x953b32,
    flowers: [0xfbbc5a, 0xf5edcc],
  },
  lantern: {
    n: 4,
    rise: 1.52,
    top: true,
    wood: 0x603729,
    trim: 0xb78b51,
    tiles: 0x343a43,
    fabric: 0x926048,
    accent: 0xf2cb87,
  },
  cedar: {
    n: 8,
    rise: 1.83,
    top: true,
    wood: 0xc6783b,
    trim: 0x894023,
    tiles: 0x735848,
    fabric: 0x667052,
    accent: 0xd57a47,
    flowers: [0xbc6bf3, 0xff81ab, 0xffedba],
  },
  ivory: {
    n: 10,
    rise: 2.37,
    wood: 0xfff2d9,
    trim: 0xc3b396,
    tiles: 0x5e8e80,
    fabric: 0x99b0a6,
    accent: 0x2b6258,
    flowers: [0xf6f3c7, 0xffbdb8],
  },
  bamboo: {
    n: 4,
    rise: 1.53,
    top: true,
    wood: 0xd7a657,
    trim: 0x744223,
    tiles: 0x9f7540,
    fabric: 0xede2ba,
    accent: 0x658043,
  },
  copper: {
    n: 12,
    rise: 2.09,
    wood: 0x43605a,
    trim: 0x253f3a,
    tiles: 0x559180,
    fabric: 0xd7bd8d,
    accent: 0x3e7266,
  },
  pine: {
    n: 4,
    rise: 2.21,
    wood: 0x975430,
    trim: 0x58311d,
    tiles: 0x454844,
    fabric: 0x9c3d2f,
    accent: 0xcb8e46,
  },
  tea: {
    n: 6,
    rise: 1.91,
    wood: 0x9b3724,
    trim: 0x462719,
    tiles: 0x394451,
    fabric: 0xd1a05d,
    accent: 0xa03726,
  },
  trellis: {
    n: 4,
    rise: 1.08,
    wood: 0xad7141,
    trim: 0x45372b,
    tiles: 0x43514c,
    fabric: 0xefe4ce,
    accent: 0xa96637,
  },
  rose: {
    n: 6,
    rise: 1.63,
    top: true,
    wood: 0xffedd4,
    trim: 0xb8aa8a,
    tiles: 0xaa5540,
    fabric: 0x993d4d,
    accent: 0xb46155,
    flowers: [0xe84b67, 0xff8295, 0xffebce],
  },
};

function foundation(kit, site, design, ground) {
  const { drum, block, at, face, shadow } = kit;
  const tint = design.style === 'pine' ? 0xc5b5a1 : 0xffefd8;
  drum('paving', tint, 0, -0.22, 0, 5.27, 0.44, 5.27, 72);
  shadow(0, 0, 10.4, 10.4);
  for (let i = 0; i < 72; i++)
    at(0, 0, 0, (i * TAU) / 72, () => {
      block('paving', i % 3 ? 0xe4d0af : 0xf1e3c6, 0, -0.065, 5.116, 0.435, 0.145, 0.285);
    });
  // The approach follows the grade and meets the side of the garden path.
  const end = site.length - site.pathWidth * 0.5 + 0.15;
  const near = 5.04,
    steps = Math.ceil((end - near) * 2.8);
  function atGrade(x, t) {
    const z = near + (end - near) * t;
    const wx = site.center.x + x * site.cos - z * site.sin,
      wz = site.center.z + x * site.sin + z * site.cos;
    // Outer lawn cells can be several metres wide. Keep each course
    // above the actual triangles as well as the analytical terrain.
    const level = site.center.y + patioRise;
    const y = Math.max(ground(wx, wz).y + 0.034, height(wx, wz) + 0.051);
    return [x, Math.max(y - level, 0.014 - Math.max(0, z - 5.35) * 0.11), z];
  }
  for (let j = 0; j < steps; j++) {
    const a = j / steps,
      b = (j + 1) / steps;
    for (const [lo, hi] of [
      [-1.22, -1.04],
      [-1.04, 0],
      [0, 1.04],
      [1.04, 1.22],
    ]) {
      const corners = [atGrade(lo, b), atGrade(hi, b), atGrade(hi, a), atGrade(lo, a)];
      const uv = corners.flatMap(([x, y, z]) => [x * 0.42, z * 0.42]);
      face('paving', hi - lo > 1 ? tint : 0xdcc7a8, corners, uv);
    }
    for (const sign of ends) {
      const x = 1.22 * sign,
        p = atGrade(x, a),
        q = atGrade(x, b);
      const wall = [p, q, [x, q[1] - 0.26, q[2]], [x, p[1] - 0.26, p[2]]];
      face('paving', tint, sign === 1 ? wall : wall.reverse(), [0, 0, 0.3, 0, 0.3, 0.1, 0, 0.1]);
    }
  }
}

function portico(kit, design, solid) {
  const { at, block, beam, drum, detail, oval, shadow } = kit;
  const { style, n, radius: r, wood, trim, flowers } = design;
  const half = Math.PI / n,
    w = r * Math.tan(half);
  const bamboo = style === 'bamboo',
    round = ['copper', 'ivory', 'wisteria'].includes(style);
  const kind = style === 'copper' ? 'metal' : 'wood';
  const arch = round || style === 'rose';
  const chalet = style === 'pine' || style === 'woodland';
  const column = chalet ? 0.31 : style === 'trellis' ? 0.245 : 0.203;
  function post() {
    const foot = chalet ? 0.63 : 0.23;
    solid(0, 0, chalet ? 0.269 : 0.18);
    shadow(0, 0, 1.25, 1.25);
    if (round) {
      drum('paving', 0xfff1d0, 0, foot / 2, 0, 0.215, foot, 0.235, 12);
      drum(kind, wood, 0, 1.6, 0, 0.084, 2.88, 0.127);
      for (const [y, r, h] of [
        [0.26, 0.179, 0.078],
        [0.341, 0.149, 0.07],
        [2.78, 0.13, 0.062],
        [2.86, 0.16, 0.104],
        [2.946, 0.215, 0.07],
      ])
        drum(kind, trim, 0, y, 0, r, h);
      detail(() => {
        for (const y of [0.392, 2.738, 2.922]) drum('metal', brass, 0, y, 0, 0.139, 0.021);
        for (let i = 0; i < 10; i++)
          at(0, 0, 0, (i * TAU) / 10, () => {
            beam(kind, wood, [0, 0.412, 0.12], [0, 2.718, 0.084], 0.015, 0.015, true);
          });
      });
    } else {
      const size = column + 0.177;
      block('paving', 0xeddbc1, 0, foot / 2, 0, size, foot, size);
      block('paving', 0xfff6e2, 0, foot, 0, size + 0.053, 0.082, size + 0.053);
      if (bamboo) {
        for (let j = 0; j < 4; j++)
          at(0, 0, 0, (j * Math.PI) / 2, () => {
            drum('wood', wood, 0.064, 1.62, 0.064, 0.066, 2.96);
            detail(() => {
              for (let y = 0.37; y < 2.95; y += 0.374) drum('wood', 0xa47336, 0.064, y, 0.064, 0.072, 0.023);
            });
          });
      } else block('wood', wood, 0, 1.6, 0, column, 2.97, column);
      for (const y of [foot + 0.1, 2.89, 3])
        block('wood', trim, 0, y, 0, column + 0.104, 0.097, column + 0.104);
      detail(() => {
        for (const y of [foot + 0.17, 2.81])
          block('metal', bamboo ? iron : brass, 0, y, 0, column + 0.072, 0.036, column + 0.072);
      });
    }
  }

  function rail() {
    const h = ['tea', 'reed'].includes(style) ? 0.72 : 0.923;
    if (style === 'reed' || style === 'lantern') {
      for (let k = 0; k < 4; k++)
        block(kind, k === 3 ? trim : wood, 0, 0.21 + k * 0.205, r, 2 * w, 0.104, 0.1);
      for (let k = 1; k < (2 * w) / 0.39; k++) solid(-w + 0.39 * k, r, 0.093);
      if (style === 'lantern')
        for (const s of ends) {
          for (let j = 0; j < 6; j++)
            block(kind, wood, s * (w - 0.17 - 0.113 * j), 1.95, r, 0.043, 2.1, 0.094);
          for (let j = 0; j < 6; j++)
            block(kind, trim, s * (w - 0.45), 1.08 + j * 0.34, r + 0.055, 0.79, 0.04, 0.048);
        }
      return;
    }
    block(kind, wood, 0, h, r, 2 * w, 0.098, 0.13);
    block('wood', trim, 0, h + 0.06, r, 2 * w, 0.042, 0.186);
    block(kind, wood, 0, 0.195, r, 2 * w, 0.086, 0.091);
    const count = Math.ceil((2 * w) / 0.4);
    for (let j = 1; j < count; j++) solid(((2 * j) / count - 1) * w, r, 0.094);
    if (chalet || ['trellis', 'tea', 'slate'].includes(style)) {
      const panels = Math.round((2 * w) / 1.58);
      for (let j = 0; j < panels; j++) {
        const a = -w + (2 * j * w) / panels,
          b = a + (2 * w) / panels;
        if (j > 0) block('wood', wood, a, h * 0.5, r, 0.105, h, 0.112);
        for (const sign of ends)
          beam(
            'wood',
            trim,
            [a, sign < 0 ? 0.21 : h, r + 0.028 * sign],
            [b, sign < 0 ? h : 0.21, r + 0.028 * sign],
            0.066,
            0.064,
          );
      }
    } else {
      const pieces = Math.ceil((2 * w) / (round ? 0.177 : 0.162));
      if (bamboo)
        kit.distant(() => {
          for (let j = 1; j < pieces; j += 2)
            block('wood', wood, ((j * 2) / pieces - 1) * w, 0.557, r, 0.064, 0.658, 0.05);
        });
      for (let j = 1; j < pieces; j++) {
        const x = ((j * 2) / pieces - 1) * w;
        if (bamboo) detail(() => drum('wood', wood, x, 0.557, r, 0.028, 0.655, 0.028, 8));
        else block(kind, wood, x, 0.56, r, round ? 0.034 : 0.055, 0.66, 0.054);
        if (arch)
          detail(() => {
            if (round) oval(kind, trim, x, 0.54, r, 0.045, 0.115, 0.044);
            else block(kind, trim, x, 0.55, r, 0.095, 0.095, 0.062, 0, 0, Math.PI / 4);
          });
      }
    }
  }
  function lintel() {
    block(kind, wood, 0, 3.074, r, 2 * w, 0.201, 0.202);
    block(kind, trim, 0, 3.184, r, 2 * w, 0.062, 0.286);
    if (style === 'woodland' || style === 'lantern') {
      for (const side of ends) {
        for (let k = 0; k < 4; k++) {
          block(
            'wood',
            k % 2 ? wood : trim,
            side * (w - 0.15 - 0.083 * k),
            2.44 + 0.145 * k,
            r,
            0.47 + 0.185 * k,
            0.15,
            0.218,
          );
        }
        if (style === 'lantern') {
          const x = side * (w - 0.72);
          block('metal', iron, x, 2.861, r + 0.274, 0.026, 0.468, 0.027);
          block('wood', trim, x, 3.05, r + 0.13, 0.066, 0.079, 0.42);
          block('lamp', 0xfed899, x, 2.442, r + 0.274, 0.22, 0.362, 0.22);
          for (const y of [2.245, 2.64]) block('wood', wood, x, y, r + 0.274, 0.29, 0.061, 0.29);
          for (const dx of ends)
            for (const dz of ends)
              block('wood', wood, x + dx * 0.108, 2.442, r + 0.274 + dz * 0.108, 0.024, 0.388, 0.024);
        }
      }
    }
    if (style === 'wisteria')
      detail(() => {
        for (let k = 0; k < 26; k++) {
          const x = (kit.random() - 0.5) * w * 1.89,
            y = 3.11 - 0.12 * kit.random();
          oval('leaves', k % 2 ? 0x557835 : 0x364c20, x, y, r + 0.348, 0.208, 0.13, 0.197);
          if (k % 2 === 0) {
            const length = 0.26 + kit.random() * 0.51;
            for (let j = 0; j < 8; j++) {
              const size = 0.081 - j * 0.008;
              oval(
                'leaves',
                flowers[(k + j) % 3],
                x + 0.018 * Math.cos(j * 2.4),
                y - 0.06 - (j * length) / 8,
                r + 0.432,
                size,
                0.08,
                size,
              );
            }
          }
        }
      });
    if (arch) {
      const start = 2.17,
        end = 3.014;
      const pt = (t) => [w * Math.cos(t * Math.PI), start + (end - start) * Math.sin(t * Math.PI) ** 0.84, r];
      const seg = 16;
      for (let k = 0; k < seg; k++) {
        const a = pt(k / seg),
          b = pt((k + 1) / seg);
        beam(kind, wood, a, b, 0.097, 0.099);
        if (a[1] < 2.88) block(kind, trim, a[0], (a[1] + 3) / 2, r, 0.037, 3 - a[1], 0.051);
      }
      detail(() => {
        oval('metal', brass, 0, 2.953, r + 0.062, 0.058, 0.103, 0.046);
      });
    } else {
      const frieze = style === 'cedar' || style === 'tea' || bamboo;
      if (frieze) {
        block('wood', trim, 0, 2.714, r, 2 * w, 0.08, 0.119);
        const count = Math.ceil((w * 2) / (bamboo ? 0.127 : 0.192));
        for (let j = 1; j < count; j++)
          block('wood', wood, ((2 * j) / count - 1) * w, 2.86, r, 0.064, 0.255, 0.083);
      }
      if (style !== 'trellis')
        for (const s of ends) {
          beam(
            'wood',
            wood,
            [s * (w - 0.044), 2.052, r],
            [s * (w - 0.84), frieze ? 2.73 : 3, r],
            0.138,
            0.141,
          );
          oval('metal', brass, s * (w - 0.21), 2.22, r + 0.079, 0.024, 0.024, 0.024);
        }
    }
  }
  for (let i = 0; i < n; i++)
    at(0, 0, 0, (TAU * i) / n, () => {
      at(-w, 0, r, -half, post);
      lintel();
      if (i !== 0) {
        rail();
        if (style === 'trellis')
          for (const s of ends)
            at(s * (w - 0.78), 0, r, 0, () => {
              for (let k = -4; k <= 4; k++) block('wood', wood, k * 0.142, 1.955, 0, 0.055, 2.01, 0.072);
              for (let k = 0; k < 11; k++) block('wood', wood, 0, 1.08 + k * 0.176, 0.06, 1.34, 0.055, 0.04);
            });
      }
      if (flowers && (i === 0 || i === n / 2)) {
        for (const s of ends) {
          block('metal', iron, s * (w - 0.14), 2.72, r + 0.2, 0.039, 0.053, 0.526);
          basket(kit, s * (w - 0.14), 1.966, r + 0.36, flowers);
        }
      }
    });
}

function pendant(kit, design, lanterns, site) {
  const { drum, block, oval, at, beam } = kit;
  const { style, trim, radius, rise } = design;
  const y = 2.659;
  const top = 3.28 + rise;
  // A tie beam supports the central pendant inside the open roof.
  block('wood', trim, 0, 3.228, 0, 0.139, 0.145, radius * 2);
  beam('metal', iron, [0, y + 0.14, 0], [0, top - 0.09, 0], 0.02, 0.02, true);
  const paper = ['tea', 'bamboo', 'lantern'].includes(style);
  if (paper) {
    oval('lamp', 0xffe5bf, 0, y, 0, 0.279, 0.338, 0.279);
    for (let i = -5; i < 6; i++)
      drum('wood', trim, 0, y + i * 0.057, 0, 0.283 * Math.sqrt(1 - ((i * 0.057) / 0.338) ** 2), 0.011);
  } else {
    drum('lamp', 0xffefc8, 0, y, 0, 0.217, 0.397, 0.157, 8);
    for (let i = 0; i < 8; i++)
      at(0, y, 0, (TAU * i) / 8, () => {
        beam('metal', iron, [0, -0.23, 0.157], [0, 0.216, 0.222], 0.021);
      });
    drum('metal', iron, 0, y + 0.235, 0, 0.121, 0.104, 0.297, 8);
    drum('metal', brass, 0, y + 0.203, 0, 0.287, 0.028, 0.304, 8);
    drum('metal', iron, 0, y - 0.218, 0, 0.196, 0.066, 0.141, 8);
    oval('metal', brass, 0, y - 0.292, 0, 0.055, 0.074, 0.055);
  }
  lanterns.push({ ...site.center, y: site.center.y + patioRise + y, range: 156, size: 0.5, reach: 8.5 });
}

// Shielded lamps inside the brick edging feed the shared light texture.
function guideLights(kit, site, solid, lanterns) {
  if (!['cedar', 'copper', 'rose', 'trellis', 'tea', 'slate', 'lantern', 'wisteria'].includes(site.style))
    return;
  const { at, drum, shadow } = kit;
  for (const side of ends) {
    const x = side * 1.82,
      z = 4.52;
    at(x, 0, z, 0, () => {
      solid(0, 0, 0.132, 'metal');
      shadow(0, 0, 0.84, 0.84);
      drum('metal', iron, 0, 0.046, 0, 0.118, 0.092, 0.165, 8);
      drum('metal', iron, 0, 0.29, 0, 0.073, 0.42, 0.092, 8);
      drum('metal', brass, 0, 0.485, 0, 0.108, 0.04, 0.082, 8);
      drum('lamp', 0xffeabf, 0, 0.575, 0, 0.109, 0.145, 0.092, 8);
      drum('metal', iron, 0, 0.68, 0, 0.054, 0.08, 0.167, 8);
      drum('metal', brass, 0, 0.72, 0, 0.035, 0.022, 0.044, 8);
    });
    lanterns.push({
      x: site.center.x + site.cos * x - site.sin * z,
      z: site.center.z + site.sin * x + site.cos * z,
      y: site.center.y + patioRise + 0.573,
      range: 64,
      size: 0.16,
      reach: 3.95,
    });
  }
}

export function createGazebos(scene, maps, colliders, lanterns, ground) {
  const materials = finishes(maps);
  materials.roof.userData.exposed = true;
  const groups = gazebos.map((site) => {
    const { center, style, cos, sin } = site;
    const design = { ...site, ...designs[style] };
    const root = new T.Group();
    root.position.set(center.x, center.y + patioRise, center.z);
    root.rotation.y = -site.yaw;
    root.name = site.id;
    const kit = joinery(root, materials);
    function solid(x, z, r, material = 'wood') {
      const pt = kit.mapPoint(x, z);
      colliders.push({
        x: center.x + pt.x * cos - pt.z * sin,
        z: center.z + pt.z * cos + pt.x * sin,
        r,
        material,
      });
    }
    foundation(kit, site, design, ground);
    portico(kit, design, solid);
    roof(kit, design);
    pendant(kit, design, lanterns, site);
    guideLights(kit, site, solid, lanterns);
    furnish(kit, design, solid);
    kit.finish();
    scene.add(root);
    return root;
  });
  return {
    update(s) {
      for (const root of groups) {
        const d2 = (s.x - root.position.x) ** 2 + (s.z - root.position.z) ** 2;
        root.visible = d2 < 205 ** 2;
        if (root.visible)
          for (const mesh of root.children) {
            if (mesh.userData.detail) mesh.visible = d2 < 64 ** 2;
            if (mesh.userData.distant) mesh.visible = d2 >= 64 ** 2;
          }
      }
    },
    dispose() {
      for (const root of groups) {
        root.removeFromParent();
        for (const mesh of root.children) mesh.geometry.dispose();
      }
      materials.roof.map.dispose();
      materials.shade.map.dispose();
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
