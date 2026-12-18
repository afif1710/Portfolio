import * as T from 'three';
import { createGazebos } from './gazebos';
import { distance, gazebos, height, layout, patioRise, walkingHeight } from './layout';
import {
  destination,
  startState,
  nearby,
  rest,
  stand,
  newInputs,
  step,
  setTrip,
  mount,
  dragView,
} from './motion';

const scene = new T.Scene(),
  colliders = [],
  lamps = [];
let shelters;
beforeAll(() => {
  const maps = { oak: null, 'oak-n': null, path: null, 'path-n': null };
  shelters = createGazebos(scene, maps, colliders, lamps, (x, z) => ({ y: height(x, z) }));
});
afterAll(() => {
  shelters.dispose();
  expect(scene.children).toHaveLength(0);
});

test('each clearing has its own structure, lighting and unobstructed path arrival', () => {
  expect(gazebos).toHaveLength(13);
  expect(new Set(gazebos.map((p) => p.style)).size).toBe(13);
  for (const site of gazebos) {
    const root = scene.getObjectByName(site.id);
    const { center } = site;
    expect(root.position.y).toBeCloseTo(center.y + patioRise);
    expect(lamps.some((l) => distance(center, l) < 0.1 && l.y > center.y + 2)).toBe(true);
    expect(layout.pathDistance(site.x, site.z)).toBeLessThan(0.01);
    expect(layout.pathDistance(center.x, center.z, true)).toBeGreaterThan(6);
    for (const other of gazebos)
      if (site !== other) expect(distance(center, other.center)).toBeGreaterThan(100);
    for (const mesh of root.children) {
      expect(Number.isFinite(mesh.geometry.boundingSphere.radius)).toBe(true);
      expect(mesh.material).toBeTruthy();
    }
    expect(root.children.filter((m) => m.visible).length).toBeLessThanOrEqual(13);
  }
});

test.each(gazebos)('$title faces the visitor and leaves a walkable central aisle', (site) => {
  const s = startState();
  destination(s, site);
  const { center, sin, cos } = site;
  expect(s.x + Math.sin(s.yaw) * site.length).toBeCloseTo(center.x);
  expect(s.z - Math.cos(s.yaw) * site.length).toBeCloseTo(center.z);
  const obstacles = colliders.filter((p) => distance(p, center) < 7);
  expect(obstacles.length).toBeGreaterThan(20);
  let clearance = Infinity,
    covered = true;
  for (let z = site.length; z >= -1; z -= 0.1) {
    for (const x of [-0.42, 0, 0.42]) {
      const wx = center.x + x * cos - z * sin,
        wz = center.z + x * sin + z * cos;
      if (z < site.length - 0.01) covered = covered && layout.onTerrace(wx, wz);
      for (const p of obstacles) clearance = Math.min(clearance, Math.hypot(p.x - wx, p.z - wz) - p.r);
    }
  }
  expect(clearance).toBeGreaterThan(0.38);
  expect(covered).toBe(true);
  expect(walkingHeight(center.x, center.z)).toBeCloseTo(center.y + patioRise);
  expect(walkingHeight(site.x, site.z)).toBeCloseTo(height(site.x, site.z));
});

test.each(gazebos)('$title has a stable seat and a clear exit', (site) => {
  const s = startState();
  destination(s, site);
  expect(nearby(s)).toBe(site);
  rest(s, site);
  expect(s.seated).toBe(site);
  expect(distance(s, site.center)).toBeCloseTo(site.bench - 0.12);
  const { x, z, yaw } = s;
  const input = { ...newInputs(), forward: true };
  dragView(s, 105, 0);
  for (let i = 0; i < 120; i++)
    step(s, input, 1 / 30, () => {
      throw Error('Moved while seated');
    });
  expect(s.yaw).not.toBe(yaw);
  expect([s.x, s.z, s.speed]).toEqual([x, z, 0]);
  mount(s, () => true);
  expect(s.mode).toBe('walk');
  stand(s);
  expect(s.seated).toBeNull();
  expect(colliders.every((p) => distance(s, p) > p.r + 0.38)).toBe(true);
  mount(s, () => true);
  rest(s, nearby(s));
  expect(s.mode).toBe('walk');
  expect(distance(s.bike, site.center)).toBeGreaterThan(6);
  setTrip(s, gazebos[0]);
  expect(s.seated).toBeNull();
  expect(distance(s, site.center)).toBeCloseTo(0);
});

test('distant decorative geometry is culled and comes back on return', () => {
  const [a, b] = gazebos;
  const root = scene.getObjectByName(a.id);
  const detail = root.children.find((m) => m.userData.detail);
  shelters.update(b.center);
  expect(detail.visible).toBe(false);
  shelters.update(a.center);
  expect(root.visible && detail.visible).toBe(true);
});
