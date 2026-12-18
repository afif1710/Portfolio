import * as T from 'three';
import { linePaths, bakeLamps } from './lanterns';
import { layout } from './layout';
import { createEvening } from './night';

// The test runner is CommonJS. Only the geometry merge requires the ESM
// examples bundle. The renderer exercises the real mesh in the browser.
jest.mock('three/examples/jsm/utils/BufferGeometryUtils.js', () => ({
  mergeGeometries: ([geometry]) => geometry.clone(),
}));

test('path lights follow the verges and their collision shapes stay off the route', () => {
  const scene = new T.Scene();
  const structures = { lanterns: [], colliders: [] };
  const update = linePaths(scene, structures, [{ x: 2.91, z: 123.7, r: 0.6 }]);
  expect(structures.lanterns.length).toBeGreaterThan(150);
  expect(structures.colliders).toHaveLength(structures.lanterns.length);
  for (const { x, z, r } of structures.colliders) {
    expect(layout.pathDistance(x, z, true)).toBeGreaterThan(r);
    expect(Math.hypot(x - 2.91, z - 123.7)).toBeGreaterThan(0.6 + r);
  }
  update({ x: 0, z: 125 });
  const [frame, bulb] = scene.children;
  expect(frame.count).toBeGreaterThan(0);
  expect(bulb.count).toBe(frame.count);
  expect(bulb.count).toBeLessThan(structures.lanterns.length);
  update({ x: 0, z: 0 });
  for (let i = 0; i < frame.count; i++) {
    const position = new T.Vector3().setFromMatrixPosition(
      new T.Matrix4().fromArray(frame.instanceMatrix.array, i * 16),
    );
    expect(Math.hypot(position.x, position.z)).toBeLessThanOrEqual(85);
  }
});

test('lamps have finite reach, correct elevation and inward light directions', () => {
  const map = bakeLamps([{ x: 0, y: 3, z: 0, reach: 7 }]);
  const { data, width, height } = map.image;
  const index = 4 * ((height / 2) * width + width / 2);
  expect(data[index]).toBeGreaterThan(data[index + 12]);
  expect(data[index + 1]).toBe(48);
  expect(data[index + 12 + 2]).toBeLessThan(128);
  expect(data[index - 12 + 2]).toBeGreaterThan(128);
  expect(data[index + 64]).toBe(0);
  map.dispose();
});

function sample() {
  const scene = new T.Scene();
  scene.environment = new T.Texture();
  scene.fog = new T.FogExp2(0xb4cfd6, 0.00362);
  const grounds = {
    moon: { value: new T.Vector3(0, 1, 0) },
    dusk: { value: 0 },
    lampMap: { value: null },
    clock: { value: 0 },
    refresh: jest.fn(),
  };
  const screen = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ toneMapped: false }));
  const lighting = createEvening(scene, grounds, { lanterns: [], displays: [{ screen }] });
  return { scene, grounds, screen, lighting };
}

test('a reversal continues at the current brightness and restores the original colours', () => {
  const { scene, grounds, screen, lighting } = sample();
  const daylight = scene.fog.color.clone();
  lighting.update(true, false, 0.5);
  const half = grounds.dusk.value;
  expect(half).toBeGreaterThan(0);
  expect(half).toBeLessThan(1);
  lighting.update(false, false, 0.1);
  expect(grounds.dusk.value).toBeLessThan(half);
  expect(grounds.dusk.value).toBeGreaterThan(0);
  lighting.update(false, false, 1);
  expect(grounds.dusk.value).toBe(0);
  expect(scene.fog.color.equals(daylight)).toBe(true);
  expect(screen.material.color.r).toBe(1);
  lighting.update(false, false, 1);
  expect(grounds.refresh).toHaveBeenCalledTimes(3);
  lighting.dispose();
});

test('reduced motion changes the lighting in one frame', () => {
  const { scene, grounds, screen, lighting } = sample();
  lighting.update(true, true, 0.016);
  expect(grounds.dusk.value).toBe(1);
  expect(screen.material.color.r).toBeGreaterThan(0.6);
  lighting.update(false, true, 0.016);
  expect(grounds.dusk.value).toBe(0);
  const visible = scene.children.filter((o) => o.visible);
  expect(visible).toHaveLength(1);
  expect(visible[0].material.uniforms.clouds.value).toBe(scene.environment);
  expect(visible[0].layers.isEnabled(1)).toBe(true);
  lighting.dispose();
});
