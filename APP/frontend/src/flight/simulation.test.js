import { readFileSync } from 'fs';
import { resolve } from 'path';
import { courseLength, idleInput, leaveRace, newFlight, obstacles, onCourse, raceStart, routeTo, tick } from './simulation';
import { stops } from './catalog';
import { departure, groundAt, homePoint, loadHeights, scenicSites } from './region';

const dt = 1 / 60;
beforeAll(async () => {
  const survey=readFileSync(resolve(__dirname,'../../public/cloudline/valley/relief.bin'));
  const fetch=global.fetch;
  global.fetch=async()=>({ok:true,arrayBuffer:async()=>survey.buffer.slice(survey.byteOffset,survey.byteOffset+survey.byteLength)});
  try { await loadHeights(); } finally {global.fetch=fetch;}
});

test('regional routes clear the surveyed terrain and return to the exact starting berth', () => {
  const craft=newFlight(), input=idleInput();
  for(const destination of [...scenicSites,homePoint]){
    routeTo(craft,destination,true);
    let arrived, clearance=Infinity;
    for(let frame=0;frame<4000 && !arrived;frame++){
      arrived=tick(craft,input,1/30,stops);
      clearance=Math.min(clearance,craft.y-groundAt(craft.x,craft.z));
    }
    expect(arrived?.arrived).toBe(destination.id);
    expect(clearance).toBeGreaterThanOrEqual(29.9);
  }
  expect(craft).toMatchObject(departure);
});

test('both edges of the dedicated race deck clear the ground around its entire lap', () => {
  let clearance=Infinity;
  for(let i=0;i<480;i++)for(const lane of [-36,0,36]){
    const point=onCourse(courseLength*i/480,lane);
    clearance=Math.min(clearance,point.y-3.2-groundAt(point.x,point.z));
  }
  expect(clearance).toBeGreaterThan(2);
});

test('autopilot can turn through a full approach and dock at every station in succession', () => {
  const craft = newFlight();
  const input = idleInput();
  for (const stop of stops) {
    routeTo(craft, stop, true);
    let arrival;
    for (let frame = 0; frame < 60 * 85 && !arrival; frame++) arrival = tick(craft, input, dt, stops);
    expect(arrival?.arrived).toBe(stop.id);
    expect(Math.hypot(stop.x - craft.x, stop.z - craft.z)).toBeLessThan(28);
    expect(craft.speed).toBe(0);
  }
});

test('manual input takes control of the craft and preserves the selected destination', () => {
  const craft = newFlight();
  routeTo(craft, stops[0], true);
  tick(craft, { ...idleInput(), right: true, climb: true }, dt, stops);
  expect(craft.auto).toBe(false);
  expect(craft.waypoint.id).toBe(stops[0].id);
  expect(craft.y).toBeGreaterThan(70);
});

test('the race allows a clean pass to first, counts one lap and restores the departure position', () => {
  const craft = newFlight(), origin = { x: craft.x, z: craft.z, y: craft.y, yaw: craft.yaw };
  raceStart(craft);
  const input = { ...idleInput(), up: true, right: true };
  for (let n = 0; n < 120; n++) tick(craft, input, dt, stops);
  expect(craft.race.metres).toBe(0);
  let event;
  for (let n = 0; n < 6000 && !event; n++) {
    const next = obstacles.find(pylon => pylon.metres > craft.race.metres - 12);
    input.right = !next || next.lane <= 0;
    input.left = !input.right;
    event = tick(craft, input, dt, stops);
  }
  expect(event).toEqual({ finished: true });
  expect(craft.race.position).toBe(1);
  expect(craft.race.metres).toBeGreaterThanOrEqual(courseLength);
  expect(craft.race.elapsed).toBeGreaterThan(courseLength / 100);
  leaveRace(craft);
  expect(craft.race).toBeNull();
  expect(craft).toMatchObject(origin);
});

test('contact with the same pylon costs speed once', () => {
  const craft = newFlight(), pylon = obstacles[0];
  raceStart(craft);
  Object.assign(craft.race, { countdown: 0, metres: pylon.metres - 3, lane: pylon.lane });
  Object.assign(craft, { speed: 90, throttle: 90 });
  tick(craft, idleInput(), dt, stops);
  const hitSpeed = craft.speed;
  expect(hitSpeed).toBeLessThan(40);
  tick(craft, idleInput(), dt, stops);
  expect(craft.speed).toBeGreaterThanOrEqual(hitSpeed);
});
