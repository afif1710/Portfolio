import { createFauna } from './fauna';
import * as T from 'three';
import { birdRoutes, bloomPosition, flash, flowerRoutes, nightFlight } from './habitats';
import { butterfly, glowWorm, songbird } from './wildlifeModels';
import { animalBatch, wildlifeMaterial } from './wildlifeMaterial';
import { TAU } from './layout';

const { sin, cos, atan2, abs, PI } = Math;
const smooth = T.MathUtils.smoothstep;

function greenLight(scene, capacity) {
  const geometry = new T.BufferGeometry();
  const positions = new T.BufferAttribute(new Float32Array(capacity * 3), 3);
  const strength = new T.BufferAttribute(new Float32Array(capacity), 1);
  geometry.setAttribute('position', positions);
  geometry.setAttribute('brightness', strength);
  const lights = new T.Points(
    geometry,
    new T.ShaderMaterial({
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
      vertexShader: `
      attribute float brightness;
      varying float power;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        power=brightness;
        gl_Position=projectionMatrix*p;
        gl_PointSize=clamp(160./max(1.,-p.z),9.,42.);
      }
    `,
      fragmentShader: `
      varying float power;
      void main(){
        vec2 d=gl_PointCoord-.5;
        float r=dot(d,d);
        gl_FragColor=vec4(.46,1.,.14,power*(.31*exp(-21.*r)+1.29*exp(-155.*r)));
      }
    `,
    }),
  );
  lights.frustumCulled = false;
  lights.renderOrder = 4;
  scene.add(lights);
  let count = 0;
  return {
    add(p, glow) {
      if (count === capacity) return;
      positions.setXYZ(count, p.x, p.y, p.z);
      strength.setX(count++, glow);
    },
    flush() {
      lights.visible = count > 0;
      geometry.setDrawRange(0, count);
      if (count) positions.needsUpdate = strength.needsUpdate = true;
      count = 0;
    },
    dispose() {
      lights.removeFromParent();
      geometry.dispose();
      lights.material.dispose();
    },
  };
}

function phase(route, time, reduced) {
  const elapsed = reduced ? 0 : (time + route.offset) % route.duration;
  const leg = route.legs.find((l) => elapsed < l.end);
  route.leg = leg;
  route.wait = leg.departure - elapsed;
  route.progress = Math.max(0, -route.wait / leg.travel);
}

function heading(a, b) {
  return atan2(a.x - b.x, a.z - b.z);
}

function turn(a, b, f) {
  return a + f * atan2(sin(b - a), cos(b - a));
}

// All routes exist independently of the camera. Only neighbours have to
// articulate their models, and each species uses one instanced draw.
export function createWildlife(scene, trees, flowers, compact, feeders) {
  const birds = birdRoutes(trees.perches(), new Date().getMonth(), feeders);
  const { routes, worms } = flowerRoutes(flowers.flowerHeads());
  const material = wildlifeMaterial();
  const glow = greenLight(scene, 96);
  const batches = {};
  const far = {};
  for (const kind of ['robin', 'goldfinch', 'blueTit', 'kingfisher']) {
    batches[kind] = animalBatch(scene, songbird(kind), material, 3, true);
    far[kind] = animalBatch(scene, songbird(kind, true), material, compact ? 7 : 10, true);
  }
  for (let i = 0; i < 3; i++) {
    batches[i] = animalBatch(scene, butterfly(i), material, 5);
    far[i] = animalBatch(scene, butterfly(i, true), material, compact ? 10 : 16);
  }
  batches.worm = animalBatch(scene, glowWorm(), material, 12);

  const pose = new T.Object3D(),
    target = new T.Vector3(),
    view = new T.Vector3();
  const fauna = createFauna(scene, trees, batches, material, pose, visibility);
  const all = [...Object.values(batches), ...Object.values(far)];
  const p = pose.position;
  const birdFar = compact ? 33 : 41,
    bugFar = compact ? 10 : 14,
    glowFar = compact ? 16 : 21;
  let lastTime = 0,
    insectClock = 0;
  let localBirds = [],
    localInsects = [],
    localWorms = [];
  const previous = new T.Vector3(Infinity, 0, Infinity);

  function visibility(camera, range, personalSpace) {
    const x = p.x - camera.position.x,
      y = p.y - camera.position.y,
      z = p.z - camera.position.z;
    const d2 = x * x + y * y + z * z;
    if (d2 >= range * range) return 0;
    view.copy(p).applyMatrix4(camera.matrixWorldInverse);
    if (
      view.z >= 0 ||
      abs(view.x) * camera.projectionMatrix.elements[0] > -view.z + 0.55 ||
      abs(view.y) * camera.projectionMatrix.elements[5] > -view.z + 0.55
    )
      return 0;
    return (
      (1 - smooth(d2, range * range * 0.56, range * range)) *
      smooth(d2, personalSpace ** 2, (personalSpace * 1.65) ** 2)
    );
  }

  function near(a, camera, range) {
    return (a.x - camera.position.x) ** 2 + (a.z - camera.position.z) ** 2 < range * range;
  }

  function song(route, time, camera, day, reduced) {
    phase(route, time, reduced);
    const { leg, progress: u, seed, kind } = route;
    const { from, to, side, crossing } = leg;
    if (!crossing && !near(from, camera, birdFar + leg.travel * 6)) return;
    // When approached, take flight from the perch instead of letting the
    // rider clip through the bird. Leave the subsequent route intact.
    if (!reduced && route.wait > 0.58 && camera.position.distanceToSquared(from) < 2.55) {
      route.offset += route.wait - 0.58;
      route.wait = 0.58;
    }
    // Fold wings in the last fraction of a second, independent of how
    // long the flight was. This matters most on full pond crossings.
    const remaining = (1 - u) * leg.travel;
    const launch = smooth(-route.wait, 0, 0.58),
      brake = 1 - smooth(remaining, 0, 0.78);
    // Longer flights cruise at a steadier speed once clear of the branches.
    const eased = u * u * (3 - 2 * u);
    const travel = crossing
      ? (u < 0.1 ? 5 * u * u : u > 0.9 ? 0.9 - 5 * (1 - u) ** 2 : u - 0.05) / 0.9
      : eased;
    const arch = sin(PI * u);
    let bearing = heading(from, to);
    const bend = side * arch * Math.min(leg.travel * 0.41, 1.22);
    p.copy(from).lerp(to, travel);
    p.x += cos(bearing) * bend;
    p.z -= sin(bearing) * bend;
    const size =
      ((kind === 'blueTit' ? 1.02 : kind === 'kingfisher' ? 1.23 : 1.14) + 0.055 * sin(seed)) *
      (crossing ? 1.24 : 1);
    const reach = Math.min(2.75, leg.travel * 0.69);
    const flying = smooth(-route.wait, -0.105, 0.15) * smooth(remaining, 0, 0.33);
    if (crossing) {
      const dx = crossing.x - 0.5 * (from.x + to.x),
        dz = crossing.z - 0.5 * (from.z + to.z);
      const arc = travel * (1 - travel) * 4;
      p.x += dx * arc;
      p.z += dz * arc;
      // Aim along the tangent as the bird banks. The return leg uses
      // a different height so that it doesn't retrace its exact path.
      bearing = atan2(from.x - to.x - 4 * dx * (1 - 2 * travel), from.z - to.z - 4 * dz * (1 - 2 * travel));
      p.y += (crossing.y + 0.36 * sin(leg.phase) - p.y) * arc + 0.24 * sin(u * TAU * 1.72) * arch;
    } else p.y += reach * arch;
    // Clear the rider's head and the boat on a low approach, smoothly.
    const clearance = camera.position.y + 1.19 - p.y;
    if (clearance > 0 && flying) {
      const d2 = (p.x - camera.position.x) ** 2 + (p.z - camera.position.z) ** 2;
      p.y += clearance * (1 - smooth(d2, 2, 23)) * arch;
    }
    p.y += 0.045 * size - 0.042 * flying;
    const alpha = day * visibility(camera, birdFar, 0.78);
    if (!alpha) return;
    const atRest = 1 - flying;
    const wingTime = time * (6.3 + sin(seed) * 0.74) + seed;
    // Fast bursts at takeoff and on approach with a shallow glide in between.
    const glide = smooth(-route.wait, 0.54, 1.24) * smooth(remaining, 0.72, 1.38);
    const coast = crossing ? glide * smooth(cos(time * 3.6 + seed), -0.8, 0.4) : glide;
    const stroke = sin(wingTime * TAU) * (0.96 - 0.76 * coast) + 0.11;
    const sitting = from.facing ?? leg.phase + 0.2 * sin(seed * 3.7);
    const peck =
      from.feeder && !reduced
        ? smooth(sin(time * 2.1 + seed), 0.14, 0.68) *
          smooth(cos(time * 11 + seed), -0.33, 1) *
          smooth(route.wait, 1, 2) *
          smooth(leg.rest - route.wait, 0.3, 0.8)
        : 0;
    const looking = sin(time * 1.62 + seed) + 0.38 * cos(3.1 * time + seed * 4);
    const glance = Math.tanh(looking * 4) * 0.49 * atRest * (1 - peck);
    const yaw = turn(sitting, bearing, smooth(-route.wait, -0.58, -0.03)) - side * cos(u * PI) * arch * 0.32;
    const pitch =
      atRest * (0.091 + 0.035 * sin(time * 2.91 + seed) - peck * 0.883) +
      flying *
        ((crossing ? -0.16 : 0.25) * cos(u * PI) +
          0.36 * brake -
          (crossing ? 0.04 : 0.2) * launch +
          0.08 * sin(wingTime * TAU));
    // At touchdown the next leg starts with a different heading. Settle
    // toward that perch's idle pose before folding the wings.
    const arrival =
      to.facing ??
      route.legs[(route.legs.indexOf(leg) + 1) % route.legs.length].phase + 0.2 * sin(seed * 3.7);
    const face = turn(yaw, arrival, 1 - smooth(remaining, 0, 0.31));
    p.y -= 0.045 * size * (1 - cos(pitch)) * atRest;
    p.x += 0.045 * size * sin(pitch) * sin(face) * atRest;
    p.z += 0.045 * size * sin(pitch) * cos(face) * atRest;
    pose.rotation.set(pitch, face, side * 0.29 * sin(u * TAU) * arch, 'YXZ');
    pose.scale.setScalar(size * 0.001);
    pose.updateMatrix();
    (near(p, camera, 7) ? batches : far)[kind].add(pose.matrix, flying, stroke, glance, alpha);
  }

  function pollinate(route, time, camera, dusk, reduced, insects) {
    phase(route, insectClock, reduced);
    const { leg, progress: u, seed, kind, wait } = route;
    const { from, to, side } = leg;
    if (!near(from, camera, bugFar + 7)) return;
    const travel = u * u * (3 - 2 * u);
    const airborne = sin(PI * u);
    if ((from.water || to.water) && near(from, camera, 2.1) && !reduced && wait > 0.26)
      route.offset += wait - 0.26;
    const bearing = heading(from, to);
    const drift = (0.28 * side + 0.18 * sin(u * TAU * 1.76 + seed)) * airborne;
    bloomPosition(from, time, p);
    bloomPosition(to, time, target);
    p.lerp(target, travel);
    p.x += cos(bearing) * drift;
    p.z -= sin(bearing) * drift;
    p.y +=
      0.01 +
      airborne * (0.62 + 0.18 * cos(seed) + 0.11 * sin(u * TAU * 2.75 + seed) + 0.032 * sin(u * TAU * 7));
    // Drift upward and away if a flight intersects a visitor at eye level.
    const dx = p.x - camera.position.x,
      dz = p.z - camera.position.z;
    p.y += airborne * 0.86 * (1 - smooth(dx * dx + dz * dz, 0.12, 2.2));
    const alpha = visibility(camera, bugFar, 0.44);
    if (!alpha) return;
    const moving = smooth(-wait, -0.2, 0.11) * (1 - smooth(u, 0.89, 1));
    const beat = insectClock * (5.15 + sin(seed) * 0.72);
    const feeding = 0.59 + 0.47 * sin(insectClock * 2.3 + seed) + 0.15 * dusk;
    const stroke = feeding + (0.34 + 0.91 * sin(beat * TAU + seed) - feeding) * moving;
    const yaw = turn(leg.phase, bearing, smooth(-wait, -0.4, 0.28)) + 0.57 * sin(u * 11 + seed) * airborne;
    const landing = route.legs[(route.legs.indexOf(leg) + 1) % route.legs.length].phase;
    pose.rotation.set(
      -0.21 + 0.39 * airborne * cos(PI * u),
      turn(yaw, landing, smooth(u, 0.75, 1)),
      side * 0.43 * airborne * cos(u * 15),
      'YXZ',
    );
    pose.scale.setScalar(0.001 * (1.22 + 0.15 * cos(2 * seed)));
    pose.updateMatrix();
    (near(p, camera, 4) ? batches : far)[kind].add(pose.matrix, 0, stroke, 0, alpha * insects);
  }

  return {
    nearbyPerch(x, z) {
      let best = 38 ** 2;
      let perch;
      for (const route of localBirds) {
        if (!route.leg || route.wait < 0.6 || route.kind === 'kingfisher') continue;
        const p = route.leg.from;
        const d = (p.x - x) ** 2 + (p.z - z) ** 2;
        if (d < best) {
          best = d;
          perch = p;
        }
      }
      return perch;
    },
    update(time, camera, dusk, reduced, climate) {
      const delta = Math.min(0.12, Math.max(0, time - lastTime));
      lastTime = time;
      if (!reduced) insectClock += delta * (1 - 0.43 * dusk);
      camera.updateMatrixWorld();
      // Cull whole routes only when changing neighbourhood. Their clocks
      // continue to run, so a return visit never resets a feeding cycle.
      if (previous.distanceToSquared(camera.position) > 16) {
        previous.copy(camera.position);
        localBirds = birds.filter((r) =>
          r.legs.some(
            (l) =>
              near(l.from, camera, birdFar + 25) ||
              (l.crossing && near(l.crossing, camera, birdFar + (r.kind === 'kingfisher' ? 102 : 27))),
          ),
        );
        localInsects = routes.filter((r) => near(r.legs[0].from, camera, bugFar + 13));
        localWorms = worms.filter((w) => near(w, camera, glowFar + 8));
      }
      for (const batch of all) batch.mesh.count = 0;
      const day = 1 - smooth(dusk, 0.05, 0.65);
      if (day > 0) for (const bird of localBirds) song(bird, reduced ? 0 : time, camera, day, reduced);
      fauna.update(time, camera, day, climate, reduced);
      const insects = 1 - Math.max(climate?.seasons.w || 0, climate?.weather.x || 0);
      if (insects > 0)
        for (const route of localInsects) pollinate(route, time, camera, dusk, reduced, insects);
      const glowStrength = smooth(dusk, 0.62, 1) * insects;
      if (!reduced && glowStrength > 0)
        for (const w of localWorms) {
          nightFlight(w, time, p);
          const visible = visibility(camera, glowFar, 0.83) * glowStrength;
          if (!visible) continue;
          const power = flash(w, time);
          if (near(p, camera, 3.6)) {
            nightFlight(w, time + 0.04, target);
            const yaw = heading(p, target);
            const tilt = atan2(target.y - p.y, Math.hypot(target.x - p.x, target.z - p.z));
            pose.rotation.set(tilt, yaw, 0, 'YXZ');
            pose.scale.setScalar(0.001);
            pose.updateMatrix();
            batches.worm.add(pose.matrix, 0, 0.4 + 0.63 * sin(time * 74 + w.seed), power, visible);
            p.set(0, 2, 11).applyMatrix4(pose.matrix);
          }
          if (power > 0) glow.add(p, visible * power);
        }
      glow.flush();
      for (const batch of all) batch.flush();
    },
    dispose() {
      for (const batch of all) batch.dispose();
      material.map.dispose();
      material.dispose();
      fauna.dispose();
      glow.dispose();
    },
  };
}
