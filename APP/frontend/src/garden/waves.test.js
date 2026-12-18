import * as T from 'three';
import { bladeRipple, surfaceHeight } from './waves';
import { rippleSlopes } from './pond';
import { bloomPosition } from './habitats';

test('the pond stays below the floorboards and moves continuously between frames', () => {
  let low = 0,
    high = 0,
    rise = 0;
  for (let i = 0; i < 2400; i++) {
    const x = 49 * Math.sin(i / 129),
      z = 32 * Math.cos(i / 122),
      time = i / 30;
    const y = surfaceHeight(x, z, time);
    low = Math.min(low, y);
    high = Math.max(high, y);
    rise = Math.max(rise, Math.abs(surfaceHeight(x, z, time + 1 / 30) - y));
  }
  expect(low).toBeLessThan(-0.02);
  expect(high).toBeGreaterThan(0.02);
  expect(Math.max(-low, high)).toBeLessThan(0.039);
  expect(rise).toBeLessThan(0.003);
});

test('floating blooms and their visiting insects use the water level at the root', () => {
  const head = { x: 14, y: 0.116, z: 38, height: 0.12, stem: { x: 14, z: 38, sin: 0, cos: 1 }, water: true };
  for (const time of [0, 0.5, 1.6, 97, 780.4]) {
    const pos = bloomPosition(head, time, new T.Vector3());
    expect(pos.y).toBeCloseTo(head.y + surfaceHeight(14, 38, time), 7);
  }
});

test('a lifted blade leaves an expanding ripple at the last wet position', () => {
  const hit = new T.Vector4(0, 0, -10, 0);
  bladeRipple(hit, 3, 0.06, 2, 1, 1);
  expect(hit.w).toBe(0);
  bladeRipple(hit, 3, -0.1, 2, 1.2, 0.85);
  bladeRipple(hit, 3.1, -0.008, 2.1, 1.25, 0.85);
  expect(hit.toArray()).toEqual([3.1, 2.1, 1.25, 0.85]);
  bladeRipple(hit, 3.7, 0.1, 2.7, 1.4, 0.5);
  bladeRipple(hit, 3.8, -0.02, 3, 1.5, 0);
  expect(hit.toArray()).toEqual([3.1, 2.1, 1.25, 0.85]);
  bladeRipple(hit, 5, -0.1, 4, 3, 0.4);
  expect(hit.toArray()).toEqual([5, 4, 3, 0.4]);
});

test('the wind map filters smoothly at distance without a permanent wave tilt', () => {
  const wave = rippleSlopes();
  expect(wave.wrapS).toBe(T.RepeatWrapping);
  expect(wave.wrapT).toBe(T.RepeatWrapping);
  expect(wave.minFilter).toBe(T.LinearMipmapLinearFilter);
  const { data, width, height } = wave.image;
  for (const channel of [0, 1]) {
    let sum = 0;
    for (let i = channel; i < data.length; i += 2) sum += data[i];
    expect(Math.abs(sum / (width * height) - 127.5)).toBeLessThan(1);
  }
  wave.dispose();
});
