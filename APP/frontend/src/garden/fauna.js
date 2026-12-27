import * as T from 'three';
import { mammal, dragonfly } from './wildlifeModels';
import { animalBatch } from './wildlifeMaterial';
import { layout, height, shoreline, TAU } from './layout';
const { sin, cos, atan2, hypot } = Math;
const smooth = T.MathUtils.smoothstep;

// Select open verges along actual path normals, including the straight
// section just inside the gates. Never cross a trunk, patio or pier.
export function crossings(trunks) {
  const paths = [];
  function tryPath(x, z, dx, dz, width) {
    if (layout.onTerrace(x, z, width) || layout.shoreDistance(x, z) < width + 1) return;
    for (const obstacle of trunks) {
      const rx = obstacle.x - x,
        rz = obstacle.z - z;
      if (
        Math.abs(rx * dx + rz * dz) < width + obstacle.r + 0.3 &&
        Math.abs(rz * dx - rx * dz) < obstacle.r + 0.55
      )
        return;
    }
    paths.push({ x, z, dx, dz, width, seed: paths.length * 7.15 });
  }
  tryPath(0, 109, 1, 0, 3.85);
  for (const { line, width } of layout.paths.slice(0, 3)) {
    for (let i = 5; i < line.length; i += 15) {
      const a = line[i - 1],
        b = line[i],
        length = hypot(a.x - b.x, a.z - b.z);
      if (length > 0.1) tryPath(b.x, b.z, (a.z - b.z) / length, (b.x - a.x) / length, width * 0.5 + 1.39);
    }
  }
  return paths;
}

function contactShadows(scene) {
  const disc = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.ShaderMaterial({
      vertexShader: `
      varying vec2 p;
      void main(){
        p=position.xy*2.;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec2 p;
      void main(){gl_FragColor=vec4(.026,.015,.008,.58*max(0.,1.-dot(p,p)));}
    `,
      transparent: true,
      depthWrite: false,
    }),
    8,
  );
  disc.count = 0;
  disc.frustumCulled = false;
  scene.add(disc);
  const stamp = new T.Object3D();
  return {
    clear() {
      disc.count = 0;
      disc.visible = false;
    },
    draw(p, y, angle, size) {
      if (disc.count >= 8) return;
      stamp.position.set(p.x, y + 0.009, p.z);
      stamp.rotation.set(-Math.PI / 2, angle, 0, 'YXZ');
      stamp.scale.set(size * 0.55, size, 1);
      stamp.updateMatrix();
      disc.setMatrixAt(disc.count++, stamp.matrix);
      disc.instanceMatrix.needsUpdate = true;
      disc.visible = true;
    },
    dispose() {
      disc.removeFromParent();
      disc.geometry.dispose();
      disc.material.dispose();
      disc.dispose();
    },
  };
}

export function createFauna(scene, trees, batches, material, pose, visibility) {
  batches.rabbit = animalBatch(scene, mammal(false), material, 4);
  batches.squirrel = animalBatch(scene, mammal(true), material, 5);
  batches.dragonfly = animalBatch(scene, dragonfly(), material, 9);
  const stamps = contactShadows(scene);
  const p = pose.position;
  const trunks = trees.colliders || [];
  const runs = crossings(trunks);
  const oaks = trees.climbs || [];
  const point = new T.Vector3(),
    clinging = new T.Quaternion(),
    twist = new T.Euler();
  const shallows = shoreline.filter(
    ({ x, z }, i) => i % 4 === 1 && layout.docks.every((d) => (x - d.shoreX) ** 2 + (z - d.shoreZ) ** 2 > 24),
  );
  let local = [],
    lastX = Infinity,
    lastZ = Infinity;
  function draw(kind, scale, tilt, yaw, bank, beat, turn, alpha, open = 0) {
    if (alpha <= 0) return;
    pose.rotation.set(tilt, yaw, bank, 'YXZ');
    pose.scale.setScalar(0.001 * scale);
    pose.updateMatrix();
    batches[kind].add(pose.matrix, open, beat, turn, alpha);
  }
  function update(time, camera, day, climate, reduced) {
    stamps.clear();
    const pulse = climate?.bath;
    if (pulse) pulse.w = 0;
    if (!day) return;
    const { x, z } = camera.position;
    if ((x - lastX) ** 2 + (z - lastZ) ** 2 > 8 ** 2) {
      lastX = x;
      lastZ = z;
      const close = (q) => (q.x - x) ** 2 + (q.z - z) ** 2 < 38 ** 2;
      local = [runs.filter(close), oaks.filter(close), shallows.filter(close)];
    }
    const t = reduced ? 0 : time;
    for (const r of local[0]) {
      const phase = (t + r.seed) % 36;
      const outbound = phase < 18;
      const u = reduced ? 0 : Math.min(1, Math.max(0, ((phase % 18) - 2.2) / 3.9));
      const step = u * 9;
      const leap = Math.abs(sin(Math.PI * step));
      const distance = (2 * (u - 0.008 * sin(TAU * step)) - 1) * r.width * (outbound ? 1 : -1);
      p.x = r.x + distance * r.dx;
      p.z = r.z + distance * r.dz;
      const y = height(p.x, p.z) + 0.046 * (1 - smooth(Math.abs(distance), r.width - 1.6, r.width - 1.17));
      p.y = y + 0.148 * leap;
      const alpha = visibility(camera, 22, 0.67) * day;
      if (!alpha) continue;
      const resting = u === 0 || u === 1;
      const turn = smooth(phase % 18, 14.5, 17.1);
      const yaw = atan2(-r.dx, -r.dz) + (outbound ? 0 : Math.PI) + turn * Math.PI;
      const head = resting ? 0.36 * sin(1.82 * t + r.seed) : 0.04;
      const stride = resting ? 0.064 * cos(t * 2.8) : sin(step * TAU) * leap;
      draw(
        'rabbit',
        1.18,
        resting ? -0.13 + 0.14 * cos(t * 2.3) : 0.29 * stride,
        yaw,
        0,
        stride,
        head,
        alpha,
      );
      stamps.draw(p, y, yaw, 0.59 * Math.sqrt(alpha) * (1 - 0.32 * leap));
    }
    for (const trunk of local[1]) {
      const seed = trunk.x * 2 + trunk.z;
      const phase = reduced ? 1 : (t + Math.abs(seed)) % 18;
      const up = smooth(phase, 3, 5.84),
        down = smooth(phase, 10, 12.9);
      const climb = up - down;
      const a = seed + 0.92 * climb + 0.36 * sin(climb * 5);
      const grip = smooth(phase, 2.3, 3.26) - smooth(phase, 12.55, 13.45);
      const spine = trunk.spine;
      const level = spine[0].center.y + 0.43 + climb * 1.94;
      let i = 1;
      while (i < spine.length - 1 && spine[i].center.y < level) i++;
      const lo = spine[i - 1],
        hi = spine[i];
      const u = (level - lo.center.y) / (hi.center.y - lo.center.y);
      point.lerpVectors(lo.center, hi.center, u);
      const radius = T.MathUtils.lerp(lo.width, hi.width, u) + 0.31 * (1 - grip);
      p.x = point.x + radius * sin(a);
      p.z = point.z + radius * cos(a);
      const y = height(p.x, p.z);
      p.y = T.MathUtils.lerp(y, level, grip);
      const alpha = day * visibility(camera, 18, 0.56);
      if (!alpha) continue;
      const turn = smooth(phase, 8.97, 10) * Math.PI;
      const stride = sin(68 * climb) * 0.68;
      // Turn around the outward normal, so the feet stay on the bark
      // when coming down head-first.
      clinging.setFromEuler(twist.set(Math.PI * 0.5, a, turn, 'YZX'));
      pose.rotation.set(0, a + turn + Math.PI * smooth(phase, 15.6, 17.69), 0, 'YXZ');
      pose.quaternion.slerp(clinging, grip);
      pose.scale.setScalar(0.00097);
      pose.updateMatrix();
      batches.squirrel.add(pose.matrix, 0, stride, 0.25 * sin(t * 3.1 + seed), alpha);
      if (grip < 0.95) stamps.draw(p, y, a, 0.41 * (1 - grip) * Math.sqrt(alpha));
    }
    const fair = day * (1 - (climate?.seasons.w || 0)) * (1 - (climate?.weather.x || 0));
    if (fair <= 0) return;
    for (const bank of local[2]) {
      const { x: bx, z: bz } = bank;
      const seed = bx + 0.47 * bz;
      if (Math.sin(seed) > 0.08) {
        const phase = reduced ? 0 : (t * 0.29 + Math.abs(seed)) % 1;
        const splash = smooth(phase, 0.21, 0.36) - smooth(phase, 0.57, 0.78);
        const dip = splash * (0.5 + 0.5 * sin(t * 13 + seed));
        p.set(bx * 0.9991, 0.039 - 0.033 * dip, bz * 0.9991);
        const alpha = visibility(camera, 12, 1.06) * fair;
        draw(
          seed > 0 ? 'blueTit' : 'robin',
          1.41,
          -0.52 * dip,
          seed,
          0.09 * splash,
          sin(t * 34) * 0.57,
          0.29 * sin(t * 3.4),
          alpha,
          splash * 0.8,
        );
        if (pulse && alpha * splash > pulse.w) pulse.set(p.x, p.z, (t * 1.8) % 1, alpha * splash);
      }
      for (let i = 0; i < 2; i++) {
        const phase = seed + i * 3.14 + t * 0.63;
        const dart = smooth(sin(phase * 1.4), -0.68, 0.53);
        const r = 0.955 - 0.045 * i;
        p.set(
          bx * r + 1.53 * sin(phase) + dart,
          0.35 + 0.19 * cos(t * 2 + seed) + dart * 0.33,
          bz * r + 0.83 * cos(phase) + 0.26 * sin(phase * 4),
        );
        const alpha = visibility(camera, 10, 0.6) * fair;
        draw(
          'dragonfly',
          1.27,
          0.085 * sin(phase),
          phase - 1.55,
          0.27 * cos(phase),
          0.17 + 0.29 * sin(111 * t + seed),
          0,
          alpha,
        );
      }
    }
  }
  return { update, dispose: stamps.dispose };
}
