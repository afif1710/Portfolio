import * as T from 'three';
import { createMeadow } from './meadow';
import { detailLevel, shadeFolds, viewSlope } from './foliage';
import { plantBorders } from './botany';
import { layout } from './layout';

test('flower borders leave the paving, pond and portfolio stops clear', () => {
  const ids = new Set();
  let clear = true,
    stems = 0;
  plantBorders(layout, (id, x, z, scale) => {
    clear = clear && layout.isClear(x, z, 0.19) && scale > 0;
    ids.add(id);
    stems++;
  });
  expect(clear).toBe(true);
  expect(stems).toBeGreaterThan(3000);
  expect(ids.size).toBeGreaterThan(10);
});

test('each plant keeps one solid model across both distance boundaries', () => {
  const distances = [2, 3.5, 3.7, 3.85, 3.54, 7.8, 8.09, 8.33, 8, 7.97, 3.48, 32];
  let current;
  const seen = distances.map((d) => {
    current = detailLevel(current, d, 3.5, 8, 0.32);
    return current;
  });
  expect(seen).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 2, 1, 0, 2]);
  // A two-level plant must never be assigned the missing middle mesh.
  expect(distances.map((d) => detailLevel(0, d, 3.5, 3.5, 0.32))).not.toContain(1);
});

test('overlapping petals shade the lower fold while leaving exposed tips lit', () => {
  const points = [-0.12, 0, 0, 0, 0.2, 0, 0, 0, 0, 0.12, 0, 0];
  function bake(scale) {
    const mesh = new T.BufferGeometry();
    mesh.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        points.map((x) => x * scale),
        3,
      ),
    );
    mesh.setAttribute('color', new T.Float32BufferAttribute(new Array(points.length).fill(0.5), 3));
    shadeFolds(mesh);
    const { color } = mesh.attributes;
    expect(color.getX(2)).toBeLessThan(color.getX(1));
    expect(color.getX(0)).toEqual(color.getX(3));
    expect(color.array.every((x) => Number.isFinite(x) && x > 0)).toBe(true);
    mesh.dispose();
    return Array.from(color.array);
  }
  expect(bake(0.25)).toEqual(bake(2));
});

function sampleLawn(compact) {
  const geometry = new T.PlaneGeometry(820, 650, 24, 24);
  geometry.rotateX(-Math.PI / 2);
  const points = geometry.attributes.position;
  geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(points.count * 3).fill(0.82), 3));
  const scene = new T.Scene();
  const meadow = createMeadow(scene, { geometry }, compact);
  const camera = new T.PerspectiveCamera(65, 1.7, 0.035, 610);
  const grass = scene.children[0];
  function visit(x, z, yaw = 0, pitch = -0.12, pressure = 0) {
    camera.position.set(x, 1.64, z);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    meadow.update(42, camera, pressure);
    return grass.instanceMatrix.array.slice(0, grass.count * 16);
  }
  return {
    visit,
    dispose() {
      meadow.dispose();
      geometry.dispose();
      expect(scene.children.length).toBe(0);
    },
  };
}

test.each([true, false])('grass outside paths stays in the same place on return (compact %s)', (compact) => {
  const { visit, dispose } = sampleLawn(compact);
  const gate = visit(0, 125);
  expect(gate.length).toBeGreaterThan(0);
  const moving = visit(0, 125, 0, -0.12, 1);
  expect(moving.length).toBeLessThan(gate.length);
  expect(moving.length).toBeGreaterThan(0);
  expect(visit(0, 125)).toEqual(gate);
  expect(visit(0, 125, 0, 0.85)).toHaveLength(0);
  expect(visit(0, 125).length).toBe(gate.length);
  let clear = true;
  for (let i = 0; i < gate.length; i += 16)
    clear = clear && layout.isClear(gate[i + 12], gate[i + 14], 0.055);
  expect(clear).toBe(true);
  expect(visit(0, 0)).toHaveLength(0);
  for (let i = 0; i < 9; i++) visit(29 * i, 136, i * 0.7);
  const back = visit(0, 125);
  expect(back.length === gate.length && back.every((n, i) => n === gate[i])).toBe(true);
  dispose();
});

test.each([0.45, 1, 1.77, 2.4])(
  'the vegetation culling cone covers the next turn at aspect ratio %f',
  (aspect) => {
    const camera = new T.PerspectiveCamera(65, aspect, 0.035, 610);
    const edge = Math.atan(Math.tan((65 * Math.PI) / 360) * aspect);
    expect(viewSlope(camera)).toBeLessThan(Math.cos(edge + 0.16));
    for (const pitch of [-1.04, -0.48, 0.32, 0.86]) {
      camera.rotation.set(pitch, 0, 0, 'YXZ');
      camera.updateMatrixWorld();
      for (const y of [-1, 1]) {
        const corner = new T.Vector3(1, y, 0).unproject(camera);
        expect(viewSlope(camera)).toBeLessThanOrEqual(-corner.z / Math.hypot(corner.x, corner.z));
      }
    }
  },
);
