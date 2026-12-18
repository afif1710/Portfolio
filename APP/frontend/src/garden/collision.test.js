import { createCollision, halfWheelbase } from './collision';
import { impactMotion, newInputs, startState, step, visit } from './motion';
import { entrance } from './layout';

const tree = { x: 0, z: 118, r: 0.5, material: 'wood' };
const lamp = { x: 0, z: 120, r: 0.13, material: 'metal' };

test.each([15, 30, 60, 120])(
  'riding into a trunk at %i fps stops the front tyre and allows departure',
  (fps) => {
    const s = startState();
    visit(s, { ...entrance, x: 0.11 }, 'bike');
    const { move } = createCollision([tree]);
    const input = { ...newInputs(), forward: true };
    s.speed = 6.45;
    for (let i = 0; i < fps; i++) step(s, input, 1 / fps, move);
    const hit = s.impact;
    expect(hit.material).toBe('wood');
    expect(hit.force).toBeGreaterThan(0.9);
    expect(s.speed).toBe(0);
    expect(s.pedaling).toBe(false);
    expect(Math.hypot(s.x, s.z - halfWheelbase - tree.z)).toBeCloseTo(tree.r + 0.36, 2);
    for (let i = 0; i < fps * 2; i++) step(s, input, 1 / fps, move);
    expect(s.impact).toBe(hit);
    expect(s.speed).toBe(0);
    expect(impactMotion(s)).toBe(0);
    input.right = true;
    for (let i = 0; i < fps * 1.6; i++) step(s, input, 1 / fps, move);
    expect(s.x).toBeGreaterThan(0.8);
    expect(s.speed).toBeGreaterThan(1);
    expect(s.impact).toBe(hit);
  },
);

test('a high speed sweep stops at the first post regardless of cell boundaries or insertion order', () => {
  const { move, clear } = createCollision([tree, lamp]);
  const s = { ...startState(), mode: 'bike' };
  const result = move(s, 0, -16);
  expect(result.hit.material).toBe('metal');
  expect(s.z + result.z).toBeCloseTo(lamp.z + lamp.r + halfWheelbase + 0.36, 2);
  expect(clear(0, lamp.z)).toBe(false);
  expect(clear(1.3, lamp.z)).toBe(true);
  expect(clear(0, 0)).toBe(false);
  expect(clear(0, 300)).toBe(false);
});

test('a graze sheds speed and steers away, a clean pass keeps its heading', () => {
  const { move } = createCollision([lamp]);
  for (const side of [-1, 1]) {
    const s = { ...startState(), mode: 'bike', x: side * 0.46, speed: 5, z: 120.79 };
    step(s, newInputs(), 0.02, move);
    expect(s.speed).toBeGreaterThan(2);
    expect(s.speed).toBeLessThan(4.7);
    expect(s.yaw * side).toBeGreaterThan(0);
    expect(s.yaw + s.deflection).toBeCloseTo(0);
    expect(s.impact.material).toBe('metal');
    expect(s.impact.side * side).toBeLessThan(0);
    expect(impactMotion({ ...s, time: s.time + 0.1 })).toBeGreaterThan(0);
    for (let i = 0; i < 24; i++) step(s, newInputs(), 1 / 60, move);
    expect(Math.abs(s.deflection)).toBeLessThan(0.003);
    expect(move({ ...s, x: side * 0.51 }, 0, -2)).toEqual({ x: 0, z: -2 });
  }
});

test('walking slides around a post and stops at a second obstacle', () => {
  const { move } = createCollision([tree, { ...tree, x: 1.6 }]);
  const s = { ...startState(), x: 0.24 };
  const slide = move(s, 0, -9);
  expect(slide.x).toBeGreaterThan(0);
  for (const x of [0, 1.6])
    expect(Math.hypot(s.x + slide.x - x, s.z + slide.z - tree.z)).toBeGreaterThanOrEqual(0.86);
  expect(move({ ...s, x: 0, z: tree.z + 0.85 }, 0, 1).z).toBe(1);
});
