import * as T from 'three';
import { createDucks, duckCourse } from './ducks';
import { distance, docks, shoreDistance } from './layout';

test('mallards keep to open water and stay separated on the way around each landing', () => {
  let edge = -Infinity,
    spacing = Infinity,
    boat = Infinity;
  for (let i = 0; i < docks.length; i++) {
    const d = docks[i];
    for (let step = 0; step < 900; step++) {
      const t = step * 0.12;
      const a = duckCourse(2 * i, t),
        b = duckCourse(2 * i + 1, t);
      spacing = Math.min(spacing, distance(a, b));
      for (const p of [a, b]) {
        edge = Math.max(edge, shoreDistance(p.x, p.z));
        boat = Math.min(boat, distance(p, { x: d.boatX, z: d.boatZ }));
      }
    }
  }
  expect(edge).toBeLessThan(-2);
  expect(spacing).toBeGreaterThan(0.64);
  expect(boat).toBeGreaterThan(2.4);
});

test('ducks yield as the boat leaves the dock, and disappear from distant views', () => {
  const scene = new T.Scene(),
    ducks = createDucks(scene);
  let clearance = Infinity;
  for (let i = 0; i < docks.length; i++) {
    const d = docks[i],
      dx = Math.sin(d.boatYaw),
      dz = -Math.cos(d.boatYaw);
    for (let frame = 0; frame <= 240; frame++) {
      const along = Math.max(0, frame / 30 - 2) * 2.7;
      const boat = { x: d.boatX + along * dx, z: d.boatZ + along * dz, yaw: d.boatYaw };
      ducks.update(i * 9 + frame / 30, { ...boat, boat, mode: 'boat' }, false);
      for (const body of [scene.children[0], scene.children[2]]) {
        const v = new T.Vector3(),
          matrix = new T.Matrix4();
        body.getMatrixAt(0, matrix);
        v.setFromMatrixPosition(matrix);
        const x = v.x - boat.x,
          z = v.z - boat.z;
        if (Math.abs(x * dx + z * dz) < 1.7) clearance = Math.min(clearance, Math.abs(x * dz - z * dx));
      }
    }
  }
  expect(clearance).toBeGreaterThan(0.75);
  ducks.update(37, { x: 190, z: 185, boat: { x: 0, z: 0, yaw: 0 } }, false);
  expect(scene.children.every((m) => !m.visible)).toBe(true);
  ducks.dispose();
  expect(scene.children).toHaveLength(0);
});
