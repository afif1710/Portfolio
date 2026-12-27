import * as T from 'three';
import { birdRoutes, flowerRoutes, bloomPosition, flash, nightFlight } from './habitats';
import { createWildlife } from './wildlife';
import { songbird, butterfly, glowWorm } from './wildlifeModels';

// The atlas is painted with a real canvas in the browser. No rasterizer
// is needed for movement, geometry and lifecycle tests.
jest.mock('./wingPatterns', () => ({ wingPatterns: () => new (require('three').Texture)() }));

const feeder = { x: -3, y: 4.1, z: 120.55, feeder: true, facing: -Math.PI / 2 };
const branches = [new T.Vector3(-6, 5, 126), new T.Vector3(-11, 6, 121)];
const heads = [120.4, 121.8, 123.1].map((z) => ({
  stem: { x: -3.5, y: 3, z, cos: 1, sin: 0, sy: 1 },
  height: 1,
  x: -3.5,
  y: 4,
  z,
  water: false,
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

test('visits follow the breeze and night flights follow the shallow banks', () => {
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
  const waterPatch = (z) => pads.map((p, i) => ({ ...p, x: 5.5 + i * 1.3, y: 0.08, z }));
  expect(flowerRoutes(waterPatch(62)).worms.length).toBeGreaterThan(0);
  expect(flowerRoutes(waterPatch(12)).worms).toHaveLength(0);
  expect(bloomPosition(pads[0], 1, new T.Vector3()).y).not.toEqual(pads[0].y);
});

test('night flights change altitude and move between independent green flashes', () => {
  const more = heads.map((h) => ({ ...h, x: h.x - 5 }));
  const { worms } = flowerRoutes([...heads, ...more]);
  expect(worms.length).toBe(2);
  expect(worms[0].phase).not.toEqual(worms[1].phase);
  for (const w of worms) {
    expect(w.period).toBeGreaterThanOrEqual(2);
    expect(w.period).toBeLessThanOrEqual(3);
    const first = (1 - w.phase) * w.period;
    expect(flash(w, first)).toBe(1);
    expect(flash(w, first + w.period / 4)).toBeGreaterThan(0);
    expect(flash(w, first + w.period / 4)).toBeLessThan(1);
    expect(flash(w, first + w.period / 2)).toBe(0);
    expect(flash(w, first + w.period)).toBe(1);
    const positions = Array.from({ length: 150 }, (_, i) => nightFlight(w, i / 10, new T.Vector3()));
    const ys = positions.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.5);
    expect(Math.max(...positions.map((p) => p.distanceTo(positions[0])))).toBeGreaterThan(1.5);
    expect(positions.slice(1).every((p, i) => p.distanceTo(positions[i]) < 0.42)).toBe(true);
  }
});

test('crossings pair real branches and give the gate a low daytime fly-by', () => {
  const branches = [-5, 5].map((x) => new T.Vector3(x, 6, 121));
  const trips = birdRoutes(branches, 4);
  const crossing = trips.find((r) => r.legs[0].crossing);
  expect(crossing).toBeDefined();
  for (const leg of crossing.legs) {
    expect(branches).toContain(leg.from);
    expect(branches).toContain(leg.to);
    expect(leg.crossing.y).toBeLessThan(leg.from.y);
    expect(leg.crossing.x).toBe(0);
  }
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
      (o) => o.isInstancedMesh && o.visible && o.geometry.attributes.part?.array.includes(part),
    );
  wildlife.update(0, camera, 0, true);
  expect(models(2)).toHaveLength(1);
  expect(models(4)).toHaveLength(1);
  expect(models(5)).toHaveLength(0);
  const pose = models(2)[0].instanceMatrix.array.slice();
  wildlife.update(30, camera, 0, true);
  expect(models(2)[0].instanceMatrix.array).toEqual(pose);
  const light = scene.children.find((m) => m.isPoints);
  expect(light.visible).toBe(false);
  wildlife.update(31, camera, 1, false);
  expect(models(2)).toHaveLength(0);
  expect(models(4)).toHaveLength(1);
  let on = 0;
  for (let i = 0; i < 100; i++) {
    wildlife.update(31 + i * 0.05, camera, 1, false);
    if (light.visible) on++;
  }
  expect(on).toBeGreaterThan(0);
  expect(on).toBeLessThan(100);
  wildlife.update(36, camera, 1, true);
  expect(light.visible).toBe(false);
  expect(models(5)).toHaveLength(0);
  for (let i = 0; i < 360; i++) {
    wildlife.update(37 + i * 0.1, camera, 0, false);
    for (const m of scene.children) {
      if (!m.isInstancedMesh || !m.visible) continue;
      expect(m.count).toBeLessThanOrEqual(m.instanceMatrix.count);
      expect(m.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    }
  }
  wildlife.dispose();
  expect(scene.children).toHaveLength(0);
});
