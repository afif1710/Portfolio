import * as T from 'three';
import {
  entrance,
  trails,
  falls,
  chimes,
  launchField,
  court,
  route,
  stones,
  stoneAt,
  walkingHeight,
  deckLevel,
  distance,
} from './layout';
import {
  startState,
  newInputs,
  step,
  balloonRide,
  visit,
  nearby,
  mount,
  setTrip,
  destination,
  instrument,
} from './motion';
import { createCollision } from './collision';
import { makeLandmarks } from './landmarks';
import { startDemo, act, demoView, hitControl } from './demos';

function build() {
  const scene = new T.Scene(),
    structures = { colliders: [], lanterns: [] };
  const mat = new T.MeshStandardMaterial();
  const landmarks = makeLandmarks(
    scene,
    { maps: { lawn: null, gravel: null }, wood: mat, sand: mat, rock: mat, stone: mat },
    { dusk: { value: 0 } },
    structures,
  );
  return { scene, landmarks, ...createCollision(structures.colliders) };
}
const model = build();
const advance = (s, frames, input = newInputs()) => {
  for (let i = 0; i < frames; i++) step(s, input, 1 / 60, model.move);
};
test.each(trails)('the $id stop has a dry accessible connection to the main path', (site) => {
  const path = route(entrance, site);
  expect(path[path.length - 1]).toBe(site);
  expect(distance(path[path.length - 2], site.anchor)).toBeLessThan(1);
  expect(model.clear(site.x, site.z)).toBe(true);
  const p = site.local(site.x, site.z);
  expect(p.x).toBeCloseTo(0);
  const s = startState();
  visit(s, site, 'bike');
  model.landmarks.update(s, false);
  expect(model.scene.children.some((node) => node.visible)).toBe(true);
  const input = { ...newInputs(), forward: true };
  advance(s, 94, input);
  expect(site.local(s.x, s.z).z).toBeLessThan(p.z - 1.4);
});
test('the bridge follows the timber deck and the rails stop sideways travel', () => {
  const s = startState();
  visit(s, falls);
  const input = { ...newInputs(), forward: true };
  advance(s, 313, input);
  const q = falls.local(s.x, s.z);
  expect(Math.abs(q.z)).toBeLessThan(0.4);
  expect(walkingHeight(s.x, s.z)).toBeCloseTo(falls.base + deckLevel(q.z));
  s.yaw += Math.PI / 2;
  advance(s, 180, input);
  expect(falls.local(s.x, s.z).x).toBeLessThan(1);
});
test('the courtyard gate admits a bicycle, the stone basin stops it', () => {
  const s = startState();
  visit(s, court, 'bike');
  advance(s, 368, { ...newInputs(), forward: true });
  const z = court.local(s.x, s.z).z;
  expect(z).toBeGreaterThan(1.75);
  expect(z).toBeLessThan(3);
});
test.each(['walk', 'bike'])('each musical stone sounds once moving straight across by %s', (mode) => {
  const s = startState();
  visit(s, chimes, mode);
  const input = { ...newInputs(), forward: true };
  const notes = new Set();
  for (let i = 0; i < 420; i++) {
    step(s, input, 1 / 60, model.move);
    if (s.chime) notes.add(s.chime);
  }
  expect(Array.from(notes, (k) => k.index)).toEqual(stones.map((p) => p.index));
  for (const p of stones) expect(stoneAt(p.x, p.z)).toBe(p.index);
  visit(s, stones[1]);
  advance(s, 1);
  const held = s.chime;
  advance(s, 90);
  expect(s.chime).toBe(held);
});
test('the balloon stays above the trees and auto lands without cycling or ground interaction', () => {
  const s = startState();
  visit(s, launchField, 'bike');
  expect(nearby(s)).toBe(launchField);
  balloonRide(s);
  const input = { ...newInputs(), forward: true, left: true };
  advance(s, 47 * 60, input);
  expect(instrument(s).altitude).toBe(64);
  expect(Math.hypot(s.x, s.z)).toBeLessThan(26);
  expect(nearby(s)).toBe(launchField);
  mount(s, model.clear);
  expect(s.mode).toBe('walk');
  advance(s, 47 * 60 + 2);
  expect(s.flight).toBeNull();
  expect(distance(s, launchField)).toBeLessThan(0.01);
});
test('the reduced-motion view stays still and map, land and navigate each exit safely', () => {
  const s = startState();
  visit(s, launchField);
  balloonRide(s, true);
  const pos = { x: s.x, z: s.z };
  advance(s, 95 * 60);
  expect(distance(s, pos)).toBe(0);
  balloonRide(s);
  expect(s.flight).toBeNull();
  balloonRide(s);
  setTrip(s, falls);
  expect(s.flight).toBeNull();
  expect(s.trip.point).toBe(falls);
  balloonRide(s);
  destination(s, court);
  expect(s.flight).toBeNull();
  expect(distance(s, court)).toBe(0);
});
test('the physical panel has two distinct targets and an inactive margin', () => {
  expect(hitControl({ x: 0.26, y: 0.15 })).toBe(0);
  expect(hitControl({ x: 0.72, y: 0.15 })).toBe(1);
  expect(hitControl({ x: 0.72, y: 0.75 })).toBe(-1);
});
test.each(['typehue', 'algosort', 'billdesk', 'calchub', 'prompt-to-layout', 'craftedweb'])(
  'both controls change %s',
  (id) => {
    const d = startDemo(id);
    expect(demoView(act(d, 0))).not.toEqual(demoView(d));
    expect(demoView(act(d, 1))).not.toEqual(demoView(d));
  },
);
test('the previews compute their results', () => {
  let d = startDemo('algosort');
  for (let i = 0; i < 7; i++) d = act(d, 0);
  expect(d.bars).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  expect(demoView(act(act(startDemo('billdesk'), 0), 1)).heading).toBe('$120.00');
  expect(demoView(act(startDemo('calchub'), 0)).heading).toContain('1.24 mi');
});
