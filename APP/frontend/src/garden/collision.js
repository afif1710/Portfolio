import { perimeter, shoreDistance } from './layout';

// Front and rear hub positions in the bicycle model. A capsule between them
// covers both wheels and the rider. Walkers keep the original circular footprint.
export const halfWheelbase = 0.553;
const radius = 0.36;
const cell = (v) => Math.floor(v / 5);
const key = (x, z) => x * 1024 + z;

export function createCollision(obstacles) {
  // All obstacles are fixed, upright cylinders. Index their expanded bounds
  // once so a normal movement step only tests objects in the current cell.
  const grid = new Map();
  for (const o of obstacles) {
    const reach = o.r + radius + halfWheelbase;
    for (let i = cell(o.x - reach); i <= cell(o.x + reach); i++) {
      for (let j = cell(o.z - reach); j <= cell(o.z + reach); j++) {
        const id = key(i, j);
        if (!grid.has(id)) grid.set(id, []);
        grid.get(id).push(o);
      }
    }
  }
  function clear(x, z) {
    return (
      Math.hypot(x / perimeter.x, z / perimeter.z) < 1 &&
      shoreDistance(x, z) > 0.95 &&
      !grid.get(key(cell(x), cell(z)))?.some((o) => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + radius) ** 2)
    );
  }

  // Movement is along the bicycle's axis. Sweep the leading cap through
  // the whole segment, even if a thin post falls between the endpoints.
  function sweep(x, z, dx, dz, reach) {
    const length = Math.hypot(dx, dz);
    if (!length) return { x: 0, z: 0 };
    const fx = dx / length,
      fz = dz / length;
    let travel = length,
      hit;
    const lastX = cell(x + Math.max(dx, 0)),
      lastZ = cell(z + Math.max(dz, 0));
    for (let i = cell(x + Math.min(dx, 0)); i <= lastX; i++) {
      for (let j = cell(z + Math.min(dz, 0)); j <= lastZ; j++) {
        const nearby = grid.get(key(i, j));
        if (!nearby) continue;
        for (const o of nearby) {
          const ax = o.x - x,
            az = o.z - z;
          const along = ax * fx + az * fz;
          if (along <= 0) continue; // Always let a rider steer out of contact.
          const side = az * fx - ax * fz;
          const r = o.r + radius;
          if (Math.abs(side) >= r) continue;
          const depth = Math.sqrt(r * r - side * side);
          const contact = Math.max(0, along - depth - reach);
          if (contact > travel || (hit && contact === travel && depth / r <= hit.direct)) continue;
          travel = contact;
          hit = { material: o.material || 'stone', direct: depth / r, side: side / r };
        }
      }
    }
    if (!hit) return { x: dx, z: dz };
    const distance = Math.max(0, travel - 0.001);
    return { x: fx * distance, z: fz * distance, hit };
  }

  function move(s, dx, dz) {
    const bike = s.mode === 'bike';
    const step = sweep(s.x, s.z, dx, dz, bike ? halfWheelbase : 0);
    if (bike || !step.hit) return step;

    // Preserve foot travel along fences and around trunks. Sweep the
    // tangential remainder too so a second post can stop the slide.
    const { side, direct } = step.hit;
    const x = dx - step.x,
      z = dz - step.z;
    const slide = sweep(
      s.x + step.x,
      s.z + step.z,
      side * (side * x + direct * z),
      side * (side * z - direct * x),
      0,
    );
    return { x: step.x + slide.x, z: step.z + slide.z };
  }

  return { clear, move };
}
