import { library, heading, bearing, distance } from './layout';
import catalog from './data/books.json';
import extra from './data/collections.json';

export const topics = [
  'Children’s library',
  'Detective fiction',
  'Adventure & travel',
  'Fantasy & folklore',
  'Mind & ideas',
  'Science fiction',
  'Nature & science',
  'Literature & plays',
];
export const shelves = topics.map((topic, i) => ({
  topic,
  index: i,
  x: i % 2 ? 3.94 : -3.94,
  z: 4.15 - 4.14 * Math.floor(i / 2),
}));
// Each case has ten physical stands. The catalogue can grow without
// multiplying meshes, textures, colliders or per-frame hit tests.
export const collections = shelves.map((shelf) => {
  const start = shelf.index * 10;
  return [...catalog.slice(start, start + 10), ...extra[shelf.index]].map(
    ([id, title, author, topic], number) => {
      const slot = number % 10;
      return {
        id,
        title,
        author,
        topic: topic || shelf.topic,
        number,
        shelf,
        index: start + slot,
        page: Math.floor(number / 10),
        compressed: number >= 10,
        illustrated: [14838, 14837, 15077, 17254, 17104].includes(id),
        x: shelf.x + ((slot % 5) - 2) * 0.655,
        y: slot < 5 ? 1.94 : 1.16,
        z: shelf.z + 0.276,
      };
    },
  );
});
export const editions = collections.flat();
export const books = collections.flatMap((c) => c.slice(0, 10));
export function displayed(s, shelf, slot) {
  return collections[shelf.index][(s.shelfPages?.[shelf.index] || 0) * 10 + slot];
}
export function displayEdition(s, book) {
  if (!s.shelfPages) s.shelfPages = shelves.map(() => 0);
  s.shelfPages[book.shelf.index] = book.page;
}
export const desks = [-1, 1].flatMap((side) => [
  { x: side * 3.12, z: 8.12, angle: Math.PI },
  { x: side * 5.88, z: 8.12, angle: Math.PI },
  { x: side * 6.58, z: 2.04, angle: (side * Math.PI) / 2 },
  { x: side * 6.58, z: -6.22, angle: (side * Math.PI) / 2 },
]);
export const deskTop = (seat) => ({
  x: seat.x + Math.sin(seat.angle) * 0.79,
  z: seat.z - Math.cos(seat.angle) * 0.79,
});
export function libraryArea(s) {
  if (
    s.flight ||
    s.focus ||
    s.mode === 'boat' ||
    Math.abs(s.x - library.center.x) > 26 ||
    Math.abs(s.z - library.center.z) > 26
  )
    return null;
  const at = library.local(s.x, s.z);
  if (Math.abs(at.x) < 8.3 && at.z >= -11.2 && at.z < 11.7) return 'inside';
  return Math.abs(at.x) < 4.6 && at.z >= 11.7 && at.z < 24 ? 'porch' : null;
}
export function canTake(at, book) {
  const dx = at.x - book.x,
    dz = at.z - book.z;
  return dz > 0.22 && dz < 3.55 && Math.abs(at.x - book.shelf.x) < 4.4 && dx * dx + dz * dz < 46;
}
export function canSit(at, seat) {
  return Math.hypot(at.x - seat.x, at.z - seat.z) < 1.74;
}
export function findLibraryAction(s) {
  const area = libraryArea(s);
  if (s.reading) return null;
  if (s.libraryWalk) return { area, action: 'stop', destination: s.libraryWalk.label };
  if (!area) return s.volume ? { action: 'return', area: 'porch' } : null;
  if (area === 'porch' || s.mode === 'bike') return { area, action: s.volume ? 'return' : 'enter' };
  const at = library.local(s.x, s.z);
  const face = s.yaw - library.yaw;
  if (s.volume) {
    // From a book bay, use the unobstructed central aisle before heading to a chair.
    let score = Infinity,
      target;
    for (const seat of desks) {
      const dist = Math.hypot(at.x - seat.x, at.z - seat.z);
      const cost = dist + 0.45 * Math.abs(bearing(heading(at, seat), face));
      if (canSit(at, seat) && cost < score) {
        score = cost;
        target = seat;
      }
    }
    if (target) return { area, action: 'sit', seat: target };
    const side = at.x < 0 ? -1 : 1;
    const aisle = at.z < 6.25 && Math.abs(at.x) > 1.6;
    const waypoint = aisle
      ? { x: 0, z: at.z }
      : at.z < 6.25
        ? { x: 0, z: 7.32 }
        : { x: side * 3.12, z: 8.12 };
    return { area, action: 'guide', turn: bearing(heading(at, waypoint), face), aisle };
  }
  let score = Infinity,
    book;
  for (const slot of books) {
    const b = displayed(s, slot.shelf, slot.index % 10);
    if (!canTake(at, b)) continue;
    const dist = Math.hypot(at.x - b.x, at.z - b.z);
    const across = Math.abs(bearing(heading(at, b), face));
    const tilt = Math.abs(Math.atan2(b.y - 1.82, dist) - (s.pitch - 0.077));
    const cost = across + tilt * 0.72;
    if (cost < score && across < 0.63 && tilt < 0.65) {
      score = cost;
      book = b;
    }
  }
  if (book) return { area, action: 'take', book };
  let near;
  score = Infinity;
  for (const slot of books) {
    const b = displayed(s, slot.shelf, slot.index % 10);
    if (!canTake(at, b)) continue;
    const cost = Math.hypot(b.x - at.x, b.z - at.z) + Math.abs(bearing(heading(at, b), face));
    if (cost < score) {
      near = b;
      score = cost;
    }
  }
  return { area, action: 'browse', near };
}
export function shelfStep(book, delta) {
  const list = collections[book.shelf.index];
  return list[(book.number + delta + list.length) % list.length];
}
export function libraryObstacles() {
  const list = [];
  const add = (x, z, r) => list.push({ ...library.world(x, z), r, material: 'wood' });
  for (const side of [-1, 1]) {
    for (const x of [2.1, 6.95]) add(side * x, 10.51, 0.36);
    add(side * 1.92, 14.1, 0.095);
    for (let j = 0; j <= 72; j++) add(side * 8, -11 + (22 * j) / 72, 0.135);
    for (let j = 0; j <= 27; j++) add((side * j * 8) / 27, -11, 0.14);
    for (let j = 0; j <= 22; j++) add(side * (1.64 + (j * 6.36) / 22), 11, 0.14);
  }
  for (const shelf of shelves) for (let j = -6; j <= 6; j++) add(shelf.x + j * 0.276, shelf.z, 0.297);
  for (const seat of desks) {
    add(seat.x, seat.z, 0.333);
    const t = deskTop(seat);
    add(t.x, t.z, 0.602);
  }
  return list;
}

// Build a short route through the aisle and the gaps between cases only
// when a visitor asks for help. Use the same clearance test as walking.
export function libraryRoute(s, book, clear) {
  const at = library.local(s.x, s.z);
  if (libraryArea(s) !== 'inside' || s.mode !== 'walk' || s.reading) return null;
  const side = at.x < 0 ? -1 : 1;
  const seat = desks.find((d) => d.z > 7 && Math.sign(d.x) === side);
  const aim = book || seat;
  const goal = book ? library.world(book.shelf.x, book.shelf.z + 2.29) : library.world(seat.x, 6.62);
  const points = [{ x: s.x, z: s.z }, goal];
  for (const z of [9.99, 6.44, 2.1, -2.02, -6.16, -9.95]) {
    for (const x of [0, -1.39, 1.39, -4.51, 4.51, -6.01, 6.01]) {
      const p = library.world(x, z);
      if (clear(p.x, p.z)) points.push(p);
    }
  }
  const visible = (p, q) => {
    const steps = Math.ceil(distance(p, q) * 10);
    for (let j = 1; j <= steps; j++) {
      const t = j / steps;
      if (!clear(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t)) return false;
    }
    return true;
  };
  const best = points.map(() => Infinity),
    prev = [],
    done = new Set();
  best[0] = 0;
  while (done.size < points.length) {
    let k = -1;
    for (let i = 0; i < points.length; i++) {
      if (!done.has(i) && best[i] < (k < 0 ? Infinity : best[k])) k = i;
    }
    if (k === -1) return null;
    if (k === 1) break;
    done.add(k);
    for (let i = 1; i < points.length; i++) {
      const next = best[k] + distance(points[k], points[i]) + 0.17;
      if (!done.has(i) && next < best[i] && visible(points[k], points[i])) {
        best[i] = next;
        prev[i] = k;
      }
    }
  }
  const path = [];
  for (let k = 1; k; k = prev[k]) path.unshift(points[k]);
  const focus = library.world(aim.x, aim.z);
  return {
    path,
    focus,
    pitch: book ? 0.077 + Math.atan2(book.y - 1.82, distance(goal, focus)) : -0.23,
    label: book ? book.shelf.topic : 'Reading table',
    elapsed: 0,
  };
}
