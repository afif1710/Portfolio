import { TAU } from './layout';

const brass = 0xb88a4a,
  iron = 0x362e26;
const ends = [-1, 1];

// A trailing basket with stems, folded leaves and small five-petal blooms.
export function basket(kit, x, y, z, flowers) {
  const { at, beam, drum, face, random, detail } = kit;
  at(x, y, z, 0, () => {
    drum('metal', iron, 0, -0.11, 0, 0.239, 0.2, 0.127);
    drum('metal', brass, 0, -0.02, 0, 0.246, 0.04);
    for (let i = 0; i < 3; i++)
      at(0, 0, 0, (i * TAU) / 3, () => {
        beam('metal', iron, [0, 0.73, 0], [0, 0, 0.227], 0.012);
      });
    detail(() => {
      for (let j = 0; j < 16; j++)
        at(0, 0, 0, 2.4 * j, () => {
          const length = 0.16 + random() * 0.41;
          const green = [0x51722b, 0x749431, 0x346330, 0x719641][j % 4];
          for (let k = 0; k < 8; k++) {
            const t = k / 8,
              z = 0.1 + Math.sin(t * 2.55) * 0.255,
              y = 0.169 - length * t * t;
            const side = k % 2 === 0 ? 1 : -1;
            const leaf = [side * 0.128, y - 0.065, z + 0.075];
            const start = [0, y, z],
              rib = [side * 0.058, y - 0.006, z + 0.058];
            for (const sign of ends)
              face(
                'leaves',
                green,
                [start, [side * 0.062, y + sign * 0.042, z + 0.036], leaf, rib],
                [0, 0, 1, 0, 1, 1, 0, 1],
                [0.56, 0.88, 1.17, 0.74],
              );
            if (k === 3 || (k === 6 && j % 2 === 0)) {
              const tint = flowers[(j + k) % flowers.length];
              at(0.041 * side, y + 0.013, z + 0.041, 0, () => {
                const pos = (a) => [Math.cos(a) * 0.059, Math.sin(a) * 0.059, 0.032];
                for (let i = 0; i < 5; i++) {
                  const a = (i * TAU) / 5;
                  face(
                    'leaves',
                    tint,
                    [
                      [0, 0, 0],
                      pos(a - 0.52),
                      [0.071 * Math.cos(a), 0.071 * Math.sin(a), 0.022],
                      pos(a + 0.52),
                    ],
                    [0, 0, 1, 0, 1, 1, 0, 1],
                    [0.42, 1, 1.32, 1.04],
                  );
                }
              });
            }
          }
        });
    });
  });
}

export function furnish(kit, design, solid) {
  const { at, block, beam, pillow, drum, detail, oval, shadow } = kit;
  const { style, wood, trim, fabric, accent, n } = design;
  const low = style === 'bamboo' || style === 'tea';
  const ironwork = style === 'copper' || style === 'rose';
  const frame = ironwork ? 'metal' : 'wood',
    color = ironwork ? iron : wood;
  const cafe = ['cedar', 'wisteria', 'reed'].includes(style) || ironwork;
  const height = design.seatHeight;

  // Local +Z points towards the centre of the room.
  function seat(w) {
    const full = w > 1.1,
      pads = full ? 3 : 1;
    for (let i = -1; i <= 1; i++) solid(i * (w * 0.5 - 0.253), 0, 0.35);
    kit.distant(() => {
      block('cloth', fabric, 0, height, 0, w, 0.16, 0.628);
      block('cloth', fabric, 0, height + 0.302, -0.291, w, 0.541, 0.138, 0, -0.22);
    });
    detail(() => {
      shadow(0, 0, w * 1.93, 1.61);
      block(frame, color, 0, height - 0.073, 0, w, 0.11, 0.64);
      for (const s of ends) {
        const x = s * (w * 0.5 - 0.061);
        for (const d of ends) {
          beam(frame, color, [x * 1.035, 0, d * 0.327], [x, height + 0.203, d * 0.245], 0.075, 0.074);
          block('metal', brass, x * 1.035, 0.037, d * 0.317, 0.084, 0.067, 0.084);
        }
        beam(frame, color, [x, height - 0.1, -0.26], [x, height + 0.643, -0.411], 0.069);
        block('wood', trim, x, height + 0.24, 0.02, 0.116, 0.068, 0.689);
      }
      block(frame, color, 0, height + 0.61, -0.397, w, 0.081, 0.071);
      {
        const count = Math.round(w / 0.105);
        for (let j = 0; j < count; j++)
          block(
            frame,
            color,
            ((j + 0.5) / count - 0.5) * (w - 0.128),
            height + 0.272,
            -0.335,
            0.051,
            0.62,
            0.039,
            0,
            -0.21,
          );
      }
      const step = (w - 0.18) / pads;
      for (let j = 0; j < pads; j++) {
        const x = step * (j - (pads - 1) / 2);
        pillow(fabric, x, height + 0.025, 0.045, step * 0.496, 0.089, 0.306);
        if (!cafe || full) pillow(fabric, x, height + 0.355, -0.226, step * 0.497, 0.257, 0.106, -0.22);
        if (low || style === 'ivory' || style === 'rose')
          for (let i = -3; i <= 3; i++)
            block('cloth', accent, x + i * step * 0.118, height + 0.11, 0.051, 0.014, 0.006, 0.389);
      }
      if (full) {
        for (const s of ends) {
          const x = s * (w * 0.5 - 0.369);
          pillow(s > 0 ? accent : 0xefe1ba, x, height + 0.34, -0.01, 0.214, 0.208, 0.107, -0.2, -s * 0.2);
          oval('cloth', s > 0 ? 0xf7d394 : accent, x, height + 0.34, 0.098, 0.022, 0.023, 0.012);
        }
      }
    });
  }
  function table(size, high) {
    solid(0, 0, size * 0.95);
    kit.distant(() => {
      block('wood', trim, 0, high - 0.04, 0, size * 1.8, 0.092, size * 1.8);
      block('metal', iron, 0, high / 2, 0, 0.094, high, 0.094);
    });
    detail(() => {
      shadow(0, 0, size * 3.4, size * 3.4);
      drum('metal', iron, 0, 0.038, 0, size * 0.46, 0.062, size * 0.69);
      drum('metal', iron, 0, high * 0.51, 0, 0.054, high - 0.04, 0.086);
      drum('metal', brass, 0, 0.142, 0, 0.087, 0.052);
      drum('wood', trim, 0, high - 0.049, 0, size, 0.088, size * 0.964, 30);
      drum('metal', brass, 0, high - 0.046, 0, size + 0.005, 0.018, size + 0.005, 30);
      // Glazed vase and a small sprig on each table.
      oval('cloth', accent, 0, high + 0.107, 0, 0.094, 0.113, 0.094);
      drum('cloth', accent, 0, high + 0.205, 0, 0.055, 0.108, 0.043);
      for (let i = 0; i < 5; i++)
        at(0, high, 0, i * 2.4, () => {
          const y = 0.4 + 0.057 * Math.sin(i * 4),
            z = 0.095 + 0.044 * Math.cos(i);
          beam('leaves', 0x345724, [0, 0.2, 0], [0, y, z], 0.008);
          oval('leaves', 0x527238, 0.04, 0.33, z * 0.65, 0.031, 0.07, 0.014, 0, 0.48, -0.8);
          for (let k = 0; k < 5; k++) {
            const a = (TAU * k) / 5,
              tint = i % 2 ? 0xffecd9 : 0xe28a7d;
            const rim = (angle, r, h) => [
              r * Math.sin(angle),
              y + h - r * 0.4 * Math.cos(angle),
              z + r * Math.cos(angle),
            ];
            kit.face(
              'leaves',
              tint,
              [
                rim(0, 0, -0.024),
                rim(a - 0.68, 0.043, 0.034),
                rim(a, 0.052, 0.042),
                rim(a + 0.68, 0.043, 0.034),
              ],
              [0, 0, 1, 0, 1, 1, 0, 1],
              [0.63, 0.8, 1.21, 0.99],
            );
          }
          oval('leaves', 0xe3a44a, 0, y + 0.024, z, 0.016, 0.016, 0.016);
        });
      for (const side of ends) {
        const x = side * size * 0.59;
        drum('cloth', 0xf0e5cf, x, high + 0.012, 0.103, 0.095, 0.016, 0.081);
        drum('cloth', 0xfff1db, x, high + 0.058, 0.103, 0.058, 0.08, 0.041);
        drum('wood', 0x512f1e, x, high + 0.099, 0.103, 0.051, 0.003);
        oval('cloth', 0xefdfcf, x + 0.055 * side, high + 0.061, 0.103, 0.025, 0.02, 0.01);
      }
    });
  }
  const nearWall = design.bench;
  if (cafe) {
    for (const side of ends) {
      at(side * (nearWall - 0.61), 0, style === 'rose' ? 0.24 : -0.25, (-side * Math.PI) / 2, () => {
        table(0.535, 0.761);
        for (const s of ends) at(s * 0.96, 0, -0.19, -s * 1.18, () => seat(0.762));
      });
    }
    at(0, 0, -nearWall, 0, () => seat(n >= 10 ? 1.61 : 2.22));
  } else {
    at(0, 0, -nearWall, 0, () => seat(style === 'pine' ? 2.94 : 2.13));
    const theta = (Math.round(n * 0.25) * TAU) / n;
    for (const side of ends)
      at(0, 0, 0, side * theta, () => {
        at(0, 0, nearWall, Math.PI, () => seat(style === 'trellis' || style === 'bamboo' ? 2.31 : 1.87));
      });
    if (n === 4) {
      for (const side of ends) at(side * 1.76, 0, -1.67, 0, () => table(0.384, height + 0.137));
    } else {
      for (const side of ends) at(side * 1.12, 0, -1.74, 0, () => table(0.422, height + 0.137));
    }
  }
}
