import * as T from 'three';
import { layout, clamp } from './layout';
import { viewSlope, upload } from './foliage';

// Ground heights and occlusion are sampled from the rendered triangles.
// Matching the analytical terrain alone leaves tufts floating on steep banks.
function groundSampler(field) {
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

function tuft() {
  const positions = [],
    normals = [],
    colors = [],
    indices = [];
  for (let i = 0; i < 6; i++) {
    const angle = i * 2.4,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const h = 0.062 + 0.091 * (0.5 + 0.5 * Math.sin(i * 4.2)),
      width = 0.006 + 0.003 * (i % 3);
    const bend = 0.045 + 0.023 * (i % 4),
      offset = 0.019 * i;
    const a = positions.length / 3;
    for (const [t, k] of [
      [0, -1],
      [0, 1],
      [0.57, -0.64],
      [0.57, 0.64],
      [1, 0],
    ]) {
      const r = offset + bend * t * t;
      positions.push(c * r - s * width * k, h * t, s * r + c * width * k);
      normals.push(c * 0.28, 0.96, s * 0.28);
      const illumination = 0.23 + 0.89 * t;
      colors.push(0.27 * illumination, 0.4 * illumination, 0.105 * illumination);
    }
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2, a + 2, a + 3, a + 4);
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  shape.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  shape.setIndex(indices);
  return shape;
}

export function createMeadow(scene, field, compact) {
  const geometry = tuft(),
    clock = { value: 0 },
    sample = groundSampler(field);
  const reach = compact ? 7 : 9.5;
  const grass = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.gustTime = clock;
    shader.vertexShader =
      'uniform float gustTime;\n' +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        `
      vec2 root=instanceMatrix[3].xz;
      float f=1.-smoothstep(${(reach * 0.42).toFixed(2)},${reach.toFixed(1)},distance(root,cameraPosition.xz));
      float phase=dot(root,vec2(.48,.27))-gustTime*1.28;
      float gust=sin(phase)+.38*sin(phase*2.43+root.y*2.8);
      float weight=position.y*position.y;
      transformed*=f;
      vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
      mvPosition.xz+=vec2(1.,.54)*gust*weight*1.63*f;
      mvPosition=viewMatrix*mvPosition;
      gl_Position=projectionMatrix*mvPosition;
    `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal*=faceDirection;',
    );
  };
  const patch = new T.InstancedMesh(geometry, grass, compact ? 2800 : 6200);
  patch.count = 0;
  patch.frustumCulled = false;
  patch.receiveShadow = true;
  patch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const color = new T.Color(),
    matrix = new T.Matrix4();
  patch.setColorAt(0, color);
  patch.instanceColor.setUsage(T.DynamicDrawUsage);
  scene.add(patch);
  const cache = new Map();
  const size = 2,
    span = Math.ceil(reach / size) + 1;
  function seedCell(ix, iz) {
    const key = ix * 4096 + iz;
    const cached = cache.get(key);
    if (cached) return cached;
    let seed = Math.imul(ix, 284351) ^ Math.imul(iz, 603173) ^ 82131;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const x0 = ix * size,
      z0 = iz * size,
      list = [];
    const count = compact ? 42 : 60;
    for (let i = 0; i < count; i++) {
      const x = x0 + size * rand(),
        z = z0 + size * rand();
      if (!layout.isClear(x, z, 0.056)) continue;
      const { y, shade } = sample(x, z);
      const wave = Math.sin(x * 0.65 + z * 0.88) * Math.cos(z * 0.53 - x * 0.32);
      const tall = clamp(0.77 + 0.73 * rand() + wave * 0.46, 0.42, 1.94);
      const az = rand() * Math.PI * 2,
        scale = 0.76 + 0.64 * rand();
      const light = shade * (0.6 + 0.55 * rand());
      list.push({
        x,
        y: y - 0.013,
        z,
        tall,
        c: Math.cos(az) * scale,
        s: Math.sin(az) * scale,
        r: light * (0.71 + 0.22 * rand() + wave * 0.1),
        g: light,
        b: light * (0.7 + rand() * 0.33),
      });
    }
    cache.set(key, list);
    return list;
  }
  let lastX = Infinity,
    lastZ = Infinity,
    lastYaw = 0,
    priorSlope = 0;
  return {
    update(time, camera) {
      clock.value = time;
      const { x, z } = camera.position,
        yaw = -camera.rotation.y,
        slope = viewSlope(camera);
      if (
        Math.hypot(x - lastX, z - lastZ) < 0.7 &&
        Math.abs(lastYaw - yaw) < 0.16 &&
        Math.abs(slope - priorSlope) < 0.085
      )
        return;
      lastX = x;
      lastZ = z;
      lastYaw = yaw;
      priorSlope = slope;
      const dx = Math.sin(yaw),
        dz = -Math.cos(yaw),
        ix = Math.floor(x / size),
        iz = Math.floor(z / size);
      patch.count = 0;
      // Keep a rolling neighbourhood. Cached patches have permanent positions.
      if (cache.size > 430)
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
          if (d > reach + 2.5 || px * dx + pz * dz < slope * d - 3.9) continue;
          for (const p of seedCell(u, v)) {
            const ax = p.x - x,
              az = p.z - z,
              r = Math.sqrt(ax * ax + az * az);
            if (
              r > reach + 0.93 ||
              ax * dx + az * dz < r * slope - 1.12 ||
              patch.count >= patch.instanceMatrix.count
            )
              continue;
            matrix.set(p.c, 0, p.s, p.x, 0, p.tall, 0, p.y, -p.s, 0, p.c, p.z, 0, 0, 0, 1);
            patch.setMatrixAt(patch.count, matrix);
            patch.setColorAt(patch.count++, color.setRGB(p.r, p.g, p.b));
          }
        }
      if (patch.count) {
        upload(patch.instanceMatrix, patch.count);
        upload(patch.instanceColor, patch.count);
      }
      patch.visible = patch.count > 0;
    },
    dispose() {
      cache.clear();
      patch.removeFromParent();
      patch.dispose();
      geometry.dispose();
      grass.dispose();
    },
  };
}
