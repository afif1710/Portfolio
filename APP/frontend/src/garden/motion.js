import { findLibraryAction,libraryArea } from './library';
import {
  bearing,
  byId,
  clamp,
  distance,
  docks,
  entrance,
  heading,
  gazebos,
  height,
  launchField,
  library,
  stoneAt,
  perimeter,
  route,
  shoreDistance,
  stops,
} from './layout';

export const newInputs = () => ({
  forward: false,
  back: false,
  left: false,
  right: false,
  brake: false,
  pace: 0,
  turn: 0,
});
export function startState() {
  const first = docks[0];
  return {
    x: 0,
    z: 125,
    yaw: 0,
    mode: 'walk',
    time: 0,
    speed: 0,
    steer: 0,
    stroke: 0,
    rowing: 0,
    pedaling: false,
    impact: null,
    deflection: 0,
    bike: { x: 2.12, z: 121.4, yaw: -0.85 },
    boat: { x: first.boatX, z: first.boatZ, yaw: first.boatYaw },
    look: 0,
    pitch: 0,
    panX: 0,
    panY: 0,
    trip: null,
    message: '',
    until: 0,
    flight: null,
    volume:null, reading:null,inspect:false,libraryWalk:null,
    stone: -1,
    demo: null,
    seated: null,
    moored: first.id,
    auto: false,
    focus: null,
  };
}
export const damp = (x, target, rate, dt) => x + (target - x) * (1 - Math.exp(-dt * rate));
const pose = (p) => ({ x: p.x, z: p.z, yaw: p.yaw });
export function note(s, copy) {
  s.message = copy;
  s.until = s.time + 3;
}
export function stopMotion(s) {
  Object.assign(s, {
    speed: 0,
    libraryWalk:null,
    steer: 0,
    rowing: 0,
    pedaling: false,
    impact: null,
    deflection: 0,
    auto: false,
    cruise: 0,
    panX: 0,
    panY: 0,
    look: 0,
    pitch: 0,
  });
}
export function visit(s, p, mode = 'walk') {
  stopMotion(s);
  Object.assign(s, pose(p), {
    mode,
    flight: null,
    volume:null,reading:null,inspect:false,
    stone: -1,
    chime: null,
    demo: null,
    seated: null,
    trip: null,
    focus: null,
    message: '',
    stationary: 0,
  });
  // Frame the roof as well as the entrance on a map visit. Normal look
  // controls resume immediately, and pedalling eases the gaze back down.
  if (p.kind === 'gazebo') s.pitch = mode === 'bike' ? 0.21 : 0.165;
  if (p.kind === 'trail') s.pitch = { library:.18, court: 0.22, balloon: 0.41, stones: -0.34, falls: 0.08 }[p.id];
  if (p.kind === 'trail' && p !== launchField) note(s, p.caption);
  if (mode === 'bike') s.bike = pose(s);
}
// The back cushion faces out through the open bay. Stand in the middle
// of the aisle so a visitor can leave without clipping the seat or table.
export function rest(s, site) {
  if (s.mode === 'boat' || s.seated || site?.kind !== 'gazebo') return;
  if (s.mode === 'bike') {
    // Leave the bicycle along the verge of the approach.
    const z = site.length - site.pathWidth * 0.5 - 0.7;
    s.bike = {
      x: site.center.x - z * site.sin + 1.36 * site.cos,
      z: site.center.z + z * site.cos + 1.36 * site.sin,
      yaw: site.yaw,
    };
  }
  visit(s, {
    x: site.center.x + (site.bench - 0.12) * site.sin,
    z: site.center.z - (site.bench - 0.12) * site.cos,
    yaw: site.yaw + Math.PI,
  });
  s.seated = site;
  s.pitch = 0.035;
}
export function stand(s) {
  if (!s.seated) return;
  const { center, yaw } = s.seated;
  visit(s, { ...center, yaw: yaw + Math.PI });
}
export function mount(s, canStand) {
  if (s.seated || s.flight || s.reading || s.volume || (s.mode==='walk'&&libraryArea(s)==='inside'))return;
  if (s.mode === 'boat') return;
  if (s.mode === 'bike') {
    const pos = pose(s);
    for (const side of [-1, 1]) {
      const x = s.x + Math.cos(s.yaw) * side * 0.9,
        z = s.z + Math.sin(s.yaw) * side * 0.9;
      if (canStand(x, z)) {
        visit(s, { x, z, yaw: s.yaw }, 'walk');
        s.bike = pos;
        return;
      }
    }
    note(s, 'Move onto a wider stretch to park');
    return;
  }
  const pos = distance(s, s.bike) < 2.8 ? s.bike : s;
  visit(s, pos, 'bike');
}
export function launch(s, dock) {
  if (s.mode === 'bike') {
    s.bike = { x: dock.x + Math.cos(dock.yaw) * 1.6, z: dock.z + Math.sin(dock.yaw) * 1.6, yaw: dock.yaw };
  }
  visit(s, { x: dock.boatX, z: dock.boatZ, yaw: dock.boatYaw }, 'boat');
  s.boat = pose(s);
  s.moored = dock.id;
  s.lastDock = dock.id;
  s.stroke = 0;
}
export function land(s, dock) {
  s.boat = { x: dock.boatX, z: dock.boatZ, yaw: dock.boatYaw };
  s.moored = dock.id;
  visit(s, { x: dock.x, z: dock.z, yaw: dock.yaw + Math.PI });
  note(s, 'Moored at ' + dock.title.toLowerCase());
}
export function destination(s, point) {
  if (s.mode === 'boat') land(s, byId[s.lastDock] || docks[0]);
  visit(s, point, s.mode);
  if (point.id === 'home' && s.mode === 'walk') s.bike = { x: 2.12, z: 121.4, yaw: -0.85 };
}
export function crossing(s, point) {
  const outside = (d) => ({ x: d.boatX + Math.sin(d.boatYaw) * 9, z: d.boatZ - Math.cos(d.boatYaw) * 9 });
  const current = docks.find((d) => Math.hypot(s.x - d.boatX, s.z - d.boatZ) < 8);
  const line = [];
  if (current && current !== point) line.push(outside(current));
  const target = { x: point.boatX, z: point.boatZ };
  if (distance(s, target) > 10) line.push(outside(point));
  line.push(target);
  return line;
}
export function setTrip(s, point) {
  if(s.reading)standFromDesk(s);
  if (s.flight) visit(s, launchField);
  stand(s);
  const line = s.mode === 'boat' ? crossing(s, point) : route(s, point);
  s.trip = { point, line };
}
function remaining(s) {
  if (!s.trip) return 0;
  const { line } = s.trip;
  let d = distance(s, line[0]);
  for (let j = 1; j < line.length; j++) d += distance(line[j - 1], line[j]);
  return d;
}
function guide(s) {
  if (!s.trip) return;
  const { point, line } = s.trip;
  const gap = distance(s, line[0]);
  if (s.mode === 'boat') {
    if (line.length > 1 && gap < 3.15) line.shift();
    else if (line.length === 1 && gap < 4) {
      s.trip = null;
      if (s.auto) land(s, point);
    }
    return;
  }
  if (distance(s, point) < 4) {
    s.trip = null;
    note(s, 'Arrived at ' + point.title);
    return;
  }
  while (line.length > 1 && (distance(s, line[0]) < 4.8 || distance(s, line[1]) < distance(s, line[0])))
    line.shift();
  if (distance(s, line[0]) > 13 && s.time > (s.recheck || 0)) {
    s.recheck = s.time + 1;
    setTrip(s, point);
  }
}
function boatPose(s, input, dt, thrust, turn) {
  if (s.auto && (turn || thrust || input.brake || input.pace)) {
    s.auto = false;
    s.cruise = 0;
  }
  if (s.auto && s.trip) {
    const target = s.trip.line[0];
    const angle = bearing(heading(s, target), s.yaw);
    turn = clamp(angle * 1.9, -1, 1);
    thrust = Math.max(0, Math.cos(angle)) * clamp(distance(s, target) / 9, 0.35, 1);
  }
  if (thrust || input.brake) s.cruise = 0;
  if (input.pace) s.cruise = clamp((s.cruise || s.speed) + input.pace * 0.42, -1.55, 3.55);
  const effort = thrust || (s.cruise ? clamp((s.cruise - s.speed) * 2, -1, 1) : 0);
  s.rowing = input.brake ? 0 : effort;
  s.steer = damp(s.steer, turn, 4.5, dt);
  s.yaw += s.steer * (0.87 - Math.abs(s.speed) * 0.055) * dt;
  if (s.rowing || Math.abs(s.steer) > 0.12) s.stroke += dt * (2.45 + 0.29 * Math.abs(s.speed));
  // Average thrust across a stroke. Leave the cadence to the oars so
  // the visitor never surges forward and back with their animation.
  s.speed += dt * ((input.brake ? 0 : effort * 1.48) - s.speed * (0.155 + 0.074 * Math.abs(s.speed)));
  s.speed = clamp(s.speed, -1.65, 3.65);
  if (input.brake) s.speed = damp(s.speed, 0, 3, dt);
  if (Math.abs(s.speed) < 0.02 && !effort) s.speed = 0;
  const x = s.x + Math.sin(s.yaw) * s.speed * dt,
    z = s.z - Math.cos(s.yaw) * s.speed * dt;
  const nearPier = docks.some((d) => {
    const along = (x - d.shoreX) * Math.sin(d.yaw) - (z - d.shoreZ) * Math.cos(d.yaw);
    const across = (x - d.shoreX) * Math.cos(d.yaw) + (z - d.shoreZ) * Math.sin(d.yaw);
    return along < 8 && along > 0 && Math.abs(across) < 1.88;
  });
  if (!nearPier && shoreDistance(x, z) < -1.75) {
    s.x = x;
    s.z = z;
  } else s.speed = 0;
  s.boat = pose(s);
}
// CSS pixels give mouse and touch the same response regardless of device
// resolution. On foot a drag changes heading. On a vehicle it only looks.
function turnView(s, x, y) {
  if (s.mode === 'walk') s.yaw -= x;
  else s.look = clamp(s.look - x, -1.52, 1.52);
  s.pitch = clamp(s.pitch + y, -1.07, 0.89);
}

export function dragView(s, dx, dy, reduced = false) {
  const x = dx * 0.0042,
    y = dy * 0.00336;
  // The boat camera already filters pointer motion in the render loop.
  if (reduced || s.mode === 'boat') return turnView(s, x, y);
  s.panX += x;
  s.panY += y;
}

// A single compression and release, with no oscillating camera shake.
export function impactMotion(s) {
  if (!s.impact) return 0;
  const t = (s.time - s.impact.time) / 0.32;
  return t >= 1 ? 0 : s.impact.force * 6.75 * t * (1 - t) ** 2;
}

function strike(s, hit) {
  const normalSpeed = s.speed * hit.direct;
  if (normalSpeed > 0.46 && (!s.impact || s.time - s.impact.time > 0.42)) {
    s.impact = { time: s.time, force: normalSpeed / 6.45, material: hit.material, side: hit.side };
  }
  if (hit.direct >= 0.55) {
    s.speed = 0;
    s.pedaling = false;
  } else {
    // A graze deflects the front wheel along the tangent and sheds speed.
    const angle = Math.sign(hit.side) * Math.asin(hit.direct);
    s.yaw -= angle;
    // Constrain travel immediately, but let the frame and view follow the
    // new heading over a fraction of a second instead of snapping sideways.
    s.deflection += angle;
    s.speed *= Math.abs(hit.side) * (1 - 0.65 * hit.direct);
  }
}

export function balloonRide(s, reduced = false) {
  if (s.flight) {
    visit(s, launchField);
    return;
  }
  if (s.mode === 'boat' || distance(s, launchField.center) > 8.6) return;
  if (s.mode === 'bike') s.bike = { ...launchField.world(2.8, 4), yaw: launchField.yaw - 0.7 };
  visit(s, { ...launchField.center, yaw: launchField.yaw - Math.PI });
  s.flight = { elapsed: 0, altitude: 0, reduced };
  if (reduced) fly(s, 0, 0, 0);
}
// The same path is sampled at any frame rate. Ease vertically before
// leaving the meadow and finish the circuit before losing altitude.
function fly(s, turn, tilt, dt) {
  const flight = s.flight;
  flight.elapsed += dt;
  const time = flight.reduced ? 43 : flight.elapsed;
  if (time >= 94) {
    balloonRide(s);
    return;
  }
  const h = clamp(Math.min(time, 94 - time) / 14, 0, 1);
  flight.altitude = 64 * h * h * (3 - 2 * h);
  const t = clamp((time - 14) / 66, 0, 1);
  const arc = t * t * (3 - 2 * t) * Math.PI;
  const drift = Math.sin(arc) ** 2;
  s.x = launchField.center.x - 74 * drift + 34 * Math.sin(2 * arc);
  s.z = launchField.center.z - 145 * drift;
  s.steer = damp(s.steer, turn, 9, dt);
  s.yaw += s.steer * dt * 1.22;
  s.pitch = clamp(s.pitch + tilt * dt * 0.69, -0.83, 0.9);
}
export function step(s, input, dt, move) {
  s.time += dt;
  if (s.focus) return;
  if(s.libraryWalk){
    if(input.forward||input.back||input.left||input.right||input.brake||input.turn||s.panX||s.panY){
      stopMotion(s);
    }else{
      stepToShelf(s,dt,move);
      return;
    }
  }
  if (s.panX || s.panY) {
    // Integrate each drag once, with a short, frame-rate independent ease.
    const amount = Math.abs(s.panX) + Math.abs(s.panY) < 0.0001 ? 1 : 1 - Math.exp(-36 * dt);
    turnView(s, s.panX * amount, s.panY * amount);
    s.panX *= 1 - amount;
    s.panY *= 1 - amount;
  }
  const accel = Number(input.forward) - Number(input.back);
  const turn = clamp(Number(input.right) - Number(input.left) + input.turn, -1, 1);
  if (s.flight) {
    input.pace = 0;
    fly(s, turn, accel, dt);
    return;
  }
  if (s.reading||s.inspect) { input.pace=0;return; }
  if (s.seated) {
    input.pace = 0;
    s.steer = damp(s.steer, turn, 10, dt);
    s.yaw += s.steer * dt * 1.32;
    return;
  }
  if (s.mode === 'boat') {
    boatPose(s, input, dt, accel, turn);
  } else {
    const bike = s.mode === 'bike';
    s.steer = damp(s.steer, turn, bike ? 6.7 : 10, dt);
    if (bike) {
      s.deflection = damp(s.deflection, 0, 14, dt);
      if (input.pace) s.speed += input.pace * 0.65;
      s.pedaling = accel > 0 && !input.brake;
      s.speed += dt * (accel > 0 ? 2.3 : accel < 0 ? -4.2 : -0.32 - 0.08 * s.speed);
      s.speed = clamp(s.speed, 0, 6.45);
      if (input.brake) s.speed = Math.max(0, s.speed - dt * 6.2);
      s.yaw += s.steer * dt * (1.18 + 0.25 * Math.min(1, s.speed));
    } else {
      s.speed = damp(s.speed, input.brake ? 0 : accel * 2, 9, dt);
      if (Math.abs(s.speed) < 0.01) s.speed = 0;
      s.yaw += s.steer * dt * 1.68;
    }
    if (s.speed) {
      const delta = move(s, Math.sin(s.yaw) * s.speed * dt, -Math.cos(s.yaw) * s.speed * dt);
      const x = s.x + delta.x,
        z = s.z + delta.z;
      const allowed =
        shoreDistance(x, z) > 0.9 &&
        !docks.some((d) => {
          const along = (x - d.shoreX) * Math.sin(d.yaw) - (z - d.shoreZ) * Math.cos(d.yaw);
          const across = (x - d.shoreX) * Math.cos(d.yaw) + (z - d.shoreZ) * Math.sin(d.yaw);
          return Math.abs(across) < 1.52 && along > -3.9 && along < 0;
        });
      if (allowed && Math.hypot(x / perimeter.x, z / perimeter.z) < 1) {
        if (bike) s.speed = clamp(s.speed - (height(x, z) - height(s.x, s.z)) * 1.25, 0, 6.45);
        if (bike && delta.hit) strike(s, delta.hit);
        else if (Math.hypot(delta.x, delta.z) < Math.abs(s.speed) * dt * 0.12) s.speed = 0;
        s.x = x;
        s.z = z;
        if (Math.abs(x-library.center.x)<17 && Math.abs(z-library.center.z)<17){
          const q=library.local(x,z);
          if(bike && q.z<12.3 && q.z>10 && Math.abs(q.x)<2.2)enterLibrary(s);
        }
        if(s.volume&&distance(s,library.center)>17){
          s.volume=null;note(s,'Book returned to its shelf');
        }
      } else {
        s.speed = 0;
        if (s.time > s.until)
          note(s, allowed ? 'End of the trail · turn back' : 'Follow the bank to a landing');
      }
    }
    if (s.mode==='bike') s.bike = pose(s);
  }
  input.pace = 0;
  if ((s.speed || turn) && !s.dragging) {
    s.look = damp(s.look, 0, 3, dt);
    s.pitch = damp(s.pitch, 0, 2, dt);
  }
  const key = stoneAt(s.x, s.z);
  if (key >= 0 && key !== s.stone) s.chime = { index: key, time: s.time };
  s.stone = key;
  guide(s);
}
export function nearby(s) {
  if (s.flight) return launchField;
  if (s.seated) return s.seated;
  if (s.mode === 'boat') return docks.find((d) => distance(s, { x: d.boatX, z: d.boatZ }) < 7.5);
  return (
    (distance(s, launchField.center) < 8.6 && launchField) ||
    docks.find((d) => distance(s, d) < 6) ||
    stops.find((p) => Math.hypot(s.x - p.deskX, s.z - p.deskZ) < 9.5) ||
    gazebos.find((site) => {
      const x = s.x - site.center.x,
        z = s.z - site.center.z;
      if (x * x + z * z < 7.5 ** 2) return true;
      const along = z * site.cos - x * site.sin;
      return along > 0 && along < site.length + 1.2 && Math.abs(x * site.cos + z * site.sin) < 2.35;
    })
  );
}
export function instrument(s) {
  const { x, z, yaw, mode, trip, speed } = s;
  return {
    x,
    z,
    yaw,
    mode,
    speed: Math.round(Math.abs(speed) * 3.6),
    reverse: speed < -0.1,
    bike: { ...s.bike },
    boat: { ...s.boat },
    near: nearby(s),
    seated: s.seated,
    reading:s.reading,volume:s.volume,library:findLibraryAction(s),
    altitude: s.flight ? Math.round(s.flight.altitude) : null,
    message: s.until > s.time ? s.message : '',
    auto: s.auto,
    target: trip?.point,
    next: trip?.line[0],
    route: trip?.line.slice(),
    remaining: Math.round(remaining(s)),
  };
}

export function enterLibrary(s) {
  if(s.mode==='bike')s.bike={...library.world(2.48,12.6),yaw:library.yaw+Math.PI/2};
  visit(s,{...library.world(0,10.25),yaw:library.yaw});
}
export function sitAtDesk(s,seat) {
  if(!s.volume||s.mode!=='walk'||s.reading)return;
  const from=pose(s);
  stopMotion(s);
  s.trip=null;
  s.inspect=false;s.reading={seat,from};
  Object.assign(s,library.world(seat.x,seat.z),{yaw:library.yaw+seat.angle,pitch:-.16});
}
export function standFromDesk(s){
  if(!s.reading)return;
  const {from}=s.reading;
  stopMotion(s);
  Object.assign(s,from,{reading:null});
}

function stepToShelf(s,dt,move){
 const walk=s.libraryWalk;
 walk.elapsed+=dt;
 const next=walk.path[0];
 const target=next||walk.focus;
 const turn=bearing(heading(s,target),s.yaw);
 const rate=clamp(turn*6,-2.45,2.45);
 s.yaw+=rate*dt;
 s.pitch=damp(s.pitch,next?0:walk.pitch,7,dt);
 if(!next){
   s.speed=0;
   if(Math.abs(turn)<.012&&Math.abs(walk.pitch-s.pitch)<.01)s.libraryWalk=null;
   return;
 }
 const remaining=distance(s,next);
 s.speed=damp(s.speed,Math.max(0,Math.cos(turn))*Math.min(2,remaining*6),9,dt);
 const t=Math.min(1,s.speed*dt/Math.max(.001,remaining));
 const delta=move(s,(next.x-s.x)*t,(next.z-s.z)*t);
 s.x+=delta.x;s.z+=delta.z;
 if(remaining<.044)walk.path.shift();
 if(walk.elapsed>20)stopMotion(s);
}
