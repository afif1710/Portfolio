import * as T from 'three';

const { cos, sin, PI, sqrt, abs } = Math;
const TWOPI = 2 * PI;
const sides = [-1, 1];
const body = 0,
  head = 1,
  wing = 2,
  fore = 3,
  hind = 4,
  glow = 5;

// Models use millimetres, with the bill pointing down -Z. Each species has
// a single indexed mesh. The second set of positions describes the extended
// wings, splayed tail, and retracted feet of a bird in flight.
function sculpt(distant) {
  const rest = [],
    open = [],
    parts = [],
    colours = [],
    uv = [],
    indices = [];
  const colour = new T.Color();
  function patch(across, along, part, sample) {
    if (distant) {
      across = Math.max(2, Math.ceil(across * 0.45));
      along = Math.max(1, Math.ceil(along * 0.44));
    }
    const base = parts.length;
    for (let j = 0; j <= along; j++)
      for (let i = 0; i <= across; i++) {
        const [p, tint, light = 1, q = p, tile = 7, u = 0.5, v = 0.5] = sample(i / across, j / along);
        rest.push(...p);
        open.push(...q);
        parts.push(part);
        colour.set(tint).multiplyScalar(light);
        colours.push(colour.r, colour.g, colour.b);
        uv.push(((tile % 4) + 0.012 + 0.976 * u) / 4, 1 - (Math.floor(tile / 4) + 0.012 + 0.976 * v) / 2);
        if (i && j) {
          const b = base + j * (across + 1) + i;
          indices.push(b - across - 2, b - across - 1, b, b - across - 2, b, b - 1);
        }
      }
  }
  function oval(part, centre, r, paint, segments = 9, rings = 6, tilt = 0) {
    patch(segments, rings, part, (u, v) => {
      const x = cos(TWOPI * u) * sin(v * PI),
        y = sin(TWOPI * u) * sin(v * PI),
        z = -cos(v * PI);
      const p = [
        centre[0] + r[0] * x,
        centre[1] + r[1] * y * cos(tilt) - r[2] * z * sin(tilt),
        centre[2] + r[1] * y * sin(tilt) + r[2] * z * cos(tilt),
      ];
      const tint = typeof paint === 'function' ? paint(x, y, z) : paint;
      return [p, tint, 0.955 + 0.038 * sin(u * 126 + v * 47) + 0.08 * y, p, 7, u, v];
    });
  }
  function rod(part, a, b, r1, r2, tint, feet = false) {
    const start = new T.Vector3(...a),
      axis = new T.Vector3(...b).sub(start).normalize();
    const right = new T.Vector3(abs(axis.y) > 0.9 ? 1 : 0, abs(axis.y) > 0.9 ? 0 : 1, 0)
      .cross(axis)
      .normalize();
    const up = new T.Vector3().crossVectors(right, axis);
    patch(6, 1, part, (u, v) => {
      const r = r1 + (r2 - r1) * v;
      const p = start
        .clone()
        .lerp(new T.Vector3(...b), v)
        .addScaledVector(right, r * cos(TWOPI * u))
        .addScaledVector(up, r * sin(TWOPI * u));
      const q = feet ? [p.x * 0.71, p.y * 0.3 - 18, p.z * 0.4 + 37] : p.toArray();
      return [p.toArray(), tint, 1, q];
    });
  }
  function finish() {
    const geometry = new T.BufferGeometry();
    const set = (key, data, n = 3) => geometry.setAttribute(key, new T.Float32BufferAttribute(data, n));
    geometry.setIndex(indices);
    set('position', open);
    geometry.computeVertexNormals();
    geometry.setAttribute('extendedNormal', geometry.getAttribute('normal'));
    geometry.setAttribute('extended', geometry.getAttribute('position'));
    geometry.deleteAttribute('normal');
    set('position', rest);
    set('uv', uv, 2);
    set('color', colours);
    set('part', parts, 1);
    geometry.computeVertexNormals();
    return geometry;
  }
  return { patch, oval, rod, finish };
}

const coats = {
  robin: [0x856043, 0xcb5219, 0xeadac0, 0x503931, 0xb89669],
  blueTit: [0x868c34, 0xf1cd39, 0xfff4d8, 0x22365c, 0x367abe],
  goldfinch: [0xb49546, 0xffcf27, 0xffefb3, 0x1b1d22, 0xf7cc35],
  kingfisher: [0x00788e, 0xde6b21, 0xfff4e0, 0x113e56, 0x14b2cf],
};
export function songbird(kind, distant = false) {
  const { patch, oval, rod, finish } = sculpt(distant);
  const [back, chest, cream, ink, accent] = coats[kind];
  const robin = kind === 'robin',
    blue = kind === 'blueTit',
    king = kind === 'kingfisher';
  // Taper from the breast to the rump, with a slight forward lean.
  patch(32, 26, body, (u, v) => {
    const z = -45 + 111 * v;
    const round = Math.pow(sin(PI * v), 0.63) * (1.21 - 0.67 * v);
    const x = cos(u * TWOPI),
      y = sin(u * TWOPI);
    const shade = 0.9 + 0.072 * sin(u * 172 + v * 43) + 0.05 * sin(v * 167 + u * 4);
    let feather = back;
    if (y < 0.31 - 0.44 * v) {
      feather = v > 0.75 || (robin && v > 0.36 + 0.17 * y) ? cream : chest;
      if (blue && abs(x) < 0.17 && v < 0.61) feather = ink;
    } else if (king && abs(x) < 0.44) feather = accent;
    const p = [x * 31 * round, 10 - 18 * v + y * (y > 0 ? 30 : 34) * round, z];
    return [p, feather, shade, p, 7, u, v];
  });
  oval(
    head,
    [0, 22, -35],
    [23.5, 23.5, 26.5],
    (x, y, z) => {
      if (robin) return z < 0.12 - 0.7 * y && y < 0.52 ? (abs(x) > 0.8 && y > 0.01 ? 0x724231 : chest) : back;
      if (king) {
        if ((y < -0.37 && z < 0.27) || (z > 0.49 && y < 0.07 && y > -0.32)) return cream;
        if (abs(x) > 0.65 && y < 0.17 && y > -0.4) return chest;
        return y > 0.36 ? (sin(z * 24 + y * 16) > 0 ? back : accent) : ink;
      }
      if (blue) {
        if (y > 0.61) return accent;
        if (y < -0.61 || (z > 0.51 && y < 0.31) || abs(y + 0.12 * z - 0.02) < 0.13) return ink;
        return cream;
      }
      if (y > 0.29 + 0.5 * z && z < 0.27) return ink;
      return y < -0.57 ? cream : chest;
    },
    36,
    25,
  );
  for (const side of sides) {
    oval(head, [side * 21.4, 26, -44], [2.55, 4.65, 4.55], ink, 12, 8);
    oval(head, [side * 22.5, 26, -44.1], [2.23, 3.65, 3.7], 0x0a0908, 12, 8);
    oval(head, [side * 24.51, 27.15, -45.02], [0.41, 0.79, 0.81], 0xfbf6e4, 7, 4);
    if (distant) continue;
    const x = side * 10;
    const leg = king ? 0xba592b : 0x6e4836;
    rod(body, [x, -18, 4], [x, -30, 9], 2.45, 1.22, leg, true);
    rod(body, [x, -30, 9], [x, -44, -1], 1.31, 0.98, leg, true);
    for (const s of [-1, 0, 1]) {
      rod(body, [x, -44, -1], [x + 4 * s, -44.8, -11 + abs(s) * 2], 0.94, 0.42, leg, true);
      rod(
        body,
        [x + 4 * s, -44.8, -11 + abs(s) * 2],
        [x + 4 * s, -47, -12 + abs(s) * 2],
        0.55,
        0.12,
        ink,
        true,
      );
    }
    rod(body, [x, -44, -1], [x, -45, 8], 0.84, 0.45, leg, true);
  }
  const bill = king ? 46 : robin ? 16 : 13;
  const base = kind === 'goldfinch' ? 7.2 : king ? 5.1 : 3.65;
  for (const side of sides) {
    patch(10, 4, head, (u, v) => {
      const r = (1 - v) * base + 0.11;
      const lip = side * sin(u * PI) * r * (side > 0 ? 1 : 0.66);
      return [
        [r * cos(u * PI), 21 + lip + side * 0.19 - v * 1.8, -56 - v * (bill + 4)],
        kind === 'goldfinch' ? 0xe6a56c : side > 0 ? 0x201b16 : 0x5d4635,
      ];
    });
  }
  // Overlapping rectrices fan out on takeoff and during braking.
  for (let i = -4; i <= 4; i++) {
    const end = king ? 77 : robin ? 111 : 120;
    patch(4, 6, body, (u, t) => {
      const offset = (u - 0.5) * 9 * (1 - 0.32 * t ** 8);
      const p = [
        i * (1.95 + 1.15 * t) + offset,
        3 - i * i * 0.17 - 17 * t + sin(PI * u),
        39 + (end - 39 - abs(i) * 1.1) * t,
      ];
      return [
        p,
        abs(i) === 4 && blue ? accent : ink,
        0.83 + 0.32 * u,
        [p[0] + i * t * 4, p[1] - t * 5, p[2]],
        3,
        u,
        t,
      ];
    });
  }
  // Outer primaries, rounded secondaries and two rows of shorter coverts.
  // The primaries separate at their tips as the wrist extends.
  for (const side of sides)
    for (let row = 0; row < 3; row++) {
      const count = row === 0 ? 16 : 11;
      for (let i = 0; i < count; i++) {
        const f = i / (count - 1),
          outer = 1 - f;
        const distance = [127, 84, 53][row] * (1 - 0.62 * f ** 1.85 - 0.14 * Math.exp(-i * 1.08));
        patch(4, 7, wing, (u, t) => {
          const spread = (u - 0.5) * Math.pow(Math.max(0.0001, sin(PI * t * 0.98)), 0.42);
          const ripple = sin(PI * u) * 1.1;
          const pos = outer * 0.93 + spread * 0.16;
          const run = [100, 65, 45][row] * t;
          const p = [
            side *
              (23 +
                13 * sin(PI * t * 0.91) +
                row * 1.6 +
                2.6 * sin(f * PI) -
                16 * t * t * (1 - row * 0.38) +
                ripple),
            19 - 34 * (1 - pos) * (1 - 0.76 * t) - 31 * t + row * 2 + sin(t * PI) * 5,
            -24 + 16 * f + run * (1 - 0.28 * f) + spread * 7,
          ];
          const reach = distance * t;
          const q = [
            side * (20 + reach - 13 * spread * f * t),
            10 + sin(t * PI) * 6 - 6 * f + row * 2.25 + ripple,
            -22 + f * 33 + (f * 56 - 7) * t + spread * 16 + 8 * t * t,
          ];
          let feather = row === 0 ? ink : blue || king ? accent : back;
          if (!row && (u < 0.26 || t > 0.92) && !king)
            feather = robin ? 0x977451 : blue ? 0x659bc4 : 0x5e5849;
          if (row === 1 && t > 0.69 && !robin) feather = king ? back : cream;
          if (row === 2 && (blue || king) && t > 0.79) feather = blue ? 0x1f4384 : 0x087285;
          if (kind === 'goldfinch' && row === 2) feather = ink;
          if (row === 2 && robin) feather = 0x805438;
          return [p, feather, 0.72 + 0.5 * u + 0.12 * row, q, 3, u, t];
        });
      }
    }
  return finish();
}

export function butterfly(tile, distant = false) {
  const { patch, oval, rod, finish } = sculpt(distant);
  const dark = 0x211e1c;
  oval(body, [0, 0, 3], [2.2, 2.25, 13], dark, 10, 8);
  oval(body, [0, 0, -6], [3.4, 3.22, 5], tile === 1 ? 0x253248 : 0x30251a);
  oval(body, [0, 0.7, -11], [2.48, 2.48, 2.6], dark);
  for (const side of sides) {
    if (!distant) {
      const ant = [side * 10, 8.1, -25];
      rod(body, [side, 2, -11], ant, 0.35, 0.18, dark);
      oval(body, ant, [0.52, 0.58, 1.5], 0x392816, 6, 4);
      oval(body, [side * 2, 1, -12], [0.94, 1.29, 1.36], 0x151817, 7, 5);
      for (let j = -1; j <= 1; j++) {
        const knee = [side * 5, -2, -4 + j * 5];
        rod(body, [0, 0, -4], knee, 0.45, 0.31, dark);
        rod(body, knee, [side * 7, -6.5, -5 + 8 * j], 0.28, 0.14, dark);
      }
      for (let j = 0; j < 6; j++)
        oval(body, [side * 1.91, 0.66, 1 + j * 2], [0.52, 0.69, 0.69], 0xffeacc, 5, 3);
    }
    for (const rear of [true, false]) {
      patch(17, 26, rear ? hind : fore, (u, v) => {
        const edge = 1 - 0.046 * (0.5 + 0.5 * cos(v * PI * 18)) * u ** 3;
        const a = rear ? 0.038 + 1.48 * v : -0.94 + 1.18 * v;
        const r = rear ? 39 + 8 * sin(PI * v) - 7 * v : 63 - 10 * v - 13 * v * v;
        const tail = rear && tile === 2 ? 17 * Math.exp(-(((v - 0.69) * 15) ** 2)) : 0;
        const length = (r + tail) * edge * u;
        const p = [
          side * (1.25 + cos(a) * length),
          (rear ? 0 : 1.7) + 2 * sin(v * PI) * u + 0.8 * cos(v * 57) * u * u + 3 * sin(PI * u),
          (rear ? -4 : -8) + sin(a) * length,
        ];
        if (!rear) p[0] += side * 12 * (1 - v) * u * u;
        if (!rear) p[2] += 9 * (1 - v) ** 3 * u;
        return [p, 0xffffff, 0.73 + 0.32 * u, p, tile + (rear ? 4 : 0), u, v];
      });
    }
  }
  return finish();
}

export function glowWorm() {
  const { oval, rod, patch, finish } = sculpt();
  for (const side of sides) {
    // Pair of fine wings on the same shoulder joint as the butterfly.
    patch(7, 3, fore, (u, v) => {
      const span = 15 * u;
      const width = 3.75 * sin(PI * u) ** 0.61;
      const p = [side * (2 + span), 1.6 + sin(PI * u), -6 + span * 0.62 + width * (2 * v - 1)];
      return [p, 0xb9b394, 0.7 + 0.2 * v];
    });
    rod(body, [side, 1, -10], [side * 3.6, 3, -16], 0.32, 0.12, 0x524531);
  }
  for (let i = 0; i < 11; i++) {
    const w = 2.7 + 0.94 * sin(i * 0.4);
    oval(
      i > 7 ? glow : body,
      [1.3 * sin(i * 0.5), 0.055 * (i - 6) ** 2, i * 2.47 - 12],
      [w, 1.85, 2],
      i > 7 ? 0x514a21 : 0x463327,
      8,
      4,
    );
    for (const side of sides) {
      if (i < 4) rod(body, [side * 2, 1, i * 2.47 - 12], [side * 5, -1, i * 2.47 - 14], 0.44, 0.13, 0x523625);
      else oval(body, [side * w, 0.2, i * 2.47 - 12], [0.4, 0.6, 1], 0x996b24, 5, 3);
    }
  }
  return finish();
}
