import * as T from 'three';
import { createMeadow } from './meadow';
import { viewSlope } from './foliage';
import { layout } from './layout';

function sampleLawn(compact) {
  const geometry = new T.PlaneGeometry(820, 650, 24, 24);
  geometry.rotateX(-Math.PI / 2);
  const points = geometry.attributes.position;
  geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(points.count * 3).fill(0.82), 3));
  const scene = new T.Scene();
  const meadow = createMeadow(scene, { geometry }, compact);
  const camera = new T.PerspectiveCamera(65, 1.7, 0.035, 610);
  const grass = scene.children[0];
  function visit(x, z, yaw = 0) {
    camera.position.set(x, 1.64, z);
    camera.rotation.set(-0.12, yaw, 0, 'YXZ');
    meadow.update(42, camera);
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
  },
);
