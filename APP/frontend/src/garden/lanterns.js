import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { viewSlope, upload } from './foliage';
import { height, layout } from './layout';

// Follow the verge by distance along the curve, leaving crossings, benches
// and parking areas clear. All the metalwork shares one instanced draw.
export function linePaths(scene, structures, trunks) {
  const positions = [];
  const lamps = structures.lanterns;
  function place(x, z) {
    if (
      layout.reserved(x, z, 0.32) ||
      layout.onTerrace(x, z, 0.32) ||
      !layout.isClear(x, z, 0.14) ||
      structures.feeders?.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 2.2 ** 2) ||
      trunks.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (p.r + 0.42) ** 2)
    )
      return false;
    if (lamps.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 5.4 ** 2)) return false;
    const y = height(x, z);
    positions.push(new T.Matrix4().makeTranslation(x, y, z));
    structures.colliders.push({ x, z, r: 0.13, material: 'metal' });
    lamps.push({ x, y: y + 1.68, z, size: 0.29, reach: 9.6, range: 182 });
    return true;
  }
  for (const side of [-1, 1]) {
    place(side * 2.91, 123.7);
    place(side * 2.92, 105.8);
  }
  for (const { line, width, type } of layout.paths) {
    let next = 8,
      side = 1;
    for (let j = 1; j < line.length; j++) {
      const a = line[j - 1],
        b = line[j],
        dx = b.x - a.x,
        dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      while (next < length) {
        const x = a.x + (dx * next) / length,
          z = a.z + (dz * next) / length;
        const t = ((width * 0.5 + 0.36) * side) / length;
        if (place(x + dz * t, z - dx * t) || place(x - dz * t, z + dx * t)) side *= -1;
        next += type === 'brick' ? 14 : 18;
      }
      next -= length;
    }
  }
  const parts = [];
  function turn(y, top, base, h, brass = false, x = 0, z = 0) {
    const geo = new T.CylinderGeometry(top, base, h, 8).translate(x, y, z);
    const tone = new T.Color(brass ? 0xbc914d : 0x203530);
    const colour = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colour.length; i += 3) tone.toArray(colour, i);
    geo.setAttribute('color', new T.BufferAttribute(colour, 3));
    parts.push(geo);
  }
  turn(0.09, 0.115, 0.146, 0.25);
  turn(0.24, 0.063, 0.117, 0.08);
  turn(0.31, 0.064, 0.064, 0.04, true);
  turn(0.87, 0.042, 0.057, 1.11);
  turn(1.399, 0.068, 0.055, 0.048, true);
  turn(1.47, 0.16, 0.055, 0.1);
  turn(1.527, 0.161, 0.161, 0.024, true);
  for (const a of [0, 1, 2, 3])
    turn(
      1.68,
      0.012,
      0.013,
      0.32,
      false,
      0.132 * Math.cos((a * Math.PI) / 2),
      0.132 * Math.sin((a * Math.PI) / 2),
    );
  turn(1.85, 0.195, 0.195, 0.04);
  turn(1.93, 0.054, 0.197, 0.13);
  turn(2.02, 0.015, 0.044, 0.084, true);
  function batch(geo, mat) {
    const mesh = new T.InstancedMesh(geo, mat, positions.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.layers.enable(1);
    scene.add(mesh);
    return mesh;
  }
  const frame = batch(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.47, metalness: 0.55 }),
  );
  parts.forEach((part) => part.dispose());
  frame.receiveShadow = true;
  const glass = new T.MeshStandardMaterial({ color: 0xe8dbc0, roughness: 0.37 });
  glass.userData.lantern = true;
  const bulb = batch(new T.CylinderGeometry(0.13, 0.122, 0.31, 8).translate(0, 1.68, 0), glass);
  frame.frustumCulled = bulb.frustumCulled = false;
  frame.castShadow = true;
  // At distance the glass is subpixel. Keep the glow visible but skip
  // the small metal fixtures outside the current section of the garden.
  let centreX = Infinity,
    centreZ = Infinity,
    direction = Infinity,
    previousSlope = Infinity;
  return function updateLights({ x, z }, camera) {
    const yaw = camera ? -camera.rotation.y : 0,
      slope = camera ? viewSlope(camera) : -1;
    if (
      (x - centreX) ** 2 + (z - centreZ) ** 2 < 16 &&
      Math.abs(direction - yaw) < 0.12 &&
      Math.abs(previousSlope - slope) < 0.06
    )
      return;
    direction = yaw;
    previousSlope = slope;
    const fx = Math.sin(yaw),
      fz = -Math.cos(yaw);
    centreX = x;
    centreZ = z;
    let count = 0;
    for (const pose of positions) {
      const dx = pose.elements[12] - x,
        dz = pose.elements[14] - z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 85 ** 2 || (d2 > 42 ** 2 && dx * fx + dz * fz < slope * Math.sqrt(d2) - 5)) continue;
      frame.setMatrixAt(count, pose);
      bulb.setMatrixAt(count++, pose);
    }
    frame.count = bulb.count = count;
    if (count) {
      upload(frame.instanceMatrix, count);
      upload(bulb.instanceMatrix, count);
    }
  };
}

// Store incident intensity, source height and horizontal direction in one
// map. The cost per shaded pixel stays constant as more paths are added.
export function bakeLamps(lamps) {
  const width = 1536,
    rows = 1152;
  const data = new Uint8ClampedArray(width * rows * 4);
  for (const { x, y, z, reach } of lamps) {
    const u = width / 2 + x * 2 - 0.5,
      v = rows / 2 + z * 2 - 0.5,
      r = reach * 2;
    for (let i = Math.max(0, Math.floor(v - r)); i <= Math.min(rows - 1, v + r); i++) {
      for (let j = Math.max(0, Math.floor(u - r)); j <= Math.min(width - 1, u + r); j++) {
        const dx = u - j,
          dz = v - i,
          d2 = dx * dx + dz * dz;
        if (d2 >= r * r) continue;
        const n = 4 * (i * width + j);
        const t = d2 / (r * r);
        const intensity = (242 * (1 - t) ** 2) / (1 + 9 * t);
        const previous = data[n];
        const weight = intensity / (previous + intensity);
        const gain = 124 / Math.sqrt(d2 + 2);
        data[n] += intensity;
        data[n + 1] += (y * 16 - data[n + 1]) * weight;
        data[n + 2] += (128 + dx * gain - data[n + 2]) * weight;
        data[n + 3] += (128 + dz * gain - data[n + 3]) * weight;
      }
    }
  }
  const texture = new T.DataTexture(new Uint8Array(data.buffer), width, rows);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// Camera-facing luminous glass with a faint outer halo. Depth testing
// hides it behind trunks and buildings, including in the reflected view.
export function halos(scene, lamps, dusk) {
  const shape = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2, 2));
  const centres = [],
    sizes = [];
  for (const p of lamps) {
    centres.push(p.x, p.y, p.z);
    sizes.push(p.size, p.range);
  }
  shape.instanceCount = lamps.length;
  shape.setAttribute('centre', new T.InstancedBufferAttribute(new Float32Array(centres), 3));
  shape.setAttribute('lamp', new T.InstancedBufferAttribute(new Float32Array(sizes), 2));
  const glow = new T.Mesh(
    shape,
    new T.ShaderMaterial({
      uniforms: { dusk },
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      vertexShader: `
      attribute vec3 centre;
      attribute vec2 lamp;
      varying vec2 disc;
      varying float strength;
      void main(){
        vec4 p=viewMatrix*vec4(centre,1.);
        float dist=length(p.xyz);
        strength=(1.-smoothstep(lamp.y*.65,lamp.y,dist))*smoothstep(.35,1.2,dist);
        disc=position.xy;
        p.xy+=disc*(lamp.x*4.8+.0035*dist);
        p.z+=lamp.x*.73;
        gl_Position=projectionMatrix*p;
      }`,
      fragmentShader: `
      varying vec2 disc;
      varying float strength;
      uniform float dusk;
      void main(){
        float r=length(disc);
        float haze=.44*exp(-4.8*r)*(1.-smoothstep(.6,1.,r));
        vec3 light=vec3(1.,.51,.13)*haze+vec3(1.,.74,.36)*.65*exp(-125.*r*r);
        gl_FragColor=vec4(light,strength*smoothstep(.22,.93,dusk));
      }`,
    }),
  );
  glow.layers.enable(1);
  glow.frustumCulled = false;
  glow.renderOrder = 3;
  scene.add(glow);
  return glow;
}
