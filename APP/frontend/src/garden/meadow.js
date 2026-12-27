import { contactGLSL } from './climate';
import * as T from 'three';
import { layout, clamp } from './layout';
import { viewSlope, upload } from './foliage';

// Ground heights and occlusion are sampled from the rendered triangles.
// Matching the analytical terrain alone leaves tufts floating on steep banks.
export function groundSampler(field) {
  const g = field.geometry,
    { position, color } = g.attributes;
  const cols = g.parameters.widthSegments + 1,
    rows = g.parameters.heightSegments + 1;
  function cell(value, horizontal) {
    let lo = 0,
      hi = (horizontal ? cols : rows) - 1;
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1;
      const v = horizontal ? position.getX(mid) : position.getZ(mid * cols);
      if (v <= value) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  return (x, z) => {
    const i = cell(x, true) + cell(z, false) * cols;
    const u = (x - position.getX(i)) / (position.getX(i + 1) - position.getX(i));
    const v = (z - position.getZ(i)) / (position.getZ(i + cols) - position.getZ(i));
    function sample(attribute, axis) {
      const at = (j) => attribute.array[(j + i) * 3 + axis];
      if (u + v <= 1) return at(0) * (1 - u - v) + at(1) * u + at(cols) * v;
      return at(1 + cols) * (u + v - 1) + at(1) * (1 - v) + at(cols) * (1 - u);
    }
    return { y: sample(position, 1), shade: sample(color, 1) };
  };
}

function tuft(compact) {
  const positions = [],
    normals = [],
    colors = [],
    indices = [];
  // Give the longer, arching blades a bent midrib. A single triangle
  // is sufficient for the thin, upright blades mixed in between them.
  const fine = [
    [0, -1],
    [0, 1],
    [1, 0],
  ];
  const curved = [
    [0, -1],
    [0, 1],
    [0.57, -0.64],
    [0.57, 0.64],
    [1, 0],
  ];
  for (let i = 0; i < (compact ? 7 : 10); i++) {
    const angle = i * 2.4,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const h = 0.061 + 0.121 * (0.5 + 0.5 * Math.sin(i * 4.2)),
      width = 0.0054 + 0.00265 * (i % 3);
    const bend = 0.048 + 0.032 * (i % 4),
      offset = 0.015 * i;
    const a = positions.length / 3;
    const bent = h > 0.138 && bend > 0.05;
    for (const [t, k] of bent ? curved : fine) {
      const r = offset + bend * t * t;
      positions.push(c * r - s * width * k, h * t, s * r + c * width * k);
      normals.push(c * 0.28, 0.96, s * 0.28);
      const illumination = (0.27 + 0.89 * t) * (1.01 + k * 0.18 + 0.19 * Math.sin(i * 33));
      const tip = t * t;
      colors.push(
        (0.084 + 0.16 * tip) * illumination,
        (0.23 + 0.16 * t) * illumination,
        (0.079 - 0.021 * tip) * illumination,
      );
    }
    indices.push(a, a + 1, a + 2);
    if (bent) indices.push(a + 1, a + 3, a + 2, a + 2, a + 3, a + 4);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  shape.setIndex(indices);
  return shape;
}

// Curled leaves settle in the grass below the canopy. Reuse the leaf
// photograph in the centre of the botany atlas, including its midrib.
function fallenLeaves() {
  const shape = new T.PlaneGeometry(1, 1, 2, 5);
  const { position, uv } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i),
      v = uv.getY(i);
    const side = 2 * u - 1;
    const width = 0.035 * Math.sin(Math.PI * v) ** 0.73;
    position.setXYZ(
      i,
      side * width,
      0.005 + 0.008 * side * side + 0.014 * v ** 4 + 0.006 * Math.sin(v * 4 + side),
      (0.5 - v) * 0.14,
    );
    uv.setXY(i, (1.02 + 0.96 * u) / 3, (1.02 + 0.96 * v) / 3);
  }
  shape.computeVertexNormals();
  const mat = new T.MeshLambertMaterial({ side: T.DoubleSide });
  const leaves = new T.InstancedMesh(shape, mat, 720);
  leaves.frustumCulled = false;
  leaves.receiveShadow = true;
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  leaves.setColorAt(0, new T.Color());
  leaves.instanceColor.setUsage(T.DynamicDrawUsage);
  leaves.count = 0;
  return leaves;
}

export function createMeadow(scene, field, compact) {
  const geometry = tuft(compact),
    clock = { value: 0 },
    sample = groundSampler(field);
  const reach = compact ? 8 : 10;
  const fineReach = { value: reach };
  let lastReach = reach;
  const outer = reach * 2.2;
  const grass = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.gustTime = clock;
    shader.uniforms.fineReach = fineReach;
    shader.vertexShader =
      contactGLSL +
      'uniform float gustTime, fineReach;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec2 root=instanceMatrix[3].xz;
      // Broad clumps stay visible long after the fine blades fade.
      float spread=length(instanceMatrix[0].xz);
      float reach=mix(fineReach,${outer.toFixed(1)},smoothstep(1.52,1.91,spread));
      float f=1.-smoothstep(reach*.28,reach,distance(root,cameraPosition.xz));
      float phase=dot(root,vec2(.48,.27))-gustTime*1.28;
      float gust=sin(phase)+.38*sin(phase*2.43+root.y*2.8);
      float weight=position.y*position.y;
      float crust=seasons.w*(1.-.62*smoothstep(.3,.92,weather.z));
 transformed.y*=f*(1.-crust*(.61+.29*sin(root.y*1.73+root.x*2.3)));
      vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
      mvPosition.xz+=vec2(1.,.54)*gust*weight*1.42*f;
      vColor.rgb*=1.+(.12*gust+.09*sin(root.x*7.1+root.y*4.7))*position.y*4.;
      if(response.w>0. && all(lessThan(abs(root-track.xy),vec2(3.4)))){
        vec2 push=brushOffset(root);
        mvPosition.xz+=push*position.y*.89;
        mvPosition.y-=min(.83,length(push)*.73)*position.y*instanceMatrix[1].y;
      }
      vColor.rgb*=1.+seasons.z*vec3(.84,-.2,-.32);
      vec3 straw=vColor.rgb*vec3(1.62,.78,.52)+vec3(.043,.038,.023);
      vColor.rgb=mix(vColor.rgb,straw,seasons.w);
      vColor.rgb=mix(vColor.rgb,vec3(.51,.60,.72),crust*smoothstep(.065,.15,position.y)*.63);
      mvPosition=viewMatrix*mvPosition;
      gl_Position=projectionMatrix*mvPosition;
    `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    );
  };
  const patch = new T.InstancedMesh(geometry, grass, compact ? 5300 : 11600);
  patch.count = 0;
  patch.frustumCulled = false;
  patch.receiveShadow = true;
  patch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const color = new T.Color(),
    matrix = new T.Matrix4();
  patch.setColorAt(0, color);
  patch.instanceColor.setUsage(T.DynamicDrawUsage);
  scene.add(patch);
  const leaves = fallenLeaves();
  scene.add(leaves);
  const cache = new Map();
  const size = 2,
    span = Math.ceil(outer / size) + 1;
  const fullCount = compact ? 63 : 92,
    coarseCount = compact ? 9 : 14;
  function seedCell(ix, iz, detailed) {
    const key = ix * 4096 + iz;
    const cached = cache.get(key);
    if (cached && (cached.detailed || !detailed)) return cached.list;
    let seed = Math.imul(ix, 284351) ^ Math.imul(iz, 603173) ^ 82131;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const x0 = ix * size,
      z0 = iz * size,
      list = [];
    // Keep the same seed for the sparse outer clumps. Only generate
    // smaller blades once a patch actually enters the near field.
    const count = detailed ? fullCount : coarseCount;
    for (let i = 0; i < count; i++) {
      const x = x0 + size * rand(),
        z = z0 + size * rand();
      if (layout.reserved(x, z, 0.08) || layout.onTerrace(x, z, 0.12) || !layout.isClear(x, z, 0.056))
        continue;
      // The landward end of each ramp extends past the gravel path.
      if (
        layout.docks.some((d) => {
          const dx = x - d.shoreX,
            dz = z - d.shoreZ,
            a = Math.sin(d.yaw),
            b = Math.cos(d.yaw);
          return Math.abs(dx * b + dz * a) < 1.57 && Math.abs(dx * a - dz * b) < 5.55;
        })
      )
        continue;
      const { y, shade } = sample(x, z);
      const wave = Math.sin(x * 0.65 + z * 0.88) * Math.cos(z * 0.53 - x * 0.32);
      const wide = i < coarseCount;
      const tall = clamp(0.58 + 0.59 * rand() + wave * 0.55, 0.33, 1.74) * (wide ? 1.34 : 1);
      const az = rand() * Math.PI * 2,
        scale = wide ? 1.68 + 0.24 * rand() : 0.79 + 0.58 * rand();
      const light = shade * (0.46 + 0.55 * rand());
      const dry = Math.max(0, -wave) * 0.36;
      // Ground shade already encodes distance to the tree roots and
      // neighbouring stems. Keep the open lawns and paving clear.
      const fallen = shade < 0.69 && i % 3 === 0 && light < 0.48;
      list.push({
        x,
        y: y - 0.013,
        z,
        tall,
        wide,
        fallen,
        c: Math.cos(az) * scale,
        s: Math.sin(az) * scale,
        r: light * (0.65 + 0.33 * rand() + dry),
        g: light,
        b: light * (0.77 + rand() * 0.4 - dry * 0.52),
      });
    }
    cache.set(key, { list, detailed });
    return list;
  }
  let lastX = Infinity,
    lastZ = Infinity,
    lastYaw = 0,
    lastEye = Infinity,
    lastDown = Infinity,
    priorSlope = 0;
  return {
    setLeafMap(map) {
      leaves.material.map = map;
    },
    update(time, camera, pressure = 0) {
      clock.value = time;
      // The tall, broad tufts retain their full range. For fine blades,
      // move the fade continuously and prune only beyond its outer edge.
      fineReach.value = reach * (1 - 0.25 * pressure);
      const { x, y, z } = camera.position,
        yaw = -camera.rotation.y,
        slope = viewSlope(camera);
      if (y > 24) {
        patch.visible = leaves.visible = false;
        lastEye = Infinity;
        return;
      }
      // Include both lower corners during bicycle lean. The grass never
      // renders in the pond mirror, so only the main view needs these tufts.
      const down =
        (camera.fov * Math.PI) / 360 - camera.rotation.x + Math.abs(camera.rotation.z) * camera.aspect;
      if (
        Math.abs(fineReach.value - lastReach) < 0.36 &&
        Math.hypot(x - lastX, z - lastZ) < 0.7 &&
        Math.abs(lastYaw - yaw) < 0.16 &&
        Math.abs(y - lastEye) < 0.18 &&
        Math.abs(down - lastDown) < 0.08 &&
        Math.abs(slope - priorSlope) < 0.085
      )
        return;
      lastReach = fineReach.value;
      const fineLimit = Math.min(reach + 0.93, lastReach + 1.12);
      lastX = x;
      lastZ = z;
      lastYaw = yaw;
      lastEye = y;
      lastDown = down;
      priorSlope = slope;
      const bottom = down + 0.09;
      const screen = bottom < Math.PI / 2 ? Math.tan(bottom) : Infinity;
      const dx = Math.sin(yaw),
        dz = -Math.cos(yaw),
        ix = Math.floor(x / size),
        iz = Math.floor(z / size);
      patch.count = 0;
      leaves.count = 0;
      // Keep a rolling neighbourhood. Cached patches have permanent positions.
      if (cache.size > 840)
        for (const key of cache.keys()) {
          const a = Math.round(key / 4096),
            b = key - 4096 * a;
          if (Math.abs(ix - a) > span + 2 || Math.abs(iz - b) > span + 2) cache.delete(key);
        }
      for (let u = ix - span; u <= ix + span; u++)
        for (let v = iz - span; v <= iz + span; v++) {
          const px = u * size + 1 - x,
            pz = v * size + 1 - z,
            d = Math.hypot(px, pz);
          if (d > outer + 2.5 || px * dx + pz * dz < slope * d - 3.9) continue;
          const detailed = d <= reach + 2.5;
          for (const p of seedCell(u, v, detailed)) {
            if (!detailed && !p.wide) break;
            const ax = p.x - x,
              az = p.z - z,
              r = Math.sqrt(ax * ax + az * az),
              forward = ax * dx + az * dz;
            if (
              r > (p.wide ? outer + 0.93 : p.fallen ? reach + 0.93 : fineLimit) ||
              forward < r * slope - 1.12 ||
              patch.count >= patch.instanceMatrix.count
            )
              continue;
            // Allow for the full movement between updates, the gust at
            // the blade tip and the widest clump. Never shorten a blade.
            const pad = 1.32 + 0.16 * r;
            const depth = screen < 0 ? Math.max(0, forward - pad) : forward + pad;
            if (p.y + 0.19 * p.tall + depth * screen < y - 0.2) continue;
            if (p.fallen && r < reach && leaves.count < leaves.instanceMatrix.count) {
              const fade = Math.min(1, (reach - r) * 0.44);
              const c = p.c * fade,
                s = p.s * fade;
              matrix.set(c, 0, s, p.x, 0, fade, 0, p.y + 0.013, -s, 0, c, p.z, 0, 0, 0, 1);
              const age = 0.5 + 0.5 * p.c;
              color.setRGB(0.16 + 0.28 * age, 0.09 + 0.14 * p.g, 0.027 + 0.04 * age);
              leaves.setMatrixAt(leaves.count, matrix);
              leaves.setColorAt(leaves.count++, color);
            }
            matrix.set(p.c, 0, p.s, p.x, 0, p.tall, 0, p.y, -p.s, 0, p.c, p.z, 0, 0, 0, 1);
            patch.setMatrixAt(patch.count, matrix);
            patch.setColorAt(patch.count++, color.setRGB(p.r, p.g, p.b));
          }
        }
      for (const mesh of [patch, leaves]) {
        mesh.visible = mesh.count > 0;
        if (!mesh.visible) continue;
        upload(mesh.instanceMatrix, mesh.count);
        upload(mesh.instanceColor, mesh.count);
      }
    },
    dispose() {
      cache.clear();
      patch.removeFromParent();
      patch.dispose();
      geometry.dispose();
      grass.dispose();
      leaves.removeFromParent();
      leaves.dispose();
      leaves.geometry.dispose();
      leaves.material.dispose();
    },
  };
}
