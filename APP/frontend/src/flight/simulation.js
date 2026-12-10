import { departure, groundAt, halfExtent, raceCenter, raceElevation, scenicApproach } from './region';

// Local +X is east, +Z is south. Bearings increase clockwise from north.
export const TAU = Math.PI * 2;
export const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const approach = (value, goal, rate, dt) => value + (goal - value) * (1 - Math.exp(-rate * dt));
const angleDiff = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const pilots = [
  { name: 'Mira', model: 'interceptor', color: '#b35532', pace: 84 },
  { name: 'Vega', model: 'coupe', color: '#537986', pace: 81 },
  { name: 'Ivo', model: 'interceptor', color: '#c1ad71', pace: 79 },
  { name: 'Sable', model: 'shuttle', color: '#567360', pace: 76 },
  { name: 'Kestrel', model: 'coupe', color: '#9b9791', pace: 74 },
];
const radiusX = 580, radiusZ = 475;
const arc = [0];
for (let i = 1; i <= 360; i++) {
  const a = i * TAU / 360, b = (i - 1) * TAU / 360;
  arc.push(arc[i - 1] + Math.hypot(radiusX * (Math.sin(a) - Math.sin(b)), radiusZ * (Math.cos(a) - Math.cos(b))));
}
export const courseLength = arc[360];
export function onCourse(metres, lane = 0) {
  const s = ((metres % courseLength) + courseLength) % courseLength;
  let lo = 0, hi = 360;
  while (lo + 1 < hi) {
    const middle = (lo + hi) >> 1;
    if (arc[middle] <= s) lo = middle;
    else hi = middle;
  }
  const a = (lo + (s - arc[lo]) / (arc[hi] - arc[lo])) * TAU / 360;
  const yaw = Math.atan2(radiusX * Math.cos(a), radiusZ * Math.sin(a));
  const x=raceCenter.x+radiusX*Math.sin(a), z=raceCenter.z+radiusZ*Math.cos(a);
  return { x: x + Math.cos(yaw) * lane, z: z + Math.sin(yaw) * lane, y: raceElevation(a), yaw };
}
export const obstacles = [0.105, 0.205, 0.32, 0.425, 0.535, 0.635, 0.755, 0.88, 0.94].map((fraction, i) => ({
  metres: fraction * courseLength, lane: [0, -15, 26, 0, 17, -27, 0, 12, -12][i],
}));
export function newFlight() {
  return {
    ...departure, bank: 0, speed: 0, throttle: 0,
    time: 0, waypoint: null, auto: false, race: null, nearest: null, nearestDistance: Infinity,
    notice: '', noticeUntil: 0, camera: 'chase', traffic: [], sound: false,
  };
}
export function notify(s, message) {
  s.notice = message;
  s.noticeUntil = s.time + 3;
}
export function raceStart(s) {
  s.returnPosition = { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
  Object.assign(s, onCourse(0, 0), { waypoint: null, auto: false, bank: 0, speed: 0, throttle: 62 });
  s.race = {
    countdown: 3, elapsed: 0, metres: 0, lane: 0, position: 6, hitUntil: 0, lastObstacle: -1, done: false,
    rivals: pilots.map((pilot, i) => ({ ...pilot, metres: 9 + (i % 3) * 11, lane: [-21, -9, 11, 23, 1][i], speed: 0 })),
  };
}
export function leaveRace(s) {
  if (s.returnPosition) Object.assign(s, s.returnPosition);
  Object.assign(s, { race: null, speed: 0, throttle: 0, bank: 0, returnPosition: null });
}
export function routeTo(s, stop, auto) {
  if (s.race) leaveRace(s);
  s.waypoint = stop;
  s.approach = null;
  s.scenicView = null;
  s.auto = auto;
  s.nearest = null;
}
export function updateTraffic(s) {
  // Separate commuter, maintenance and express corridors share the reservoir.
  for (let i = 0; i < 18; i++) {
    const sign = i % 2 === 0 ? 1 : -1;
    const t = i * 2.399 + s.time * sign * (0.035 + (i % 5) * 0.006);
    const rx = 245 + (i % 5) * 87, rz = 275 + (i % 4) * 80;
    s.traffic[i] = {
      x: Math.sin(t) * rx + ((i % 3) - 1) * 138, z: Math.cos(t) * rz + ((i % 5) - 2) * 45,
      y: 70 + (i % 6) * 12 + Math.sin(t * 2) * 3,
      yaw: Math.atan2(sign * rx * Math.cos(t), sign * rz * Math.sin(t)),
    };
  }
  // An arriving passenger shuttle passes the visitor's berth on its approach.
  const t = s.time * .056 + .36;
  s.traffic[0] = { x: -354+165*Math.sin(t), z: 521+85*Math.cos(t), y: 71+6*Math.sin(t),
    yaw: Math.atan2(165*Math.cos(t),85*Math.sin(t)) };
  for(let i=0;i<7;i++) {
    const phase=s.time*(.009+i*.0015)+i, x=Math.sin(phase)*(1250+i*375),z=Math.cos(phase)*(1700+i*285);
    s.traffic[18+i]={x,z,y:Math.max(65,groundAt(x,z)+82+i*4),yaw:Math.atan2((1250+i*375)*Math.cos(phase),(1700+i*285)*Math.sin(phase))};
  }
  for (const craft of s.traffic) {
    const separation = Math.hypot(s.x-craft.x,s.z-craft.z);
    if (separation<62 && Math.abs(s.y-craft.y)<20) {
      const avoidance=(1-separation/62)*Math.min(1,(20-Math.abs(s.y-craft.y))/10);
      craft.y += (craft.y>=s.y?1:-1)*avoidance*12;
    }
  }
}
function tickRace(s, input, dt) {
  const r = s.race;
  if (r.done) return;
  if (r.countdown > 0) {
    Object.assign(s,onCourse(0));
    r.countdown = Math.max(0, r.countdown - dt);
    return;
  }
  r.elapsed += dt;
  s.throttle = clamp(s.throttle + (Number(input.up) - Number(input.down)) * 46 * dt, 0, 99);
  s.speed = approach(s.speed, s.throttle, 1.15, dt);
  const lateral = Number(input.right) - Number(input.left);
  const oldLane = r.lane;
  r.lane = clamp(r.lane + lateral * 34 * dt, -31, 31);
  s.bank = approach(s.bank, -(r.lane - oldLane) / dt * 0.013 - 0.08, 4, dt);
  const previous = r.metres;
  r.metres += s.speed * dt;
  r.rivals.forEach((rival, i) => {
    if(rival.metres>=courseLength){
      rival.speed=approach(rival.speed,0,1.1,dt);
      rival.metres+=rival.speed*dt;
      return;
    }
    const ahead = obstacles.find(item => item.metres > rival.metres - 12 && item.metres < rival.metres + 135);
    let lane = [-22, -11, 0, 12, 23][i] + Math.sin(r.elapsed * 0.24 + i) * 5;
    if (ahead && Math.abs(ahead.lane - lane) < 13) lane = ahead.lane + (ahead.lane >= 0 ? -19 : 19);
    rival.lane = approach(rival.lane, lane, 1.8, dt);
    rival.speed = approach(rival.speed, rival.pace + 4 * Math.sin(r.elapsed * 0.48 + i), 1.05, dt);
    rival.metres += rival.speed * dt;
  });
  obstacles.forEach((item, i) => {
    if (r.lastObstacle !== i && previous <= item.metres + 7 && r.metres >= item.metres - 7 && Math.abs(r.lane - item.lane) < 10) {
      r.lastObstacle = i;
      s.speed *= 0.39;
      s.throttle *= 0.70;
      const side = Math.sign(r.lane - item.lane) || (item.lane >= 0 ? -1 : 1);
      const escape = item.lane + side * 11;
      r.lane = Math.abs(escape) <= 31 ? escape : item.lane - side * 11;
      r.hitUntil = r.elapsed + 1.4;
      notify(s, 'Pylon contact · recover throttle');
    }
  });
  if (r.elapsed > r.hitUntil && r.rivals.some(other => Math.abs(other.metres - r.metres) < 7 && Math.abs(other.lane - r.lane) < 4)) {
    s.speed *= 0.75;
    r.hitUntil = r.elapsed + 1.6;
    notify(s, 'Traffic contact · change lane');
  }
  Object.assign(s, onCourse(r.metres, r.lane));
  r.position = 1 + r.rivals.filter(other => other.metres > r.metres).length;
  if (r.metres >= courseLength) { r.done = true; return { finished: true }; }
}
export function tick(s, input, dt, stops) {
  s.time += dt;
  updateTraffic(s);
  if (s.race) return tickRace(s, input, dt);
  if (s.scenicView && (input.up || input.down || input.left || input.right || input.climb || input.descend)) s.scenicView=null;
  if (s.auto && (input.left || input.right || input.up || input.down || input.climb || input.descend)) {
    s.auto = false; notify(s, 'Manual control');
  }
  let turn = Number(input.right) - Number(input.left);
  if (s.auto && s.waypoint) {
    const scenic=s.waypoint.kind==='Scenery';
    if(scenic && !s.approach)s.approach=scenicApproach(s.waypoint);
    const destination=scenic?s.approach:s.waypoint;
    const gap = distance(s,destination);
    const bearing = Math.atan2(destination.x - s.x, s.z - destination.z);
    const error = angleDiff(bearing, s.yaw);
    turn = clamp(error * 2.25, -1, 1);
    s.throttle = Math.min(175, Math.max(12, gap * 0.65)) * Math.max(0.06, Math.cos(error));
    const approachFloor=Math.max(0,groundAt(s.x+Math.sin(bearing)*80,s.z-Math.cos(bearing)*80));
    const cruise=Math.max(90,approachFloor+85);
    const blend=scenic?clamp((185-gap)/140,0,1):0;
    s.y = approach(s.y, scenic?cruise*(1-blend)+destination.y*blend:cruise, 1.6, dt);
    if (gap < (scenic?12:28)) {
      const stop=s.waypoint, id=stop.id;
      Object.assign(s, { auto: false, waypoint: null, speed: 0, throttle: 0, bank: 0 });
      if(id==='launch')Object.assign(s,departure);
      if(scenic){s.scenicView=stop;s.yaw=Math.atan2(stop.x-s.x,s.z-stop.z);}
      return { arrived: id };
    }
  } else {
    s.throttle = clamp(s.throttle + (Number(input.up) - Number(input.down)) * 45 * dt, 0, 155);
    s.y = clamp(s.y + (Number(input.climb) - Number(input.descend)) * dt * 75, 70, 3100);
  }
  s.speed = approach(s.speed, s.throttle, 1.8, dt);
  s.yaw += turn * dt * 1.1;
  s.bank = approach(s.bank, -turn * 0.47, 4, dt);
  s.x += Math.sin(s.yaw) * s.speed * dt;
  s.z -= Math.cos(s.yaw) * s.speed * dt;
  const ground=groundAt(s.x,s.z);
  const ahead=groundAt(s.x+Math.sin(s.yaw)*s.speed*.7,s.z-Math.cos(s.yaw)*s.speed*.7);
  const floor=Math.max(70,ground+30);
  s.y=Math.max(floor,approach(s.y,Math.max(s.y,ahead+36),3,dt));
  const courseX=(s.x-raceCenter.x)/580,courseZ=(s.z-raceCenter.z)/475;
  if(Math.abs(Math.hypot(courseX,courseZ)-1)<.12){
    const deck=raceElevation(Math.atan2(courseX,courseZ));
    if(s.y>deck-18)s.y=Math.max(s.y,deck+5);
  }
  if (Math.abs(s.x) > halfExtent || Math.abs(s.z) > halfExtent) {
    s.x = clamp(s.x, -halfExtent, halfExtent); s.z = clamp(s.z, -halfExtent, halfExtent);
    s.throttle = Math.min(s.throttle, 12); notify(s, 'Edge of chart · turn back or select the starting point');
  }
  s.nearest = stops.reduce((best, stop) => !best || distance(s, stop) < distance(s, best) ? stop : best, null);
  s.nearestDistance = s.nearest ? distance(s, s.nearest) : Infinity;
  if(s.waypoint && !s.auto && !byPortfolioKind(s.waypoint.kind) && distance(s,s.waypoint)<34) {
    const id=s.waypoint.id;s.waypoint=null;
    if(id==='launch')Object.assign(s,departure,{speed:0,throttle:0,bank:0});
    return {arrived:id};
  }
}
const byPortfolioKind = kind => !['Home','Race','Scenery'].includes(kind);
export const idleInput = () => ({ up: false, down: false, left: false, right: false, climb: false, descend: false });
export function instruments(s) {
  return {
    x: s.x, z: s.z, yaw: s.yaw, altitude: Math.round(s.y), speed: Math.round(s.speed * 3.6),
    heading: (Math.round(s.yaw * 180 / Math.PI) % 360 + 360) % 360,
    auto: s.auto, waypoint: s.waypoint?.id, distance: s.waypoint ? Math.round(distance(s, s.waypoint)) : null,
    near: s.nearestDistance < 82 ? s.nearest?.id : null, camera: s.camera, traffic: s.traffic,
    notice: s.noticeUntil > s.time ? s.notice : '',
    race: s.race ? { countdown: Math.ceil(s.race.countdown), elapsed: s.race.elapsed, position: s.race.position,
      progress: Math.min(100, s.race.metres / courseLength * 100), rivals: s.race.rivals.map(r => ({ ...onCourse(r.metres, r.lane), name: r.name })) } : null,
  };
}
export const formatTime = seconds => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
