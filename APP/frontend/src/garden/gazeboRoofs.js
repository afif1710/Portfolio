import { TAU } from './layout';

const brass = 0xba8743,
  bronze = 0x4b3727;
const ends = [-1, 1];

// Profiles use an apothem rather than the distance to a corner. This lets
// the roof, posts and polygonal lantern above it share the same hip lines.
export function roof(kit, design) {
  const { at, beam, block, drum, face, detail, oval } = kit;
  const { n, radius, wood, trim, tiles, style, rise, top } = design;
  const half = Math.PI / n,
    span = Math.tan(half);
  const curve = style === 'bamboo' || style === 'tea';
  const dome = style === 'copper' || style === 'wisteria';
  const seam = dome || ['ivory', 'trellis', 'slate', 'lantern'].includes(style);
  const eave = 3.28;
  const edge = radius + (curve ? 0.78 : 0.53);
  const cap = style === 'lantern' ? 0.39 * edge : top ? 0.18 * edge : 0.085;
  const ridge = eave + rise;
  const lining = style === 'ivory' || style === 'rose' ? 0xe0cfb4 : 0x9f643b;
  const rib = seam ? tiles : trim;
  const metal = seam ? 'metal' : 'roof';

  function hip(from, to, y, h, upper = false) {
    const steps = upper ? 3 : dome ? 10 : 6;
    const divisions = curve ? 6 : seam ? 4 : 2;
    function point(t, f) {
      const r = from + (to - from) * t;
      const high = dome
        ? Math.sqrt(1 - (1 - t) ** 2)
        : curve
          ? t ** 1.85
          : style === 'ivory'
            ? t * t * (2.5 - 1.5 * t)
            : t * (0.74 + 0.26 * t);
      const curl = curve ? Math.abs(f) ** 2.7 * (1 - t) ** 2 * (upper ? 0.23 : 0.48) : 0;
      return [r * span * f, y + h * high + curl, r];
    }
    const shift = ([x, y, z], delta) => [x, y + delta, z];
    for (let i = 0; i < n; i++)
      at(0, 0, 0, (i * TAU) / n, () => {
        for (let j = 0; j < divisions; j++) {
          const a = (2 * j) / divisions - 1,
            b = (2 * (j + 1)) / divisions - 1;
          const lo = point(0, a),
            hi = point(0, b);
          beam('wood', trim, shift(lo, -0.11), shift(hi, -0.11), 0.19, 0.14);
          beam('metal', rib, lo, hi, 0.045, 0.18);
          for (let k = 0; k < steps; k++) {
            // Space rings by angle on the dome for a round spring at the eaves.
            const ring = (k) => (dome ? 1 - Math.cos((0.5 * Math.PI * k) / steps) : k / steps);
            const start = ring(k),
              end = ring(k + 1);
            const quad = [point(start, a), point(start, b), point(end, b), point(end, a)];
            const uv = quad.flatMap(([x, py, z]) => [x / 3.4, (py - y) * 0.38 + (from - z) * 0.49]);
            const light = 1 - 0.14 * start;
            face(metal, tiles, quad, uv, [light, light, light - 0.05, light - 0.05]);
            face(
              'cloth',
              lining,
              quad.map((p) => shift(p, -0.115)),
              uv,
              [0.76, 0.76, 0.6, 0.6],
            );
            if (j === 0 || seam || (curve && j % 2 === 0)) {
              const w = j === 0 ? 0.109 : 0.026;
              const seamLine = () => beam('metal', rib, shift(quad[0], 0.012), shift(quad[3], 0.012), w, w);
              if (j === 0) seamLine();
              else detail(seamLine);
            }
            if (!upper)
              detail(() => {
                const thick = j === 0 ? 0.14 : 0.076;
                beam('wood', wood, shift(quad[0], -0.14), shift(quad[3], -0.14), thick, thick);
              });
          }
        }
        if (curve) {
          const [x, y, z] = point(0, -1);
          beam('wood', trim, [x, -0.11 + y, z], [x * 1.048, y + 0.09, z * 1.048], 0.124, 0.13);
          oval('metal', brass, x * 1.048, y + 0.11, z * 1.048, 0.071, 0.068, 0.071);
        }
      });
  }
  function gable() {
    const extent = radius + 0.56;
    for (const s of ends) {
      const points = [
        [0, ridge, -extent],
        [0, ridge, extent],
        [s * extent, eave, extent],
        [s * extent, eave, -extent],
      ];
      const uv = [-1.2, 2.13, 1.2, 2.13, 1.2, 0, -1.2, 0];
      face('roof', tiles, points, uv);
      face(
        'cloth',
        lining,
        points.map(([x, y, z]) => [x, y - 0.095, z]),
        uv,
      );
      for (let i = -5; i <= 5; i++) {
        const z = (i * extent) / 5;
        beam('wood', wood, [0, ridge - 0.135, z], [s * extent, eave - 0.135, z], 0.18, 0.18);
      }
      block('wood', trim, s * extent, eave - 0.12, 0, 0.115, 0.24, extent * 2);
      at(0, 0, s * radius, s < 0 ? Math.PI : 0, () => {
        block('wood', wood, 0, 3.1, 0, radius * 2, 0.24, 0.23);
        block('wood', wood, 0, 3.1 + (rise - 0.1) * 0.5, 0, 0.225, rise, 0.195);
        for (const sign of ends) {
          beam('wood', trim, [0, ridge - 0.13, 0.57], [sign * extent, eave - 0.13, 0.57], 0.21, 0.19);
          beam('wood', wood, [0, 3.16, 0], [sign * 1.84, ridge - 1.22, 0], 0.156, 0.156);
          block('wood', wood, sign * 1.84, (ridge - 1.22 + 3.1) / 2, 0, 0.154, ridge - 4.32, 0.15);
        }
        block('metal', bronze, 0, 3.17, 0.117, 0.325, 0.38, 0.021);
        for (const sign of ends) oval('metal', brass, sign * 0.09, 3.17, 0.135, 0.026, 0.026, 0.019);
      });
    }
    block('metal', bronze, 0, ridge, 0, 0.22, 0.135, extent * 2 + 0.14);
  }
  if (style === 'pine') {
    gable();
    return;
  }
  if (style === 'woodland') {
    // Exposed collar ties under a steep split-pitch roof.
    hip(edge, edge * 0.67, eave, rise * 0.72);
    hip(edge * 0.71, cap, eave + rise * 0.72, rise * 0.28);
  } else {
    hip(edge, cap, eave, rise);
  }
  if (style === 'reed') {
    // Irregular overlapping ends of the thatch, kept off the walkway.
    detail(() => {
      for (let i = 0; i < n; i++)
        at(0, 0, 0, (TAU * i) / n, () => {
          for (let k = 0; k < 61; k++) {
            const x = (k / 30 - 1) * edge * span;
            const end = [x, eave - 0.13 - kit.random() * 0.174, edge + 0.132];
            beam(
              'wood',
              k % 3 ? 0xd3ab64 : 0x997036,
              [x * 0.976, eave + 0.11, edge - 0.1],
              end,
              0.053,
              0.068,
            );
          }
        });
    });
  }
  let tip = ridge;
  if (top) {
    const high = style === 'lantern' ? 0.648 : curve ? 0.34 : 0.47;
    const rim = cap / Math.cos(half);
    at(0, ridge, 0, half, () => {
      drum('wood', trim, 0, -0.06, 0, rim + 0.09, 0.2, rim + 0.09, n);
      drum('wood', bronze, 0, high * 0.5, 0, rim, high, rim, n);
      drum('wood', wood, 0, high - 0.046, 0, rim + 0.08, 0.13, rim + 0.08, n);
    });
    for (let i = 0; i < n; i++)
      at(0, ridge, 0, (i * TAU) / n, () => {
        const w = cap * span;
        if (style === 'lantern') {
          block('lamp', 0xffce91, 0, high * 0.5, cap + 0.01, 2 * w, high - 0.124, 0.035);
          for (let j = -4; j <= 4; j++)
            block('wood', wood, j * w * 0.236, high * 0.5, cap + 0.052, 0.058, high, 0.062);
          return;
        }
        for (let j = -1; j < 2; j++)
          block('wood', trim, w * j * 0.66, high * 0.5, cap + 0.024, 0.052, high, 0.062);
        for (let j = 0; j < 4; j++)
          block('wood', wood, 0, 0.09 + j * 0.082, cap, w * 2, 0.03, 0.065, 0, 0.25);
      });
    hip(cap + (curve || style === 'lantern' ? 0.65 : 0.35), 0.06, ridge + high, curve ? 0.61 : 0.55, true);
    tip += high + (curve ? 0.61 : 0.55);
  }
  drum('metal', rib, 0, tip, 0, 0.09, 0.15, 0.19, n);
  drum('metal', brass, 0, tip + 0.17, 0, 0.019, 0.34, 0.073);
  oval('metal', brass, 0, tip + 0.19, 0, 0.092, 0.105, 0.092);
}
