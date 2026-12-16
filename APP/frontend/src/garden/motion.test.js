import { byId, destinations, distance, docks, entrance, route, shoreDistance, stops } from './layout';
import {
  destination,
  dragView,
  instrument,
  land,
  launch,
  mount,
  nearby,
  newInputs,
  setTrip,
  startState,
  step,
  visit,
} from './motion';

const free = (_, x, z) => ({ x, z });

test.each([30, 60, 120])('pointer motion settles to the same angles at %i fps', (fps) => {
  const s = startState(),
    input = newInputs();
  s.dragging = true;
  dragView(s, 100, 50);
  step(s, input, 1 / fps, free);
  expect(s.yaw).toBeLessThan(0);
  expect(s.yaw).toBeGreaterThan(-0.42);
  for (let frame = 1; frame < fps; frame++) step(s, input, 1 / fps, free);
  expect(s.yaw).toBeCloseTo(-0.42, 5);
  expect(s.pitch).toBeCloseTo(0.168, 5);
  dragView(s, 100, 50);
  visit(s, entrance, 'bike');
  step(s, input, 1 / fps, free);
  expect(s.look).toEqual(0);
  dragView(s, 100, -50, true);
  expect(s.look).toBeCloseTo(-0.42, 5);
  expect(s.yaw).toBe(0);
  launch(s, docks[0]);
  dragView(s, 100, -50);
  expect(s.look).toBeCloseTo(-0.42, 5);
  expect(s.yaw).toBe(docks[0].boatYaw);
});
function drive(s, seconds, keys = {}) {
  const input = { ...newInputs(), ...keys };
  for (let i = 0; i < seconds * 60; i++) step(s, input, 1 / 60, free);
}
test('every marked destination has a dry connected path from the gate', () => {
  for (const p of destinations) {
    const line = route(entrance, p);
    expect(line.at(-1)).toBe(p);
    expect(distance(entrance, line[0])).toBeLessThan(2);
    expect(line.every((a) => shoreDistance(a.x, a.z) > 0.9)).toBe(true);
    expect(line.every((a, i) => !i || distance(line[i - 1], a) < 37)).toBe(true);
  }
});
test('cycle from the entrance to the pond, board, row and reverse', () => {
  const s = startState();
  visit(s, entrance, 'bike');
  drive(s, 14, { forward: true });
  expect(nearby(s)).toBe(docks[0]);
  expect(shoreDistance(s.x, s.z)).toBeGreaterThan(0);
  launch(s, docks[0]);
  const start = s.z;
  drive(s, 3, { forward: true });
  expect(s.z).toBeLessThan(start);
  drive(s, 3, { back: true });
  expect(instrument(s).reverse).toBe(true);
  drive(s, 10, { back: true });
  expect(shoreDistance(s.x, s.z)).toBeLessThan(-1.74);
  land(s, docks[0]);
  expect(s.mode).toBe('walk');
  mount(s, () => true);
  expect(s.mode).toBe('bike');
  mount(s, () => true);
  expect(s.mode).toBe('walk');
});
for (const from of docks)
  for (const to of docks) {
    if (from === to) continue;
    test('assisted crossing from ' + from.title + ' to ' + to.title, () => {
      const s = startState();
      launch(s, from);
      setTrip(s, to);
      s.auto = true;
      drive(s, 85);
      expect(s.mode).toBe('walk');
      expect(nearby(s)).toBe(to);
    });
  }
test('manual steering cancels assistance and stays in the boat', () => {
  const s = startState();
  launch(s, docks[0]);
  setTrip(s, docks[2]);
  s.auto = true;
  drive(s, 1, { right: true });
  expect(s.auto).toBe(false);
  expect(s.mode).toBe('boat');
  expect(s.yaw).toBeGreaterThan(0.5);
});
test('the oar phase never changes camera travel, including in reverse', () => {
  const a = startState(),
    b = startState();
  launch(a, docks[0]);
  launch(b, docks[0]);
  b.stroke = Math.PI;
  for (const keys of [{ forward: true }, { right: true }, { back: true }, { brake: true }]) {
    drive(a, 2, keys);
    drive(b, 2, keys);
    expect(a.boat).toEqual(b.boat);
    expect(a.boat).toEqual({ x: a.x, z: a.z, yaw: a.yaw });
    expect(a.speed).toEqual(b.speed);
    expect(a.pitch).toBe(0);
    expect(a.look).toBe(0);
  }
});
test.each([30, 60, 120])('steady rowing has no periodic speed dips at %i fps', (fps) => {
  const s = startState();
  launch(s, docks[0]);
  const input = { ...newInputs(), forward: true };
  for (let i = 0; i < fps * 8; i++) {
    const previous = s.speed;
    const n = Math.ceil(1 / fps / 0.022);
    for (let j = 0; j < n; j++) step(s, input, 1 / (fps * n), free);
    expect(s.speed).toBeGreaterThanOrEqual(previous);
    expect(s.yaw).toBeCloseTo(docks[0].boatYaw, 8);
  }
  expect(s.speed).toBeGreaterThan(3.4);
});
test('visiting a stop never opens an exhibit or changes it into a popup', () => {
  const s = startState();
  for (const p of stops) {
    destination(s, p);
    expect(nearby(s)).toEqual(p);
    expect(s.focus).toBeNull();
  }
  destination(s, byId.home);
  expect(distance(s, entrance)).toBe(0);
});
test('ten minutes of varied pedalling, steering and braking stays inside the grounds', () => {
  const s = startState();
  visit(s, entrance, 'bike');
  for (let i = 0; i < 600; i++) {
    drive(s, 1, { forward: i % 8 !== 0, brake: i % 9 === 0, right: i % 13 === 0, left: i % 7 === 0 });
    expect(Math.hypot(s.x / 360, s.z / 265)).toBeLessThan(1);
    expect(shoreDistance(s.x, s.z)).toBeGreaterThan(0.89);
    expect(s.speed).toBeLessThanOrEqual(6.45);
    expect(s.bike).toEqual({ x: s.x, z: s.z, yaw: s.yaw });
  }
});
test('park, reclaim the same bike, then walk backwards on each path', () => {
  const s = startState();
  for (const p of stops) {
    visit(s, p, 'bike');
    mount(s, () => true);
    expect(s.mode).toBe('walk');
    mount(s, () => true);
    expect(distance(s, p)).toBeLessThan(0.01);
    mount(s, () => true);
    drive(s, 1, { back: true });
    expect(s.speed).toBeLessThan(0);
    expect(distance(s, p)).toBeGreaterThan(1);
  }
});
test('a guided boat can start from the open water at a different heading', () => {
  for (const p of docks) {
    const s = startState();
    launch(s, docks[0]);
    Object.assign(s, { x: 10, z: -10, yaw: 2.4 });
    setTrip(s, p);
    s.auto = true;
    drive(s, 75);
    expect(s.mode).toBe('walk');
    expect(s.moored).toBe(p.id);
  }
});
