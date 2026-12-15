import * as T from 'three';
import { birdRoutes, flowerRoutes, bloomPosition } from './habitats';
import { createWildlife } from './wildlife';
import { songbird, butterfly, glowWorm } from './wildlifeModels';

// The atlas is painted with a real canvas in the browser. No rasterizer
// is needed for movement, geometry and lifecycle tests.
jest.mock('./wingPatterns', () => ({ wingPatterns: () => new (require('three').Texture)() }));

const feeder = { x: -3, y: 4.1, z: 120.55, feeder: true, facing: -Math.PI / 2 };
const branches = [new T.Vector3(-6, 5, 126), new T.Vector3(-11, 6, 121)];
const heads = [120.4, 121.8, 123.1].map((z, i) => ({
  stem: { x: -3.5, y: 3, z, cos: 1, sin: 0, sy: 1 },
  height: 1,
  x: -3.5,
  y: 4,
  z,
  water: false,
  leaf: { x: 0.05, y: 0.69, z: 0, angle: 0.1 * i, tilt: 0.15 },
}));

test('seasonal birds make continuous trips between actual perches', () => {
  const seen = new Set();
  for (let month = 0; month < 12; month++) {
    const routes = birdRoutes(branches, month, [feeder]);
    const visit = routes.find((route) => route.legs[0].from === feeder);
    seen.add(visit.kind);
    const { legs, duration } = visit;
    expect(duration).toBeGreaterThan(0);
    expect(legs[legs.length - 1].end).toBe(duration);
    for (const [i, leg] of legs.entries()) {
      expect(leg.to).toBe(legs[(i + 1) % legs.length].from);
      expect(leg.departure + leg.travel).toBeCloseTo(leg.end);
      expect(leg.from).not.toBe(leg.to);
    }
  }
  expect(seen).toEqual(new Set(['blueTit', 'robin', 'goldfinch']));
});

test('visits follow flowers in the wind and glow-worms stay on dry leaves', () => {
  const { routes } = flowerRoutes(heads);
  expect(routes).toHaveLength(1);
  for (const { from, to } of routes[0].legs) {
    expect(heads).toContain(from);
    expect(heads).toContain(to);
    const a = bloomPosition(from, 0.1, new T.Vector3());
    const b = bloomPosition(from, 1, new T.Vector3());
    expect(a.y).toBe(from.y);
    expect(a.distanceTo(b)).toBeGreaterThan(0);
  }
  const pads = heads.map((h) => ({ ...h, water: true }));
  expect(flowerRoutes(pads).worms).toHaveLength(0);
  expect(bloomPosition(pads[0], 1, new T.Vector3()).y).not.toEqual(pads[0].y);
});

test.each([true, false])('all poses use valid geometry and UVs (distant %s)', (distant) => {
  for (const model of [
    ...['robin', 'kingfisher', 'blueTit', 'goldfinch'].map((kind) => songbird(kind, distant)),
    ...[0, 1, 2].map((tile) => butterfly(tile, distant)),
    glowWorm(),
  ]) {
    for (const attr of Object.values(model.attributes)) {
      expect(attr.count).toBe(model.attributes.position.count);
      expect(attr.array.every(Number.isFinite)).toBe(true);
    }
    expect(model.attributes.uv.array.every((v) => v >= 0 && v <= 1)).toBe(true);
    expect(model.index.array.every((i) => i < model.attributes.position.count)).toBe(true);
    model.dispose();
  }
});

test('day, night, reduced motion and disposal share the same habitat safely', () => {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1.7, 0.035, 500);
  camera.position.set(-3, 4.19, 124.5);
  const wildlife = createWildlife(scene, { perches: () => branches }, { flowerHeads: () => heads }, true, [
    feeder,
  ]);
  const models = (part) =>
    scene.children.filter(
      (o) => o.isInstancedMesh && o.visible && o.geometry.attributes.part.array.includes(part),
    );
  wildlife.update(0, camera, 0, true);
  expect(models(2)).toHaveLength(1);
  expect(models(3)).toHaveLength(1);
  expect(models(5)).toHaveLength(0);
  const pose = models(2)[0].instanceMatrix.array.slice();
  wildlife.update(30, camera, 0, true);
  expect(models(2)[0].instanceMatrix.array).toEqual(pose);
  wildlife.update(31, camera, 1, false);
  expect(models(2)).toHaveLength(0);
  expect(models(3)).toHaveLength(1);
  for (let i = 0; i < 360; i++) {
    wildlife.update(32 + i * 0.1, camera, 0, false);
    for (const m of scene.children) {
      if (!m.isInstancedMesh || !m.visible) continue;
      expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
      expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    }
  }
  wildlife.dispose();
  expect(scene.children).toHaveLength(0);
});
