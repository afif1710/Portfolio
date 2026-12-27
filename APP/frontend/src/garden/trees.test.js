import * as T from 'three';
import { layout } from './layout';
import { createTrees } from './trees';

test('every tree species has folded leaves anchored to the nearby crown only', () => {
  const scene = new T.Scene();
  const loader = { load: () => new T.Texture() };
  const trees = createTrees(T, scene, layout, false, loader);
  const canopy = scene.getObjectByName('Garden canopy');
  const tips = canopy.children.filter(({ geometry }) => geometry.hasAttribute('twigOrigin'));
  try {
    expect(tips).toHaveLength(12);
    for (const { geometry, material } of tips) {
      const { position, normal, twigOrigin, uv } = geometry.attributes;
      expect(material.transparent).toBe(false);
      expect(material.map).toBe(tips[0].material.map);
      expect(position.count).toBeGreaterThan(0);
      expect(twigOrigin.count).toBe(position.count);
      expect(normal.array.every(Number.isFinite)).toBe(true);
      expect(uv.array.every((v) => v > 0 && v < 1)).toBe(true);
      // Each triangle must collapse to a single branch point at a
      // distance. A triangle spanning different pivots leaves spikes.
      const indices = geometry.index.array;
      const root = new T.Vector3();
      const next = new T.Vector3();
      let attached = true;
      for (let i = 0; i < indices.length; i += 3) {
        root.fromBufferAttribute(twigOrigin, indices[i]);
        attached =
          attached &&
          root.equals(next.fromBufferAttribute(twigOrigin, indices[i + 1])) &&
          root.equals(next.fromBufferAttribute(twigOrigin, indices[i + 2]));
      }
      expect(attached).toBe(true);
    }

    const visit = (x, z) => {
      trees.update(1, { x, z, yaw: 0 });
      return tips.flatMap((mesh) =>
        Array.from({ length: mesh.count }, (_, i) => {
          const pose = new T.Matrix4();
          mesh.getMatrixAt(i, pose);
          return pose.elements;
        }),
      );
    };
    const nearby = visit(109, -16);
    expect(nearby.length).toBeGreaterThan(0);
    const distant = canopy.children.filter((mesh) => mesh.geometry.hasAttribute('treeFrame'));
    expect(distant).toHaveLength(1);
    const skyline = distant[0];
    const mirror = new T.Layers();
    mirror.set(1);
    expect(skyline.layers.test(mirror)).toBe(true);
    expect(tips.every((mesh) => !mesh.layers.test(mirror))).toBe(true);
    // Each species has two neighbouring views in a six-by-four atlas.
    // A stale frame after a camera turn shows a different species.
    const snapshot = () => {
      const data = skyline.geometry.attributes.treeFrame;
      return data.array.slice(0, skyline.count * data.itemSize);
    };
    const frames = snapshot();
    expect(frames.length).toBeGreaterThan(0);
    for (let i = 0; i < frames.length; i += 4) {
      const [pair, height, width, top] = frames.subarray(i, i + 4);
      if (!(
        pair >= 0 &&
        pair <= 22 &&
        pair % 2 === 0 &&
        height > 0 &&
        width > 0 &&
        width <= 0.5 &&
        top > 0 &&
        top <= 1
      )) {
        throw new Error('Invalid tree atlas coordinates');
      }
    }
    expect(visit(0, 0)).toHaveLength(0);
    expect(visit(109, -16)).toEqual(nearby);
    expect(snapshot()).toEqual(frames);

    // Track one birch on approach and retreat. Its separate folded
    // leaves, main sprays and distant silhouette must share a tint.
    const birch = trees.labels.find((tree) => tree.name === 'Silver birch');
    const crownAt = (distance, winter = 0) => {
      trees.update(1, { x: birch.x, z: birch.z + distance, yaw: 0 }, undefined, winter);
      const layers = [];
      const pose = new T.Matrix4();
      for (const mesh of canopy.children) {
        if (mesh !== skyline && mesh.material.map !== tips[0].material.map) continue;
        for (let i = 0; i < mesh.count; i++) {
          mesh.getMatrixAt(i, pose);
          if (Math.hypot(pose.elements[12] - birch.x, pose.elements[14] - birch.z) > 0.01) continue;
          const tint = new T.Color();
          mesh.getColorAt(i, tint);
          layers.push({ mesh, tint });
        }
      }
      return layers;
    };
    const close = crownAt(5);
    const middle = crownAt(29);
    const far = crownAt(75);
    expect(close).toHaveLength(2);
    expect(middle).toHaveLength(1);
    expect(far).toHaveLength(1);
    expect(far[0].mesh).toBe(skyline);
    expect(close.some(({ mesh }) => tips.includes(mesh))).toBe(true);
    expect(close.some(({ mesh }) => mesh === middle[0].mesh)).toBe(false);
    for (const { tint } of [...close, ...middle, ...crownAt(5)]) {
      expect(tint.equals(far[0].tint)).toBe(true);
    }
    for (const distance of [5, 29, 75]) {
      expect(crownAt(distance, 1)).toHaveLength(0);
      const skeleton = canopy.children.filter(
        (m) => m.visible && ((!m.material.map && m.material.vertexColors) || m.material.map?.isDataTexture),
      );
      expect(skeleton.length).toBeGreaterThan(0);
      const pose = new T.Matrix4();
      expect(
        skeleton.some((m) => {
          for (let i = 0; i < m.count; i++) {
            m.getMatrixAt(i, pose);
            if (Math.hypot(pose.elements[12] - birch.x, pose.elements[14] - birch.z) < 0.01) return true;
          }
          return false;
        }),
      ).toBe(true);
      for (const m of skeleton) {
        expect(m.geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
        if (m.material.map) expect(m.material.map.image.data.some(Boolean)).toBe(true);
        else expect(m.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
      }
      expect(crownAt(distance)).toHaveLength(distance === 5 ? 2 : 1);
    }
  } finally {
    trees.dispose();
  }
  expect(scene.children).toHaveLength(0);
});
