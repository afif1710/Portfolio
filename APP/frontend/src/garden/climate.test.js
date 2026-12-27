import { woodedHills } from './hills';
import { createAtmosphere } from './atmosphere';
import { createClimate, defaultChoice } from './climate';
import { evening, morning } from './sunlight';
import { crossings } from './fauna';
import { dragonfly, mammal } from './wildlifeModels';
import { layout } from './layout';
import * as T from 'three';

test('automatic weather advances gradually, holds on override, and restarts on Auto', () => {
  const c = createClimate(() => 0),
    report = jest.fn();
  const step = (t, choice = defaultChoice) => c.update(choice, t, false, report);
  step(0);
  expect(c.remaining).toBe(300);
  step(299.9);
  expect(c.current).toBe('clear');
  step(0.2);
  expect(c.current).toBe('mist');
  expect(c.weather.y).toBeLessThan(0.01);
  step(20.9);
  expect(c.weather.y).toBeCloseTo(0.5);
  step(22);
  expect(c.weather.y).toBe(1);
  step(257.1);
  expect(c.current).toBe('rain');
  step(43);
  expect(c.weather.x).toBe(1);
  step(257);
  expect(c.current).toBe('break');
  step(45);
  expect(c.weather.w).toBe(1);
  const manual = { ...defaultChoice, weather: 'mist' };
  step(0.1, manual);
  step(490, manual);
  expect(c.current).toBe('mist');
  step(0.01);
  expect(c.remaining).toBeCloseTo(299.99);
  expect(report.mock.calls.flat()).toEqual(['clear', 'mist', 'rain', 'break', 'mist', 'clear']);
  expect(createClimate(() => 1).remaining).toBe(480);
});

test('quick reversals blend continuously, even across sleet and a change in sun angle', () => {
  const c = createClimate();
  c.update(defaultChoice, 0.1, false);
  const storm = { light: 'gold', season: 'winter', weather: 'rain' };
  c.update(storm, 1.1, false);
  expect(c.sky.x).toBeCloseTo(0.5);
  const prior = c.seasons.clone();
  c.update(defaultChoice, 0, false);
  expect(c.seasons.equals(prior)).toBe(true);
  c.update(defaultChoice, 3, false);
  expect(c.sun.distanceTo(morning.clone().normalize())).toBeLessThan(0.00001);
  c.update(storm, 0.016, true);
  expect(c.sun.distanceTo(evening.clone().normalize())).toBeLessThan(0.00001);
  expect(c.sky.y).toBe(1);
  expect(c.weather.x).toBe(0);
  const frozen = c.sky.w;
  c.update(storm, 6, true);
  expect(c.sky.w).toBe(frozen);
  c.update({ ...storm, weather: 'break' }, 0.01, true);
  expect(c.weather.w).toBe(0);
});

test('brushing follows local motion and resets after stopping, teleporting, sitting or entering a boat', () => {
  const c = createClimate();
  const p = { mode: 'bike', x: 0, z: 121 };
  function advance(z) {
    p.z = z;
    c.follow(p, 0.04, false);
  }
  advance(121);
  advance(120.7);
  expect(c.response.w).toBeGreaterThan(0);
  expect(c.track.y).toBeLessThan(p.z);
  expect(c.track.w).toBeGreaterThan(p.z);
  for (let i = 0; i < 25; i++) advance(120.7);
  expect(c.response.w).toBe(0);
  advance(120.5);
  advance(30);
  expect(c.response.w).toBe(0);
  p.mode = 'boat';
  advance(30.1);
  expect(c.response.w).toBe(0);
  p.mode = 'walk';
  advance(30.2);
  expect(c.response.w).toBeGreaterThan(0);
  p.seated = true;
  advance(30.3);
  expect(c.response.w).toBe(0);
});

test('rabbit routes span real paths and avoid obstacles on the verge', () => {
  const paths = crossings([]);
  expect(paths.length).toBeGreaterThan(18);
  for (const p of paths) {
    expect(layout.pathDistance(p.x, p.z, true)).toBeLessThan(0);
    expect(Math.hypot(p.dx, p.dz)).toBeCloseTo(1);
    expect(layout.shoreDistance(p.x, p.z)).toBeGreaterThan(p.width);
  }
  expect(crossings([{ x: 2.9, z: 109, r: 0.2 }])).not.toContainEqual(paths[0]);
});

test('mammal and dragonfly meshes have valid animation, normals, and indices', () => {
  for (const geometry of [dragonfly(), mammal(true), mammal(false)]) {
    const pos = geometry.getAttribute('position');
    for (const attribute of Object.values(geometry.attributes)) {
      expect(attribute.count).toBe(pos.count);
      expect(attribute.array.every(Number.isFinite)).toBe(true);
    }
    expect(geometry.index.array.every((i) => i < pos.count)).toBe(true);
    geometry.computeBoundingSphere();
    expect(geometry.boundingSphere.center).toBeInstanceOf(T.Vector3);
    geometry.dispose();
  }
});

test('rain and snow share a single draw and turn off under reduced motion', () => {
  const scene = new T.Scene(),
    climate = createClimate(),
    camera = new T.PerspectiveCamera();
  const atmosphere = createAtmosphere(
    scene,
    climate,
    { value: 0 },
    { colliders: [{ x: 0, z: 116, r: 0.4 }] },
    false,
  );
  camera.position.set(0, 3, 117);
  const visible = () => scene.children.filter((o) => o.visible);
  function select(season, weather, reduced = false) {
    climate.update({ light: 'day', season, weather }, 3, reduced);
    atmosphere.update(camera, reduced);
  }
  select('summer', 'clear');
  expect(visible()).toHaveLength(0);
  select('summer', 'rain');
  const rain = visible()[0];
  expect(rain.geometry.isInstancedBufferGeometry).toBe(true);
  select('winter', 'rain');
  expect(visible()[0]).toBe(rain);
  select('winter', 'rain', true);
  expect(visible()).toHaveLength(0);
  select('autumn', 'clear');
  expect(visible()[0].count).toBeGreaterThan(0);
  select('spring', 'rain');
  expect(visible()).toHaveLength(2);
  select('summer', 'clear');
  expect(visible()).toHaveLength(0);
});

test('ridge culling preserves the visible skyline across viewpoints and screen rotations', () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(65, 1.8, 0.035, 1550);
  const update = woodedHills(scene, null, null, null, { value: 0 }, createClimate());
  const point = new T.Vector3();
  for (const [x, z, yaw, aspect] of [
    [0, 125, 0, 1.8],
    [-290, 12, -1.5, 0.43],
    [298, -56, 0.98, 2.1],
    [4, -82, 3.1, 0.75],
  ]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.rotation.set(0.14, -yaw, 0, 'YXZ');
    camera.position.set(x, 3, z);
    camera.updateMatrixWorld();
    update(camera);
    for (const { geometry: g } of scene.children) {
      const kept = new Set(g.index.array.subarray(0, g.drawRange.count));
      expect(g.drawRange.count).toBeLessThan(g.index.count);
      let missing = 0;
      for (let i = 0; i < g.attributes.position.count; i++) {
        point.fromBufferAttribute(g.attributes.position, i).project(camera);
        if (Math.abs(point.x) < 1 && Math.abs(point.y) < 1 && point.z < 1 && point.z > -1 && !kept.has(i))
          missing++;
      }
      expect(missing).toBe(0);
    }
  }
});

test('winter allocates tracks on demand, keeps them in world space and clears them on thawing out of winter', () => {
  const c = createClimate();
  const s = { mode: 'bike', x: 0, z: 0, yaw: 0, speed: 3, time: 1 };
  const follow = (z, x = 0) => {
    s.x = x;
    s.z = z;
    s.time += 0.04;
    c.follow(s, 0.04, false);
  };
  c.update(defaultChoice, 1, false);
  follow(0);
  expect(c.uniforms.printsMap.value).toBeNull();
  c.update({ ...defaultChoice, season: 'winter', weather: 'rain' }, 3, false);
  follow(0);
  for (let i = 1; i <= 16; i++) follow(-i * 0.12);
  const tex = c.uniforms.printsMap.value;
  const centre = c.uniforms.printsCentre.value;
  const side = tex.image.width;
  const sample = (x, z) =>
    tex.image.data[
      Math.floor((z - centre.y) * 25 + side / 2) * side + Math.floor((x - centre.x) * 25 + side / 2)
    ];
  expect(sample(0, -0.5)).toBeGreaterThan(110);
  expect(sample(0.28, -0.5)).toBe(0);
  for (let i = 17; i <= 52; i++) follow(-i * 0.12);
  expect(centre.y).toBeLessThan(-4);
  expect(sample(0, -0.5)).toBeGreaterThan(110);
  s.mode = 'boat';
  follow(-7);
  s.mode = 'bike';
  follow(-8);
  expect(sample(0, -6.3)).toBe(0);
  follow(126, 162);
  expect(tex.image.data.some(Boolean)).toBe(false);
  const dispose = jest.fn();
  tex.addEventListener('dispose', dispose);
  c.update(defaultChoice, 3, false);
  follow(126);
  c.dispose();
  expect(c.uniforms.printsMap.value).toBeNull();
  expect(dispose).toHaveBeenCalledTimes(1);
});
