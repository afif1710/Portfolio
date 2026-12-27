// Optional offline artwork generator. Run with Node 22+ and @napi-rs/canvas
// available to the tools directory. No canvas painting runs in the garden.
const { createCanvas } = require('@napi-rs/canvas');
const { writeFileSync } = require('node:fs');
const { resolve } = require('node:path');
const {
  layout,
  docks,
  gazebos,
  trails,
  stops,
  shoreline,
  shoreDistance,
  ringPoint,
  entrance,
  TAU,
} = require('../src/garden/layout.js');
const out = resolve(__dirname, '../public/garden/');
let seed = 91846;
const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
const rand = (l, h) => l + (h - l) * rng();
const one = (a) => a[Math.floor(rng() * a.length)];
const W = 4000,
  H = 3000;
const sheet = createCanvas(W, H),
  c = sheet.getContext('2d');
c.translate(W / 2, H / 2);
c.scale(5, 5);
c.lineJoin = c.lineCap = 'round';
function ellipse(x, y, r, h, fill, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, r, h, angle, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}
function stroke(pts, fill, w) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.lineWidth = w;
  c.strokeStyle = fill;
  c.stroke();
}
function path(nodes) {
  c.beginPath();
  nodes.forEach(({ x, z }, i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
  c.closePath();
}
function patch(x, y, r, h, fill, n = 12, irregularity = 0.18) {
  c.beginPath();
  for (let j = 0; j < n; j++) {
    const a = (TAU * j) / n,
      d = 1 + rand(-irregularity, irregularity);
    c.lineTo(x + Math.cos(a) * r * d, y + Math.sin(a) * h * d);
  }
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}
function scatter(count, x, y, r, h, brush) {
  for (let j = 0; j < count; j++) {
    const a = rng() * TAU,
      t = Math.sqrt(rng());
    brush(x + t * Math.cos(a) * r, y + t * Math.sin(a) * h, t);
  }
}
function wash(x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  ellipse(x, y, r, r, g);
}
// Watercolour ground, with brighter meadows and a wooded perimeter.
c.fillStyle = '#dce3bd';
c.fillRect(-400, -300, 800, 600);
for (let i = 0; i < 16; i++) ellipse(0, 0, 396 - i * 7, 297 - i * 5, '#97ba6528');
for (let i = 0; i < 2000; i++)
  wash(
    rand(-385, 385),
    rand(-288, 288),
    rand(8, 49),
    one(['#729b6234', '#fdf0ae67', '#f5efb755', '#699a5538']),
  );
for (let i = 0; i < 4500; i++)
  patch(
    rand(-375, 375),
    rand(-289, 289),
    rand(2, 13),
    rand(2, 11),
    one(['#50752309', '#fffdd81a', '#fbf6aa12']),
    16,
    0.34,
  );
for (let i = 0; i < 18000; i++) {
  const x = rand(-355, 355),
    z = rand(-248, 248);
  stroke(
    [
      [x - 0.38, z],
      [x - 0.65, z - 0.55],
      [x, z],
      [x + 0.28, z - 0.94],
    ],
    one(['#72914f55', '#ffffdb80', '#fbf9c970']),
    0.15,
  );
}
const palettes = {
  oak: ['#345f42', '#487c47', '#70a256', '#96ba60', '#ccdb83'],
  maple: ['#854731', '#b26131', '#de8940', '#f3b34d', '#fddd84'],
  pine: ['#1f5040', '#26644d', '#438462', '#71a475', '#a3c789'],
  birch: ['#5a7944', '#769745', '#95b555', '#b7cb69', '#e0e78c'],
  willow: ['#476f4e', '#5c894a', '#83ae64', '#accf72', '#deea94'],
  wood: ['#285845', '#34734d', '#55965a', '#76a863', '#b5ce73'],
  blossom: ['#9c6c55', '#c48571', '#e6a3a1', '#f9c0bb', '#ffead7'],
};
function tree(x, y, r, type) {
  const colors = palettes[type] || one([palettes.wood, palettes.oak, palettes.birch]);
  ellipse(x + r * 0.28, y + r * 0.42, r * 1.1, r * 0.92, '#1c492c30', -0.2);
  patch(x, y, r * 0.89, r * 0.85, colors[0], 19, 0.12);
  const lobes = Array.from({ length: 17 }, (_, i) => {
    const a = i * 2.4,
      t = Math.sqrt(i / 18) * 0.73;
    return [Math.cos(a) * t, Math.sin(a) * t, rand(0.18, 0.4)];
  });
  lobes.sort((a, b) => b[1] - a[1]);
  for (const [u, v, s] of lobes) {
    const lx = x + r * u,
      ly = y + r * v,
      sz = r * s;
    const n = Math.max(0, Math.min(2, Math.floor(1.6 - u * 0.9 - v * 1.7 + rng() * 0.6)));
    patch(lx, ly, sz, sz * 0.91, colors[n], 10);
    patch(lx - sz * 0.13, ly - sz * 0.24, sz * 0.89, sz * 0.67, colors[n + 1], 10, 0.25);
    if (r > 3)
      scatter(4, lx - sz * 0.22, ly - sz * 0.46, sz * 0.57, sz * 0.5, (a, b) =>
        ellipse(a, b, sz * 0.25, sz * 0.16, colors[n + 2], rand(-0.6, 0.6)),
      );
  }
}
const canopy = [];
function plant(x, y, r, kind) {
  if (shoreDistance(x, y) < r * 0.6 || layout.pathDistance(x, y, true) < r * 0.55) return;
  canopy.push([x, y, r, kind]);
}
for (let i = 0; i < 1200; i++) {
  const angle = rng() * TAU,
    d = rand(0.87, 1.03);
  plant(
    Math.cos(angle) * 355 * d,
    Math.sin(angle) * 263 * d,
    rand(3.8, 11),
    one(['wood', 'wood', 'pine', 'oak', 'birch']),
  );
}
for (const g of layout.groves)
  scatter(Math.round(g.r * 0.91), g.x, g.z, g.r, g.r, (x, y) => {
    const r = rand(0.13, 0.35) * g.r;
    plant(x, y, r, g.kind === 'orchard' && rng() < 0.45 ? 'blossom' : rng() < 0.62 ? g.kind : 'wood');
  });
for (let i = 0; i < 117; i++) {
  const p = ringPoint(0, (i * 32) / 117),
    k = rand(1.16, 1.55);
  plant(p.x * k, p.z * k, rand(2.9, 7.4), one(['oak', 'wood', 'willow', 'birch', 'blossom']));
}
for (let i = 0; i < 175; i++)
  plant(rand(-312, 312), rand(-228, 228), rand(2.6, 6.5), one(['oak', 'wood', 'birch']));
canopy.sort((a, b) => a[1] - b[1]).forEach((args) => tree(...args));
const blooms = {
  rose: ['#b43b51', '#e6676f', '#ffb69c'],
  hibiscus: ['#a83339', '#db4942', '#ff9375'],
  tropical: ['#da7137', '#ffab41', '#fff39d'],
  lavender: ['#6e5197', '#a489d4', '#dfcafa'],
  iris: ['#5b57a6', '#868fe4', '#d9d6ff'],
  orchard: ['#cb766f', '#f4acac', '#fff1d7'],
  shade: ['#e5ad42', '#f3e489', '#ffffd7'],
  meadow: ['#dd9546', '#ffd45b', '#ffffc7'],
};
for (const b of layout.beds) {
  const color = blooms[b.kind] || blooms.shade;
  scatter(24, b.x, b.z, b.r * 1.18, b.r * 0.82, (x, z) => {
    const r = rand(0.7, 1.96);
    patch(x, z, r, r * 0.88, one(['#507c3a', '#789637', '#94b148']), 9);
    scatter(9, x, z, r * 0.95, r * 0.86, (a, b) =>
      ellipse(a, b, rand(0.22, 0.61), rand(0.24, 0.56), one(color)),
    );
  });
}
// Timber docks and dappled shallows follow the actual pond outline.
path(shoreline);
c.strokeStyle = '#657f457d';
c.lineWidth = 3.2;
c.stroke();
c.strokeStyle = '#f9eaca';
c.lineWidth = 1.15;
c.stroke();
c.save();
c.clip();
const lake = c.createLinearGradient(-50, -66, 30, 70);
lake.addColorStop(0, '#72c7bb');
lake.addColorStop(0.46, '#3da7ad');
lake.addColorStop(1, '#278899');
c.fillStyle = lake;
c.fillRect(-120, -100, 240, 200);
for (let i = 0; i < 120; i++)
  wash(rand(-100, 100), rand(-72, 72), rand(4, 24), one(['#15677f1c', '#8fede532']));
for (const [w, color] of [
  [25, '#61e1cf29'],
  [13, '#9ee7c653'],
  [6, '#c0f8cd55'],
  [3, '#3869434a'],
]) {
  path(shoreline);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
for (let j = 0; j < 900; j++) {
  const x = rand(-100, 100),
    z = rand(-70, 70),
    w = rand(0.45, 3.6);
  stroke(
    [
      [x, z],
      [x + w * 0.36, z - 0.18],
      [x + w, z],
    ],
    one(['#ebfff969', '#d7fffb64', '#07597828']),
    rand(0.08, 0.33),
  );
}
for (let i = 0; i < 21; i++) {
  const p = shoreline[i * 7 + 3];
  scatter(19, p.x * 0.885, p.z * 0.885, 6.4, 4, (x, z) => {
    ellipse(x, z + 0.25, 0.84, 0.54, '#19686396');
    ellipse(x, z, 0.84, 0.47, one(['#619953', '#aac662', '#8fb55a', '#7fad59']));
    if (rng() < 0.15) ellipse(x, z - 0.3, 0.53, 0.41, '#ffe0da');
  });
}
c.restore();
const paths = layout.paths.map((p) => ({ line: p.line.map((q) => [q.x, q.z]), w: p.width }));
for (const g of gazebos)
  paths.push({
    line: [
      [g.x, g.z],
      [g.center.x, g.center.z],
    ],
    w: 2.4,
  });
for (const t of trails)
  paths.push({
    line: [
      [t.anchor.x, t.anchor.z],
      [t.center.x, t.center.z],
    ],
    w: 3,
  });
for (const [add, color] of [
  [2.5, '#81773738'],
  [1.05, '#ba9a62'],
  [0.46, '#f4dbac'],
  [-0.38, '#fff3d3'],
]) {
  for (const p of paths) stroke(p.line, color, p.w + add);
}
for (const p of paths)
  for (const [x, z] of p.line)
    scatter(5, x, z, p.w * 0.46, p.w * 0.46, (x, y) => ellipse(x, y, 0.17, 0.12, '#b3965d7a'));
for (const [i, d] of docks.entries()) {
  c.save();
  c.translate(d.shoreX, d.shoreZ);
  c.rotate((-i * Math.PI) / 2);
  c.fillStyle = '#744628';
  c.fillRect(-1.55, -7.9, 3.1, 11.4);
  c.fillRect(-3.6, -8.4, 7.2, 2.7);
  for (let j = 0; j < 17; j++) {
    const w = j < 4 ? 3.3 : 1.3;
    c.fillStyle = one(['#d79d5c', '#cea06e', '#eabb77']);
    c.fillRect(-w, -8.1 + j * 0.66, w * 2, 0.54);
  }
  c.restore();
}
function pavilion(x, z, r, n, special) {
  ellipse(x + r * 0.27, z + r * 0.33, r * 1.12, r, '#36542655');
  const pts = Array.from({ length: n + 1 }, (_, i) => [
    x + r * Math.cos((TAU * (i + 0.5)) / n),
    z + r * Math.sin((TAU * (i + 0.5)) / n),
  ]);
  for (let i = 0; i < n; i++) {
    c.beginPath();
    c.moveTo(...pts[i]);
    c.lineTo(x, z);
    c.lineTo(...pts[i + 1]);
    c.closePath();
    const hue = special ? 161 : 23;
    const light = 44 - 17 * Math.sin((TAU * (i + 1)) / n + 0.55);
    c.fillStyle = 'hsl(' + hue + ',44%,' + light + '%)';
    c.fill();
    c.lineWidth = 0.26;
    c.strokeStyle = '#ffe3a2';
    c.stroke();
  }
  ellipse(x, z, r * 0.16, r * 0.16, '#f0cb83');
}
for (const g of gazebos)
  pavilion(g.center.x, g.center.z, g.radius + 1.07, 8, ['slate', 'ivory', 'tea', 'bamboo'].includes(g.style));
for (const t of trails) {
  const { x, z } = t.center;
  if (t.id === 'library') {
    c.save();
    c.translate(x, z);
    c.rotate(t.yaw);
    c.fillStyle = '#32482267';
    c.fillRect(-8, -10, 19, 26);
    c.fillStyle = '#264d44';
    c.fillRect(-9, -12, 18, 24);
    for (let i = 0; i < 2; i++) {
      c.fillStyle = i ? '#8a5637' : '#cd8551';
      c.fillRect(-8 + i * 8, -11, 8, 22);
    }
    stroke(
      [
        [0, -11],
        [0, 11],
      ],
      '#f1c291',
      0.7,
    );
    for (let i = 0; i < 4; i++)
      for (const x of [-5.2, 5.2]) {
        c.fillStyle = '#bcdbcf';
        c.fillRect(x - 1.3, i * 4.8 - 8.9, 2.6, 3.4);
      }
    c.restore();
  } else if (t.id === 'falls') {
    ellipse(x, z, 11, 7, '#5cb4b1');
    stroke(
      [
        [x - 12, z + 1],
        [x + 12, z - 2],
      ],
      '#976033',
      3,
    );
  } else if (t.id === 'court') {
    for (let i = 0; i < 5; i++) ellipse(x, z, 10 - 2 * i, 10 - 2 * i, i % 2 ? '#ffedbb' : '#40754d');
  } else if (t.id === 'balloon') {
    ellipse(x, z, 8, 8, '#decc84');
    pavilion(x, z, 5.8, 12, false);
  }
}
for (const t of stops) pavilion(t.deskX, t.deskZ, 2.8, 4, true);
for (const d of [-1, 1]) pavilion(entrance.x + d * 3.7, 116, 1.3, 4, true);
for (let i = 0; i < 30; i++) {
  const d = i % 2 ? 1 : -1;
  tree(d * rand(5.3, 11), 99 + Math.floor(i / 2) * 2.81, rand(1.5, 3.8), i % 5 ? 'oak' : 'blossom');
}
// Gentle granulation. Fade the outer woodland into the surrounding paper.
const pixels = c.getImageData(0, 0, W, H),
  a = pixels.data;
for (let y = 0; y < H; y++)
  for (let x = 0; x < W; x++) {
    const id = 4 * (y * W + x),
      grain = rand(-7, 7),
      r = Math.sqrt(((x - 2000) / 2000) ** 2 + ((y - 1500) / 1500) ** 2);
    const fade = Math.min(1, Math.max(0, (r - 0.885) / 0.115));
    for (let j = 0; j < 3; j++)
      a[id + j] = Math.round(a[id + j] * (1 - fade) + [225, 231, 202][j] * fade + grain * (1 - fade));
  }
c.resetTransform();
c.putImageData(pixels, 0, 0);
writeFileSync(resolve(out, 'garden-map.webp'), sheet.toBuffer('image/webp', 81));
for (const [file, width] of [
  ['garden-compact.webp', 2160],
  ['garden-mini.webp', 1120],
]) {
  const small = createCanvas(width, width * 0.75);
  const ctx = small.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, 0, 0, small.width, small.height);
  writeFileSync(resolve(out, file), small.toBuffer('image/webp', 82));
}
