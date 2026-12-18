import { movementSounds, rememberSound, soundEnabled } from './sound';
import { impactBuffer } from './impact';
import { startState } from './motion';
import { layout } from './layout';

function garden(mode = 'walk') {
  const s = { ...startState(), mode };
  const events = [];
  const mix = {};
  const world = {
    craft: { impacts: [] },
    wildlife: { nearbyPerch: () => ({ x: 12, z: 125 }) },
    flowers: { brushAt: jest.fn() },
  };
  const score = movementSounds(
    (name, gain, pan, rate) => events.push({ name, gain, pan, rate }),
    (name, gain, rate) => (mix[name] = { gain, rate }),
  );
  const tick = (changes, night = false, dt = 0.05) => {
    Object.assign(s, changes);
    s.time += dt;
    score(s, world, night, s.time);
  };
  const calls = (name) => events.filter((e) => e.name === name);
  return { s, world, mix, tick, calls };
}

test('sound starts enabled, and only an explicit mute persists', () => {
  expect(soundEnabled()).toBe(true);
  rememberSound(false);
  expect(soundEnabled()).toBe(false);
  rememberSound(true);
  expect(soundEnabled()).toBe(true);
});

test('contact sounds follow the side, material and force of a fresh hit, once per strike', () => {
  const { s, tick, calls } = garden('bike');
  tick({ impact: { time: s.time, force: 0.93, material: 'metal', side: -0.4 } });
  tick({});
  tick({});
  expect(calls('hit-metal')).toHaveLength(1);
  expect(calls('hit-metal')[0].pan).toBeLessThan(0);
  tick({ impact: { time: s.time, force: 0.19, material: 'wood', side: 0.4 } });
  expect(calls('hit-wood')[0].gain).toBeLessThan(calls('hit-metal')[0].gain);
  expect(calls('hit-wood')[0].pan).toBeGreaterThan(0);
  tick({ impact: { time: s.time - 1, force: 1, material: 'stone', side: 0 } });
  expect(calls('hit-stone')).toHaveLength(0);
});

test('the metal post rings out longer than timber and all impact tails settle', () => {
  const ctx = {
    createBuffer: (_, n) => {
      const samples = new Float32Array(n);
      return { getChannelData: () => samples };
    },
  };
  const tail = (material) => {
    const samples = impactBuffer(ctx, material).getChannelData(0);
    expect(Math.max(...samples.map(Math.abs)) * 0.55).toBeLessThan(1);
    expect(Math.max(...samples.slice(-200).map(Math.abs))).toBeLessThan(0.003);
    return Math.max(...samples.slice(4800).map(Math.abs));
  };
  expect(tail('metal')).toBeGreaterThan(tail('wood') * 3);
  expect(tail('stone')).toBeLessThan(0.005);
});

test('steps follow actual distance and ground, ignoring jumps, turns and resting', () => {
  const { tick, calls } = garden();
  tick({});
  tick({ z: 124.6, speed: 2 });
  tick({ z: 123.8 });
  tick({ x: 22 });
  tick({ yaw: 1 });
  expect(calls('path')).toHaveLength(2);
  expect(calls('path')[0].pan * calls('path')[1].pan).toBeLessThan(0);
  expect(layout.pathDistance(22, 123.3, true)).toBeGreaterThan(0);
  tick({ z: 123.3 });
  tick({ seated: {}, z: 122.4 });
  expect(calls('grass')).toHaveLength(1);
});

test('a moving bicycle brushes real stems sparingly and falls silent when stopped', () => {
  const { tick, calls, world, mix } = garden('bike');
  tick({});
  tick({ z: 124.8, speed: 3, pedaling: true });
  const pedal = mix.gears;
  expect(calls('brush')).toHaveLength(0);
  world.flowers.brushAt.mockImplementation((x, z) => ({ x: x + 0.3, z }));
  for (let frame = 0; frame < 41; frame++) tick({ z: 124.5 - frame * 0.3, speed: 6, pedaling: false });
  const count = calls('brush').length;
  expect(count).toBeGreaterThanOrEqual(3);
  expect(count).toBeLessThanOrEqual(5);
  expect(calls('brush')[0].pan).toBeGreaterThan(0);
  expect(calls('path')).toHaveLength(0);
  expect(mix.gears.gain).toBeGreaterThan(pedal.gain);
  expect(mix.tyres.gain).toBeGreaterThan(0);
  tick({ speed: 0 });
  tick({ x: 44 });
  expect(calls('brush')).toHaveLength(count);
  expect(mix.gears.gain + mix.tyres.gain).toBe(0);
});

test('one splash per actual blade entry, including independent steering strokes', () => {
  const { s, tick, world, mix, calls } = garden('boat');
  tick({ z: 0 });
  const blade = { x: -1, y: 0, z: s.time, w: 0.8 };
  world.craft.impacts.push(blade);
  tick({});
  tick({});
  expect(calls('oar')).toHaveLength(1);
  expect(calls('oar')[0].pan).toBeLessThan(0);
  tick({});
  blade.z = s.time;
  tick({});
  expect(calls('oar')).toHaveLength(2);
  expect(calls('wood')).toHaveLength(1);
  expect(mix.shore.gain).toBeGreaterThan(0);
  tick({ mode: 'walk', z: 125 });
  expect(mix.shore.gain).toBe(0);
});

test('the nearest perch changes stereo side with the listener and goes quiet at night', () => {
  const { tick, calls } = garden();
  tick({});
  tick({ look: Math.PI }, false, 12);
  expect(calls('bird')[0].pan).toBeGreaterThan(0);
  expect(calls('bird')[1].pan).toBeLessThan(0);
  tick({}, true, 12);
  expect(calls('bird')).toHaveLength(2);
  expect(calls('cricket')).toHaveLength(1);
});
