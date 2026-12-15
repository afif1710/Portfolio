import { TAU, layout, height, sights, docks, stops } from './layout';

const { sin, cos, hypot } = Math;
const distance = (a, b) => hypot(b.x - a.x, b.z - a.z);
function randomSequence(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}

// Positions on moving flower heads mirror the displacement in botany.js.
// Work in the stem's local frame before applying its rotation and scale.
export function bloomPosition(p, time, out) {
  const { stem, height: h } = p;
  const phase = stem.x * 0.48 + stem.z * 0.27;
  const breeze = sin(phase - 1.28 * time) + 0.28 * sin(phase * 3.7 - 3.45 * time);
  const habit = sin(stem.x * 4.1 - stem.z * 8.3);
  const magnitude = hypot(stem.cos, stem.sin);
  const dx = ((stem.cos + 0.54 * stem.sin) * 0.042 * breeze) / magnitude + 0.101 * habit;
  const dz = ((0.54 * stem.cos - stem.sin) * 0.042 * breeze) / magnitude + 0.096 * cos(phase * 13.7);
  const wave = p.water
    ? 0.014 * sin(stem.x * 1.2 - stem.z * 0.7 + time * 1.8) + 0.009 * sin(-stem.z * 3 - time * 2.1)
    : 0;
  return out.set(
    p.x + (stem.cos * dx + stem.sin * dz) * h * h,
    p.y + wave,
    p.z + (-stem.sin * dx + stem.cos * dz) * h * h,
  );
}

function cycle(points, kind, random, bird) {
  let duration = 0;
  const legs = points.map((from, i) => {
    const to = points[(i + 1) % points.length];
    const travel = distance(from, to) / (bird ? 4.4 + random() * 1.4 : 0.92 + random() * 0.63) + 0.45;
    const rest = bird
      ? from.feeder || from.dock
        ? 11 + random() * 3.6
        : 3.1 + random() * 5.3
      : 1.45 + random() * 3.85;
    const departure = duration + rest;
    duration = departure + travel;
    return {
      from,
      to,
      departure,
      travel,
      rest,
      end: duration,
      side: random() > 0.5 ? 1 : -1,
      phase: random() * TAU,
    };
  });
  return { kind, legs, duration, offset: random() * duration, seed: random() * TAU };
}

// Choose a seasonal mix at load, keeping all three songbirds represented.
const visitors = ['blueTit', 'goldfinch', 'robin'];
const seasonal = [
  'robin',
  'robin',
  'blueTit',
  'blueTit',
  'blueTit',
  'goldfinch',
  'goldfinch',
  'goldfinch',
  'goldfinch',
  'robin',
  'robin',
  'blueTit',
];
export function birdRoutes(branches, month, feeders = []) {
  const random = randomSequence(5768);
  const routes = [],
    available = new Set(branches);
  function open(a, b) {
    for (const f of [0.25, 0.5, 0.75]) {
      const x = a.x + (b.x - a.x) * f,
        z = a.z + (b.z - a.z) * f;
      if (Math.abs(x) < 4.5 && Math.abs(z - 116) < 1.65) return false;
      if (stops.some((p) => (x - p.deskX) ** 2 + (z - p.deskZ) ** 2 < 14)) return false;
    }
    return true;
  }
  function add(start, kind, range = 19) {
    available.delete(start);
    const options = [];
    for (const point of available) {
      const d2 = (point.x - start.x) ** 2 + (point.z - start.z) ** 2;
      if (d2 > range * range || d2 < 18 || !open(start, point)) continue;
      options.push(point);
    }
    if (!options.length) return;
    options.sort((a, b) => distance(a, start) - distance(b, start));
    const second = options[Math.floor(random() * Math.min(options.length, 3))];
    const third = options.find(
      (p) => p !== second && distance(second, p) > 5 && distance(p, second) < range && open(second, p),
    );
    available.delete(second);
    if (third) available.delete(third);
    const route = cycle(third ? [start, second, third] : [start, second], kind, random, true);
    if (start.feeder && start.z > 118) route.offset = 0;
    routes.push(route);
  }
  // Kingfishers use an unlit post on the outer half of each landing.
  for (const dock of docks) {
    const x = dock.shoreX - 1.33 * cos(dock.yaw) + 4.6 * sin(dock.yaw);
    const z = dock.shoreZ - 4.6 * cos(dock.yaw) - 1.33 * sin(dock.yaw);
    add({ x, y: 1.063, z, dock: true, facing: dock.yaw + 1.4 }, 'kingfisher', 31);
  }
  feeders.forEach((tray, i) => add(tray, i === 0 ? seasonal[month] : visitors[(i + 2) % 3], 20));
  // A bird can watch the path from a bench back, clear of its seat.
  for (const [i, p] of sights.entries()) {
    const x = p.x + cos(p.yaw) * 5,
      z = p.z + sin(p.yaw) * 5;
    add({ x: x + 0.216 * cos(p.yaw), y: height(x, z) + 1.048, z: z + 0.216 * sin(p.yaw) }, visitors[i % 3]);
  }
  const clusters = new Set();
  for (const branch of available) {
    const key = Math.floor((branch.x + 9) / 19) * 100 + Math.floor(branch.z / 19);
    if (clusters.has(key) || layout.pathDistance(branch.x, branch.z) > 14) continue;
    clusters.add(key);
    add(branch, random() < 0.42 ? seasonal[month] : visitors[Math.floor(random() * 3)]);
  }
  return routes;
}

export function flowerRoutes(heads) {
  const random = randomSequence(29178);
  const groups = new Map(),
    routes = [],
    worms = [];
  for (const head of heads) {
    const key = Math.floor(head.x / 5) * 1000 + Math.floor(head.z / 5);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(head);
  }
  for (const patch of groups.values()) {
    // Prefer tall exposed flower heads over stems buried in the border.
    patch.sort((a, b) => b.y - a.y);
    const first = patch[Math.floor(random() * Math.ceil(patch.length * 0.48))];
    const leafy = patch.find((p) => p.leaf && !p.water);
    if (leafy && random() < 0.83) {
      const { stem, leaf } = leafy;
      worms.push({
        stem,
        height: leaf.y,
        x: stem.x + leaf.x * stem.cos + leaf.z * stem.sin,
        y: stem.y + leaf.y * stem.sy,
        z: stem.z - leaf.x * stem.sin + leaf.z * stem.cos,
        yaw: Math.atan2(stem.sin, stem.cos) - leaf.angle - Math.PI / 2,
        tilt: leaf.tilt,
      });
    }
    if (patch.length < 3) continue;
    const choose = () => patch[Math.floor(random() * patch.length)];
    const visits = [first];
    for (let i = 0; i < 10 && visits.length < 4; i++) {
      const head = choose();
      if (head.water !== first.water || visits.some((f) => distance(head, f) < 0.87)) continue;
      // A feeding flight stays on one side of a path and within one bed.
      if (visits.some((f) => layout.pathDistance((head.x + f.x) / 2, (head.z + f.z) / 2, true) < 0)) continue;
      visits.push(head);
    }
    if (visits.length < 2) continue;
    const kind = Math.floor(random() * 3);
    routes.push(cycle(visits, kind, random, false));
  }
  return { routes, worms };
}
