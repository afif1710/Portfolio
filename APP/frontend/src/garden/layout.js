// Every rendering, map and navigation coordinate is expressed in metres.
export const TAU = Math.PI * 2;
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const heading = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
export const bearing = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
export const entrance = { id: 'home', title: 'Entrance', x: 0, z: 125, yaw: 0, kind: 'landmark' };
export const perimeter = { x: 360, z: 265 };

function waterRadius(a) {
  return 1 + 0.084 * Math.sin(3 * a + 0.4) + 0.051 * Math.cos(5 * a + 0.9) + 0.026 * Math.sin(8 * a);
}
export function shoreDistance(x, z) {
  return (Math.hypot(x / 90, z / 65) - waterRadius(Math.atan2(x / 90, z / 65))) * 74;
}
function shoreAt(a) {
  const r = waterRadius(a);
  return { x: 90 * Math.sin(a) * r, z: 65 * Math.cos(a) * r };
}
export const shoreline = Array.from({ length: 160 }, (_, i) => shoreAt((i / 160) * TAU));
const smooth = (t) => t * t * (3 - 2 * t);
function naturalHeight(x, z) {
  const d = shoreDistance(x, z);
  if (d < 0) return Math.max(-3.1, 0.27 * d);
  const rolls =
    1.2 * Math.sin(x * 0.041 + z * 0.016) +
    0.68 * Math.cos(z * 0.06 - x * 0.013) +
    0.65 * Math.sin(x * 0.014 + z * 0.032);
  const rim = Math.min(0.38, Math.max(0, Math.hypot(x / 355, z / 263) - 0.75));
  const meadow = 1.25 + 0.012 * d + rolls * smooth(clamp((d - 22) / 70, 0, 1)) + rim * rim * 76;
  return meadow * (1 - Math.exp(-d * 0.17));
}
export function ringPoint(ring, i) {
  const a = (i * TAU) / 32;
  const factor = 1 + [0.048, 0.079, 0.066][ring] * Math.sin(a * 3) + 0.035 * Math.sin(a * 7);
  return { x: Math.sin(a) * [118, 186, 302][ring] * factor, z: Math.cos(a) * [92, 151, 214][ring] * factor };
}
const rings = [0, 1, 2].map((r) => Array.from({ length: 32 }, (_, i) => ringPoint(r, i)));
const nodes = [],
  paths = [];
function node(p) {
  const point = { ...p, index: nodes.length, links: [] };
  nodes.push(point);
  return point;
}
function path(points, width, type) {
  const line = points.map((p) => (p.index === undefined ? node(p) : p));
  for (let j = 1; j < line.length; j++) {
    const a = line[j - 1],
      b = line[j];
    a.links.push(b.index);
    b.links.push(a.index);
  }
  paths.push({ line, width, type });
  return line;
}
const loops = rings.map((coords, ring) => {
  const line = Array.from({ length: 256 }, (_, i) => node(ringPoint(ring, i / 8)));
  path([...line, line[0]], ring === 0 ? 4.8 : 3.7, ring === 0 ? 'brick' : 'gravel');
  return line;
});
const loopNode = (ring, i) => loops[ring][(i * 8) % 256];
for (let spoke = 0; spoke < 32; spoke += 4) {
  for (let ring = 0; ring < 2; ring++) {
    const start = loopNode(ring, spoke),
      end = loopNode(ring + 1, spoke);
    const angle = (spoke / 32) * TAU;
    const line = [start];
    for (let j = 1; j < 18; j++) {
      const t = j / 18,
        offset = spoke === 0 && ring === 0 ? 0 : Math.sin(t * TAU) * 6;
      line.push({
        x: start.x + (end.x - start.x) * t + Math.cos(angle) * offset,
        z: start.z + (end.z - start.z) * t - Math.sin(angle) * offset,
      });
    }
    path([...line, end], spoke === 0 ? 4.8 : 3.5, spoke === 0 ? 'brick' : 'gravel');
  }
}
const anchors = [
  ['about', 'About me', 31],
  ['cv', 'CV', 2.5],
  ['skills', 'Skills', 27],
  ['experience', 'Experience', 4.5],
  ['contact', 'Contact', 1],
  ['typehue', 'TypeHue', 29],
  ['algosort', 'AlgoSort', 25],
  ['billdesk', 'BillDesk', 21],
  ['calchub', 'CalcHub', 15],
  ['prompt-to-layout', 'Prompt to Layout', 11],
  ['craftedweb', 'CraftedWeb Studio', 7],
];
export const stops = anchors.map(([id, title, i]) => {
  const p = loopNode(0, i),
    a = (TAU * i) / 32;
  const nx = Math.sin(a),
    nz = Math.cos(a);
  return {
    id,
    title,
    x: p.x,
    z: p.z,
    yaw: Math.atan2(nx, -nz),
    kind: 'work',
    deskX: p.x + nx * 5.5,
    deskZ: p.z + nz * 5.5,
  };
});
export const docks = ['Lily landing', 'Willow landing', 'Reed landing', 'Orchard landing'].map((title, k) => {
  const i = k * 8,
    a = (i * TAU) / 32;
  const { x, z } = shoreAt(a);
  const nx = Math.sin(a),
    nz = Math.cos(a);
  const approach = { x: x + nx * 5, z: z + nz * 5 };
  const start = loopNode(0, i);
  path([start, approach], 3, 'gravel');
  return {
    id: 'dock-' + k,
    title,
    kind: 'dock',
    ...approach,
    yaw: -a,
    shoreX: x,
    shoreZ: z,
    boatX: x - 6 * nx + 2.5 * nz,
    boatZ: z - 6 * nz - 2.5 * nx,
    boatYaw: -a,
  };
});
const places = [
  ['rose', 'Rose terraces', 1, 30],
  ['orchard', 'Fruit orchard', 2, 27],
  ['meadow', 'Wildflower meadow', 2, 23],
  ['birch', 'Birch walk', 1, 21],
  ['wood', 'Fern woodland', 2, 18],
  ['glass', 'Glasshouse', 1, 15],
  ['pine', 'Pine trail', 2, 12],
  ['lavender', 'Lavender fields', 1, 9],
  ['bamboo', 'Bamboo walk', 2, 6],
  ['tropical', 'Palm court', 1, 3],
  ['maple', 'Maple grove', 2, 1],
  ['iris', 'Iris beds', 1, 26],
];
export const sights = places.map(([id, title, ring, i]) => {
  const p = loopNode(ring, i);
  return { id, title, x: p.x, z: p.z, kind: 'garden', yaw: heading(p, loopNode(ring, i + 1)) };
});
// Existing path nodes make reliable arrival points even when cycling or
// returning from a boat. Positive local Z faces out towards that path.
export const gazebos = [
  ['cedar', 'Cedar gazebo', 1, 4, 21.92, 145.92, 3.58],
  ['ivory', 'Ivory gazebo', 6, 9, 167.94, 139.55, 3.74],
  ['bamboo', 'Bamboo gazebo', 8, 8, 215.57, -13.05, 3.04],
  ['copper', 'Copper gazebo', 9, 10, 116.86, -77.7, 4.04],
  ['pine', 'Pine gazebo', 2, 123, 40.17, -211.64, 3.14],
  ['tea', 'Tea gazebo', 13, 9, -93.99, -87.12, 3.55],
  ['trellis', 'Trellis gazebo', 15, 11, -171.97, -14.5, 3.12],
  ['rose', 'Rose gazebo', 18, 12, -188.89, 116.96, 3.51],
  ['woodland', 'Woodland gazebo', 16, 9, -273.1, 11.03, 3.12],
  ['wisteria', 'Wisteria gazebo', 17, 4, -76.8, 85.94, 3.75],
  ['reed', 'Reed gazebo', 0, 46, 123.83, 46.62, 3.84],
  ['slate', 'Slate gazebo', 11, 9, 12.29, -113.81, 3.72],
  ['lantern', 'Lantern gazebo', 10, 13, 195.31, -148.81, 3.32],
].map(([style, title, path, i, x, z, radius]) => {
  const { line, width } = paths[path],
    p = line[i];
  const center = { x, z, y: naturalHeight(x, z) };
  const yaw = heading(p, center);
  return {
    id: 'gazebo-' + style,
    kind: 'gazebo',
    radius,
    bench: radius - 0.58,
    seatHeight: style === 'bamboo' || style === 'tea' ? 0.3 : 0.4,
    style,
    title,
    x: p.x,
    z: p.z,
    yaw,
    center,
    length: distance(p, center),
    pathWidth: width,
    sin: Math.sin(yaw),
    cos: Math.cos(yaw),
  };
});

// Align each clearing with an existing loop node. Local -Z leads in
// from the path and local +X is to the right of an arriving visitor.
function clearing(id, title, ring, index, depth, entry, radius, caption) {
  const anchor = loopNode(ring, index);
  const angle = (index * TAU) / 32 + (ring ? 0 : Math.PI);
  const sin = Math.sin(angle),
    cos = -Math.cos(angle);
  const yaw = Math.atan2(sin, cos);
  const world = (x, z) => ({
    x: anchor.x + sin * (depth - z) + cos * x,
    z: anchor.z - cos * (depth - z) + sin * x,
  });
  const center = world(0, 0);
  const base = naturalHeight(center.x, center.z);
  const local = (x, z) => ({
    x: (x - center.x) * cos + (z - center.z) * sin,
    z: (z - center.z) * cos - (x - center.x) * sin,
  });
  return {
    id,
    title,
    kind: 'trail',
    yaw,
    ...world(0, entry),
    anchor,
    center,
    base,
    world,
    local,
    depth,
    radius,
    caption,
  };
}
export const falls = clearing(
  'falls',
  'Waterfall bridge',
  1,
  18,
  21,
  10.4,
  14,
  'Cross the timber footbridge',
);
export const court = clearing('court', 'Secret garden', 1, 6, 17, 13.6, 10, 'Walk through the hanging vines');
export const launchField = clearing(
  'balloon',
  'Balloon ride',
  1,
  2,
  16,
  8.15,
  11,
  'Board for a view above the pond',
);
export const chimes = clearing(
  'stones',
  'Musical stones',
  0,
  30,
  16,
  5.85,
  6,
  'Walk or cycle over the brass leaves',
);
export const library = clearing('library','Garden library',1,31,23,20.8,15.1,'Walk down the aisle and choose a book');
export const trails = [library,falls, launchField, court, chimes];
export const stones = Array.from({ length: 9 }, (_, i) => {
  const z = 4.55 - i * 1.13,
    x = Math.sin(i * 0.84) * 0.19;
  return { ...chimes.world(x, z), index: i, across: x, along: z };
});
export function stoneAt(x, z) {
  if (Math.abs(x - chimes.center.x) > 6 || Math.abs(z - chimes.center.z) > 6) return -1;
  const p = chimes.local(x, z);
  const i = Math.round((4.55 - p.z) / 1.13),
    stone = stones[i];
  return stone && ((p.x - stone.across) / 0.82) ** 2 + ((p.z - stone.along) / 0.525) ** 2 <= 1
    ? stone.index
    : -1;
}
export function reserved(x, z, margin = 0) {
  for (const site of trails) {
    const dx = x - site.center.x,
      dz = z - site.center.z;
    if (Math.abs(dx) > 26 || Math.abs(dz) > 26) continue;
    if (dx * dx + dz * dz < (site.radius + margin) ** 2) return true;
    const p = site.local(x, z);
    if (p.z > 0 && p.z < site.depth && Math.abs(p.x) < 1.45 + margin) return true;
  }
  return false;
}
export const deckLevel = (z) =>
  Math.abs(z) < 6 ? 0.52 + 0.41 * (z / 6) ** 2 : 0.93 * clamp((9 - Math.abs(z)) / 3, 0, 1);
export const brook = (x) => 0.31 * x + 0.47 * Math.sin(x * 0.61);
export function streamEdge(x, z) {
  return Math.abs(z - brook(x)) - (1.72 + 0.34 * Math.sin(x * 0.97) + 1.39 * Math.exp(-((x + 5) ** 2) / 9));
}
// Grade a level terrace into the existing slope. Nothing changes on the path.
export function height(x, z) {
  const y = naturalHeight(x, z);
  for (const site of trails) {
    const dx = x - site.center.x,
      dz = z - site.center.z;
    const r = site.radius;
    if (Math.abs(dx) > r + 4 || Math.abs(dz) > r + 4) continue;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < r + 4) return site.base + (y - site.base) * smooth(clamp((d - r) / 4, 0, 1));
  }
  for (const { center } of gazebos) {
    const dx = x - center.x,
      dz = z - center.z;
    if (Math.abs(dx) > 9 || Math.abs(dz) > 9) continue;
    const d = Math.hypot(dx, dz);
    return center.y + (y - center.y) * smooth(clamp((d - 5.9) / 3.1, 0, 1));
  }
  return y;
}

export const patioRise = 0.14;

// Ease up the small lip of the brick apron on foot and on a bicycle.
export function walkingHeight(x, z) {
  const y = height(x, z);
  if (Math.abs(x-library.center.x)<15 && Math.abs(z-library.center.z)<15){
    const q=library.local(x,z);
    const rise = Math.min(8.4-Math.abs(q.x),12.3-Math.abs(q.z));
    if(rise>0)return y+.18*smooth(clamp(rise/1.25,0,1));
  }
  if (Math.abs(x - falls.center.x) < 11 && Math.abs(z - falls.center.z) < 11) {
    const q = falls.local(x, z);
    if (Math.abs(q.x) < 1.28 && Math.abs(q.z) < 9) return y + deckLevel(q.z);
  }
  if (Math.abs(x - chimes.center.x) < 7 && Math.abs(z - chimes.center.z) < 7) {
    const p = chimes.local(x, z);
    return (
      y +
      0.068 *
        smooth(clamp((1.42 - Math.abs(p.x)) / 0.65, 0, 1)) *
        smooth(clamp((5.63 - Math.abs(p.z)) / 0.72, 0, 1))
    );
  }
  for (const { center } of gazebos) {
    const dx = x - center.x,
      dz = z - center.z;
    if (Math.abs(dx) > 6 || Math.abs(dz) > 6) continue;
    return y + patioRise * smooth(clamp((5.95 - Math.hypot(dx, dz)) / 1.02, 0, 1));
  }
  return y;
}

export function onTerrace(x, z, margin = 0) {
  for (const site of gazebos) {
    const dx = x - site.center.x,
      dz = z - site.center.z;
    if (Math.abs(dx) > 18 || Math.abs(dz) > 18) continue;
    if (dx * dx + dz * dz < (5.36 + margin) ** 2) return true;
    const across = dx * site.cos + dz * site.sin,
      along = dz * site.cos - dx * site.sin;
    if (along > 0 && along < site.length && Math.abs(across) < 1.21 + margin) return true;
  }
  return false;
}

export const destinations = [entrance, ...trails, ...stops, ...docks, ...sights, ...gazebos];
export const byId = Object.fromEntries(destinations.map((s) => [s.id, s]));
const blocks = stops.map((s) => ({ x: s.deskX, z: s.deskZ, r: 4.1 }));
for (const s of sights) {
  blocks.push({ x: s.x + Math.cos(s.yaw) * 5, z: s.z + Math.sin(s.yaw) * 5, r: 1.3 });
  if (s.id === 'glass') blocks.push({ x: s.x + Math.cos(s.yaw) * 12, z: s.z + Math.sin(s.yaw) * 12, r: 6 });
}
blocks.push({ x: -3.65, z: 116, r: 0.94 }, { x: 3.65, z: 116, r: 0.94 });
const segments = [];
const grid = new Map();
const cellKey = (x, z) => Math.floor(x / 12) * 1000 + Math.floor(z / 12);
for (const { line, width } of paths) {
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1],
      b = line[i],
      dx = b.x - a.x,
      dz = b.z - a.z;
    const segment = { a, dx, dz, den: dx * dx + dz * dz, half: width / 2 };
    segments.push(segment);
    for (
      let ix = Math.floor((Math.min(a.x, b.x) - 12) / 12);
      ix <= Math.floor((Math.max(a.x, b.x) + 12) / 12);
      ix++
    ) {
      for (
        let iz = Math.floor((Math.min(a.z, b.z) - 12) / 12);
        iz <= Math.floor((Math.max(a.z, b.z) + 12) / 12);
        iz++
      ) {
        const key = ix * 1000 + iz;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(segment);
      }
    }
  }
}
function pathDistance(x, z, edge = false) {
  const near = grid.get(cellKey(x, z));
  if (!near && edge) return Infinity;
  let best = Infinity;
  for (const { a, dx, dz, den, half } of near || segments) {
    const t = clamp(((x - a.x) * dx + (z - a.z) * dz) / den, 0, 1);
    const sx = x - a.x - t * dx, sz = z - a.z - t * dz;
    best = Math.min(best, Math.sqrt(sx * sx + sz * sz) - (edge ? half : 0));
  }
  if (!edge && near && best > 12) {
    // Outside the nearby cells, the exact value is only needed for route snaps.
    return Math.max(12, best);
  }
  return best;
}
function isClear(x, z, margin = 0) {
  if (shoreDistance(x, z) <= 0.55 + margin) return false;
  // Meadow patches test thousands of roots as the rider moves. Only a
  // yes/no answer is needed, so stop at the first intersecting segment.
  const near = grid.get(cellKey(x, z));
  if (near) {
    for (const { a, dx, dz, den, half } of near) {
      const ax = x - a.x, az = z - a.z;
      const t = clamp((ax * dx + az * dz) / den, 0, 1);
      const r = half + margin;
      if (r >= 0 && (ax - t * dx) ** 2 + (az - t * dz) ** 2 <= r * r) return false;
    }
  }
  for (const p of blocks) {
    if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.r + margin) ** 2) return false;
  }
  return true;
}
const beds = [],
  groves = [];
for (const side of [-1, 1]) {
  for (let i = 0; i < 8; i++) {
    beds.push({
      x: side * (3.9 + 0.24 * Math.sin(i)),
      z: 128 - i * 4,
      r: 2.55,
      kind: ['rose', 'lavender', 'hibiscus', 'rose', 'iris', 'rose', 'lavender', 'hibiscus'][i],
    });
  }
}
for (let i = 0; i < 32; i++) {
  const a = (i / 32) * TAU;
  for (const sign of [-1, 1]) {
    const p = ringPoint(0, i + 0.45);
    beds.push({
      x: p.x + sign * Math.sin(a) * 6.4,
      z: p.z + sign * Math.cos(a) * 6.4,
      r: 5.6,
      kind: ['rose', 'tropical', 'lavender', 'meadow', 'shade', 'iris', 'hibiscus', 'orchard'][i >> 2],
    });
  }
  const p = ringPoint(2, i);
  groves.push({
    x: p.x + Math.sin(a) * 12,
    z: p.z + Math.cos(a) * 12,
    r: 30,
    kind: ['maple', 'bamboo', 'pine', 'pine', 'wood', 'birch', 'orchard', 'oak'][i >> 2],
  });
  const q = ringPoint(1, i);
  groves.push({
    x: q.x + Math.sin(a) * 14,
    z: q.z + Math.cos(a) * 14,
    r: 21,
    kind: ['palm', 'bamboo', 'maple', 'birch', 'wood', 'birch', 'orchard', 'oak'][i >> 2],
  });
  const e = shoreAt(a);
  if (i % 2) groves.push({ x: e.x * 1.08, z: e.z * 1.1, r: 7, kind: 'willow' });
  if (i % 3 === 1) {
    const s = ringPoint(0, i);
    groves.push({ x: s.x * 1.12, z: s.z * 1.14, r: 10, kind: i % 2 ? 'oak' : 'maple' });
  }
}
for (const p of sights) {
  for (let j = 0; j < 8; j++) {
    const a = (j / 8) * TAU,
      rad = 8 + (j % 3) * 4;
    const kind = { bamboo: 'shade', maple: 'meadow', pine: 'wood', birch: 'shade' }[p.id] || p.id;
    beds.push({ x: p.x + Math.sin(a) * rad, z: p.z + Math.cos(a) * rad, r: 6.5, kind });
  }
}
export const layout = {
  paths,
  reserved,
  shoreline,
  stops,
  beds,
  groves,
  gazebos,
  walkingHeight,
  docks,
  height,
  shoreDistance,
  pathDistance,
  isClear,
  onTerrace,
};
function closest(p) {
  let best = Infinity,
    index = 0;
  for (const n of nodes) {
    const d = distance(n, p);
    if (d < best) {
      index = n.index;
      best = d;
    }
  }
  return index;
}
function predecessors(start, end) {
  const src = closest(start);
  const cost = new Array(nodes.length).fill(Infinity),
    prev = [];
  cost[src] = 0;
  const queue = new Set([src]);
  while (queue.size) {
    let current;
    for (const j of queue) if (current === undefined || cost[j] < cost[current]) current = j;
    if (current === end) break;
    queue.delete(current);
    for (const k of nodes[current].links) {
      const candidate = cost[current] + distance(nodes[current], nodes[k]);
      if (candidate >= cost[k]) continue;
      cost[k] = candidate;
      prev[k] = current;
      queue.add(k);
    }
  }
  return prev;
}
function pathTo(stop, end, prev) {
  const line = [stop];
  for (let i = end; i !== undefined; i = prev[i]) line.push(nodes[i]);
  return line.reverse();
}

export function route(start, stop) {
  const end = closest(stop.anchor || stop);
  return pathTo(stop, end, predecessors(start, end));
}

// The directory needs every distance from the same origin. Visit each path
// node once, then reuse the predecessor tree for every destination.
export function routesFrom(start) {
  const prev = predecessors(start);
  return (stop) => pathTo(stop, closest(stop.anchor || stop), prev);
}
