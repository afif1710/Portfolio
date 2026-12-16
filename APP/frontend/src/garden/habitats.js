import { TAU, layout, height, sights, docks, stops, gazebos } from './layout';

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

function cycle(points, kind, random, bird, crossing) {
  let duration = 0;
  const legs = points.map((from, i) => {
    const to = points[(i + 1) % points.length];
    const length = crossing ? distance(from, crossing) + distance(crossing, to) : distance(from, to);
    const speed = crossing ? 5.2 + 1.9 * random() : bird ? 4.4 + random() * 1.4 : 0.92 + random() * 0.63;
    const travel = length / speed + 0.45;
    const rest = bird
      ? from.feeder || from.dock
        ? 7 + random() * 3.6
        : 1.55 + random() * 3.15
      : 1.45 + random() * 3.85;
    const departure = duration + rest;
    duration = departure + travel;
    return {
      from,
      to,
      departure,
      crossing,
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
    // Keep tree-to-tree flights outside the eaves, even for a long glide.
    const dx = b.x - a.x,
      dz = b.z - a.z;
    for (const { center } of gazebos) {
      const x = center.x - a.x,
        z = center.z - a.z;
      const t = Math.min(1, Math.max(0, (x * dx + z * dz) / (dx * dx + dz * dz)));
      if ((x - t * dx) ** 2 + (z - t * dz) ** 2 < 5.8 ** 2) return false;
    }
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
  // Pair real branches on opposite sides of a clearing. A low point over
  // the open path brings flights into view below the crown of the trees.
  function cross(x, z, water = false, entrance = false) {
    const radius = water ? 92 : 23;
    const candidates = [];
    for (const p of available) {
      const dx = p.x - x,
        dz = p.z - z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 22 || d2 > radius * radius) continue;
      if (!open(p, { x, z })) continue;
      const d = Math.sqrt(d2);
      candidates.push({ p, d, dx: dx / d, dz: dz / d });
    }
    candidates.sort((a, b) => a.d - b.d);
    for (const a of candidates) {
      const b = candidates.find((c) => a.dx * c.dx + a.dz * c.dz < -0.42 && c.d < a.d * 2.2);
      if (!b) continue;
      const y = water ? 1.16 + random() * 1.35 : height(x, z) + 2.54 + random() * 0.97;
      const kind = water
        ? 'kingfisher'
        : random() < 0.35
          ? seasonal[month]
          : visitors[Math.floor(random() * 3)];
      const route = cycle([a.p, b.p], kind, random, true, { x, y, z });
      // Let the first flight cross the entrance before the visitor sets off.
      if (entrance) route.offset = route.legs[0].departure + route.legs[0].travel * 0.23;
      routes.push(route);
      available.delete(a.p);
      available.delete(b.p);
      return;
    }
  }
  // Start with the entrance, junctions and landings, then the longer walks.
  cross(0, 120.7, false, true);
  cross(0, 111);
  for (const dock of docks) {
    cross(dock.shoreX * 0.83, dock.shoreZ * 0.83, true);
  }
  const paths = [...layout.paths].sort((a, b) => a.line.length - b.line.length);
  for (const { line, type } of paths) {
    const spacing = type === 'brick' || line.length === 2 ? 7.8 : 16;
    let next = 0.48 * spacing;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i],
        length = distance(a, b);
      for (; next < length; next += spacing * (0.78 + random() * 0.45)) {
        const x = a.x + ((b.x - a.x) * next) / length,
          z = a.z + ((b.z - a.z) * next) / length;
        if (Math.abs(x) < 5 && Math.abs(z - 116) < 3) continue;
        cross(x, z);
      }
      next -= length;
    }
  }
  for (let i = 0; i < layout.shoreline.length; i += 9) {
    const { x, z } = layout.shoreline[i];
    cross(x * 0.81, z * 0.81, true);
  }
  // Long flights from bank to bank also cross the open rowing channels.
  for (let i = 0; i < layout.shoreline.length; i += 12) {
    const { x, z } = layout.shoreline[i];
    const t = 0.17 + random() * 0.41;
    cross(x * t, z * t, true);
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

// The flash clock is independent of the flight so a returning insect
// won't light up in exactly the same place. Leave a fully dark interval.
export function flash(worm, time) {
  const wave = cos(TAU * (time / worm.period + worm.phase));
  const u = Math.min(1, Math.max(0, (wave + 0.24) / 1.1));
  return u * u * (3 - 2 * u);
}

export function nightFlight(worm, time, out) {
  const { x, y, z, dx, dz, speed, seed } = worm;
  const t = time * speed + seed;
  const along = cos(t + 0.29 * sin(1.7 * t));
  const across = 0.44 * sin(t) + 0.26 * sin(2.38 * t + seed);
  const rise = 0.34 * sin(t * 1.94 + seed) + 0.13 * sin(4.37 * t) + 0.06 * cos(t * 6.1);
  return out.set(x + dx * along - dz * across, y + rise, z + dz * along + dx * across);
}

export function flowerRoutes(heads) {
  const random = randomSequence(29178),
    night = randomSequence(43071);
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
    // Follow the flower borders and lily rafts at the shallow margins.
    const start = patch.find((p) => {
      if (!p.water) return true;
      const depth = layout.shoreDistance(p.x, p.z);
      return depth < 0 && depth > -15;
    });
    if (start) {
      const count = patch.length > 9 ? 3 : patch.length > 4 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const a = patch[i]?.water === start.water ? patch[i] : start;
        const b = patch.find(
          (p) =>
            p.water === a.water &&
            distance(a, p) > 2.35 &&
            layout.pathDistance((p.x + a.x) * 0.5, (p.z + a.z) * 0.5, true) > 0.7,
        );
        if (!b) continue;
        const x = (a.x + b.x) * 0.5,
          z = (a.z + b.z) * 0.5;
        if (stops.some((p) => (p.deskX - x) ** 2 + (p.deskZ - z) ** 2 < 22)) continue;
        const radius = 0.5 * distance(a, b);
        worms.push({
          x,
          y: Math.max(a.y, b.y, 0.4) + 0.32 + 0.61 * night(),
          z,
          dx: (b.x - a.x) * 0.5,
          dz: (b.z - a.z) * 0.5,
          speed: ((night() < 0.5 ? 1 : -1) * (0.97 + night() * 0.66)) / radius,
          seed: TAU * night(),
          phase: night(),
          period: 2.04 + 0.92 * night(),
        });
      }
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
