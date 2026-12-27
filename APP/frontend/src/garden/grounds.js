import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, height, layout, shoreDistance } from './layout';
import { rippleSlopes, waterShader } from './pond';
import { viewSlope, upload } from './foliage';
import { snowGLSL } from './snow';
import textures from './data/textures.json';

export function surfaceMaterials(loader) {
  const maps = {};
  textures.surfaces.forEach((name) => {
    const tex = loader.load('/garden/grounds/' + name + '.webp');
    tex.colorSpace = name.endsWith('-n') ? T.NoColorSpace : T.SRGBColorSpace;
    if (name !== 'daylight') tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = ['path', 'gravel', 'oak'].includes(name) ? 4 : 2;
    maps[name] = tex;
  });
  function surface(name, tint, roughness = 0.82) {
    return new T.MeshStandardMaterial({
      map: maps[name],
      color: tint,
      roughness,
      normalMap: maps[name + '-n'] || null,
      normalScale: new T.Vector2(0.53, 0.53),
    });
  }
  const grass = new T.MeshLambertMaterial({ map: maps.lawn });
  grass.vertexColors = true;
  grass.onBeforeCompile = (shader) => {
    shader.uniforms.shoreRock = { value: maps.rock };
    shader.uniforms.earth = { value: maps.soil };
    shader.uniforms.blades = { value: maps['lawn-n'] };
    shader.vertexShader =
      'varying vec3 worldPoint;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n worldPoint=position; transformed.y+=seasons.w*.029*smoothstep(.21,.93,position.y);',
      );
    shader.fragmentShader =
      snowGLSL +
      'uniform sampler2D shoreRock, earth, blades; varying vec3 worldPoint;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p=worldPoint.xz;
      if (worldPoint.y < -1.55) {
        diffuseColor.rgb=vec3(.012,.045,.033);
      } else {
        vec3 blade=texture2D(map,p/2.6).rgb;
        vec3 variation=texture2D(map,(p.yx+8.)/17.).rgb;
        vec3 bump=texture2D(blades,p/2.6).rgb-.5;
        // Keep texture on distant grass once fine detail has mip-filtered away.
        vec2 swath=mat2(.81,-.59,.59,.81)*p;
        vec3 tuft=texture2D(map,swath*.13+variation.rg*.41).rgb;
        float sweep=clamp(4.5*(tuft.r-variation.g)+.3,-1.,1.);
        float wear=clamp(.70+variation.g*1.05+.22*sweep+dot(bump.xy,vec2(-.54,.47)),.45,1.45);
        vec3 field=mix(blade,tuft,.28)*mix(vec3(.17,.44,.42),vec3(.42,.74,.47),clamp(.31+variation.g*1.72+sweep*.4,0.,1.))*wear;
        // Accumulated shade and root density break up the lawn under beds.
        vec3 soil=texture2D(earth,p*.57+variation.rg*.042).rgb;
        float roots=1.-smoothstep(.23,.68,vColor.g+.19*(blade.r-.18));
        field=mix(field,soil*vec3(1.42,1.28,.98),roots*.82);
        if(worldPoint.y<1.){
          vec3 bank=texture2D(shoreRock,p/2.7).rgb*(.45+variation.g);
          field=mix(bank,field,smoothstep(.13,.83,worldPoint.y+.28*blade.r));
          field=mix(vec3(.012,.045,.033),field,smoothstep(-1.55,.14,worldPoint.y));
        }
        field*=vec3(1.)+seasons.x*vec3(.22,.16,-.04)+seasons.z*vec3(.73,-.18,-.29);
        diffuseColor.rgb=field*(1.-weather.z*.28);
        if(seasons.w>0.){
          float thaw=smoothstep(.30,.93,weather.z);
          float depth=.58+skyState.y*.12+.46*variation.g+.43*(wear-.82)-.37*roots-.52*thaw;
          float snow=seasons.w*smoothstep(.13,.68,worldPoint.y+tuft.r)*smoothstep(.04,.48,depth);
          float press=imprint(p);
          float relief=.85+.22*(wear-.8)+.23*bump.x+.14*blade.g;
          vec3 drift=mix(vec3(.43,.55,.69),vec3(.75,.83,.91),smoothstep(.13,.96,depth))*relief;
          diffuseColor.rgb=mix(diffuseColor.rgb,drift*(1.-.52*press),snow);
        }
      }
    `,
      );
  };
  const brick = surface('path', 0xffebd5, 0.76);
  const gravel = surface('gravel', 0x998a79);
  for (const mat of [brick, gravel]) {
    // Centimetre-scale dirt, lichen and aggregate on the shoulders.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.edgeSoil = { value: maps.soil };
      shader.vertexShader =
        'attribute float verge; varying float shoulder;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n shoulder=verge; float bank=smoothstep(.38,.78,verge); transformed.y+=seasons.w*(.018+(.044+.015*sin(position.x*2.4+position.z))*bank*(1.-.72*weather.z)-.104*smoothstep(.78,1.,verge));',
        );
      shader.fragmentShader =
        snowGLSL +
        'uniform sampler2D edgeSoil; varying float shoulder;\n' +
        shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          #include <map_fragment>
          vec3 grit=texture2D(edgeSoil,vMapUv*.83).rgb;
          float roughnessMask=texture2D(edgeSoil,vMapUv*.13).g;
          float age=smoothstep(.68,1.07,shoulder+.31*grit.r+.52*roughnessMask);
          diffuseColor.rgb*=.84+roughnessMask*1.37+.5*grit.r;
          diffuseColor.rgb=mix(diffuseColor.rgb,grit*vec3(.93,1.23,.79),age*.69);
          float poolMask=1.-smoothstep(.044,.19,roughnessMask+.14*grit.r+.17*age);
          float wet=weather.z*(.43+.57*poolMask);
          diffuseColor.rgb*=1.-.57*wet;
          float cover=0.;
          if(seasons.w>0.){
            // Traffic compacts the centre. Wind and grit break up the banks.
            vec2 point=gardenPosition.xz;
            float thaw=smoothstep(.3,.92,weather.z);
            vec2 grains=texture2D(edgeSoil,point*.43).rg;
            float shoulderNoise=roughnessMask*1.41+grit.g*.67+grains.g*.82-.21;
            float drift=smoothstep(.26,.9,shoulder+shoulderNoise);
            float depth=.29+drift*.5+shoulderNoise+.17*skyState.y-.48*thaw;
            float pressure=imprint(point);
            cover=seasons.w*smoothstep(-.12,.43,depth);
            vec3 crust=mix(vec3(.28,.355,.43),vec3(.6,.69,.8),smoothstep(.01,.91,depth));
            float spark=clamp(.86+.85*grit.r+.76*grains.r,.81,1.26);
            float edge=smoothstep(.53,.91,shoulder+shoulderNoise*.32);
            crust*=spark*(1.-.52*pressure)*(1.-.19*edge);
            crust+=vec3(.11,.12,.14)*edge*(1.-edge);
            diffuseColor.rgb=mix(diffuseColor.rgb,crust,cover);
          }
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor=mix(mix(roughnessFactor,.16,wet),.88,cover);
        `,
          );
    };
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -1;
    mat.polygonOffsetUnits = -1;
  }
  return {
    maps,
    grass,
    brick,
    gravel,
    stone: surface('stone', 0xefe5cd),
    sand: surface('sandstone', 0xfff3da),
    wood: surface('oak', 0xc6edda, 0.64),
    rock: surface('rock', 0xacafa4),
  };
}

function ground(scene, mat, paths) {
  // Dense cells around the waterline keep the mesh and the physics surface in sync.
  const t = new T.PlaneGeometry(1, 1, 246, 208);
  const c = [],
    p = t.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2,
      v = -p.getY(i) * 2;
    const x = u * (134 + 458 * u * u * u * u),
      z = v * (105 + 355 * v * v * v * v);
    let y = height(x, z);
    // A long triangle on the uphill side can span the level pad even
    // when its vertices lie outside it. Cut back only the high verge.
    for (const { center } of layout.gazebos) {
      const dx = x - center.x,
        dz = z - center.z;
      if (Math.abs(dx) >= 11 || Math.abs(dz) >= 11 || y <= center.y + 0.08) continue;
      const d = Math.hypot(dx, dz);
      if (d < 11 && layout.pathDistance(x, z, true) >= 0.5)
        y = Math.min(y, center.y + Math.max(0.08, (d - 8.75) * 0.16));
    }
    p.setXYZ(i, x, y, z);
    t.attributes.uv.setXY(i, x / 3.5, z / 3.5);
    const shade = 0.86 + 0.08 * Math.cos(x * 0.23 + z * 0.4) + 0.07 * Math.sin(z * 0.14);
    c.push(shade, shade, shade);
  }
  t.setAttribute('color', new T.Float32BufferAttribute(c, 3));
  t.computeVertexNormals();
  const field = new T.Mesh(t, mat.grass);
  field.receiveShadow = true;
  field.layers.enable(1);
  scene.add(field);
  const strips = { brick: [], gravel: [] };
  for (const { line, width, type } of layout.paths) {
    const last = line.length - 1,
      loop = line[0] === line[last];
    let distance = 0;
    const vertices = [],
      uv = [],
      verge = [],
      indices = [];
    const count = 8;
    function section(x, z, angle) {
      for (let k = 0; k <= count; k++) {
        const side = width * (k / count - 0.5);
        const px = x + Math.cos(angle) * side,
          pz = z + Math.sin(angle) * side;
        vertices.push(px, height(px, pz) + 0.035 + (type === 'brick' ? 0.009 : 0), pz);
        uv.push(side / 2.1, distance / 2.1);
        verge.push((Math.abs(side) * 2) / width);
        const j = vertices.length / 3 - 1;
        if (k > 0 && j > count) indices.push(j - count - 2, j - 1, j - count - 1, j - 1, j, j - count - 1);
      }
    }
    const normals = line.map((p, i) => {
      const a = line[i > 0 ? i - 1 : loop ? last - 1 : 0],
        b = line[i < last ? i + 1 : loop ? 1 : last];
      return Math.atan2(b.x - a.x, a.z - b.z);
    });
    for (let i = 1; i <= last; i++) {
      const a = line[i - 1],
        b = line[i];
      const len = Math.hypot(b.x - a.x, b.z - a.z),
        steps = Math.ceil(len / 1.3);
      const diff = normals[i] - normals[i - 1];
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      for (let j = 0; j < steps; j++) {
        section(
          a.x + ((b.x - a.x) * j) / steps,
          a.z + ((b.z - a.z) * j) / steps,
          normals[i - 1] + (turn * j) / steps,
        );
        distance += len / steps;
      }
    }
    section(line[last].x, line[last].z, normals[last]);
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute('verge', new T.Float32BufferAttribute(verge, 1));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    strips[type].push(geo);
  }
  for (const [type, geos] of Object.entries(strips)) {
    mat[type].side = T.DoubleSide;
    // A ring wraps around the viewer, so its original bounding sphere
    // always intersects the camera. Batch by finish, then cull short runs.
    const mesh = new T.Mesh(mergeGeometries(geos), mat[type]);
    mesh.renderOrder = -1;
    mesh.receiveShadow = true;
    paths.push(mesh);
    scene.add(mesh);
  }
  return field;
}

// Keep the vertex grid unchanged, but submit only its visible blocks. One
// index buffer and a generous margin cover both the eye and its reflection.
function visibleGround(field, paths, water) {
  const geo = field.geometry,
    position = geo.attributes.position;
  const { widthSegments: cols, heightSegments: rows } = geo.parameters;
  const blockSize = 8,
    blocks = [];
  const index = geo.index;
  const packed = new index.array.constructor(index.count);
  let offset = 0;
  for (let j = 0; j < rows; j += blockSize)
    for (let i = 0; i < cols; i += blockSize) {
      const endX = Math.min(cols, i + blockSize),
        endZ = Math.min(rows, j + blockSize);
      const x0 = position.getX(i),
        x1 = position.getX(endX);
      const z0 = position.getZ(j * (cols + 1)),
        z1 = position.getZ(endZ * (cols + 1));
      const first = offset;
      // The deep pond has a flat bed. Keep the shore grid intact, but
      // collapse fully submerged, level patches to two triangles.
      const stride = cols + 1;
      let flat = true;
      for (let row = j; flat && row <= endZ; row++)
        for (let col = i; col <= endX; col++) {
          if (position.getY(row * stride + col) > -3.09) {
            flat = false;
            break;
          }
        }
      if (flat) {
        const a = j * stride + i,
          b = endZ * stride + i;
        const c = j * stride + endX,
          d = endZ * stride + endX;
        packed.set([a, b, c, b, d, c], offset);
        offset += 6;
      } else
        for (let z = j; z < endZ; z++) {
          const start = 6 * (z * cols + i),
            count = 6 * (endX - i);
          packed.set(index.array.subarray(start, start + count), offset);
          offset += count;
        }
      blocks.push({
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        margin: Math.hypot(x1 - x0, z1 - z0) * 0.5 + 4,
        indices: packed.subarray(first, offset),
      });
    }
  const sets = [sectorBatch(field, blocks)];
  for (const path of paths) sets.push(sectorBatch(path, sections(path.geometry, 8 * 6 * 16)));
  // A row of water vertices runs along local X. Split it evenly so that
  // no section wraps to the opposite bank. The pond lies in the X/-Y plane.
  sets.push(sectorBatch(water, sections(water.geometry, 16 * 6, true)));
  let x = Infinity,
    z = Infinity,
    yaw = 0,
    slope = 0;
  return (camera) => {
    const next = viewSlope(camera);
    if (
      Math.abs(next - slope) < 0.06 &&
      Math.abs(yaw + camera.rotation.y) < 0.12 &&
      Math.hypot(x - camera.position.x, z - camera.position.z) < 3
    )
      return;
    x = camera.position.x;
    z = camera.position.z;
    yaw = -camera.rotation.y;
    slope = next;
    const nx = Math.sin(yaw),
      nz = -Math.cos(yaw);
    const sine = Math.sqrt(Math.max(0, 1 - slope * slope));
    for (const update of sets) update(x, z, nx, nz, sine, slope);
  };
}

function sections(geometry, stride, pond = false) {
  const source = geometry.index.array.slice();
  const p = geometry.attributes.position;
  const blocks = [];
  for (let i = 0; i < source.length; i += stride) {
    const indices = source.subarray(i, i + stride);
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const vertex of indices) {
      const x = p.getX(vertex), z = pond ? -p.getY(vertex) : p.getZ(vertex);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, z);
      bottom = Math.max(bottom, z);
    }
    blocks.push({
      x: (left + right) / 2, z: (top + bottom) / 2,
      margin: Math.hypot(right - left, bottom - top) * 0.5 + 4,
      indices,
    });
  }
  return blocks;
}

function sectorBatch(mesh, blocks) {
  const geo = mesh.geometry;
  const index = geo.index.setUsage(T.DynamicDrawUsage);
  return (x, z, nx, nz, sine, slope) => {
    let dirty = false;
    for (const block of blocks) {
      const dx = block.x - x, dz = block.z - z;
      const forward = dx * nx + dz * nz;
      const lateral = Math.abs(dx * nz - dz * nx);
      const visible = forward * sine + block.margin >= slope * lateral;
      if (block.visible !== visible) dirty = true;
      block.visible = visible;
    }
    if (!dirty) return;
    let count = 0;
    for (const block of blocks) {
      if (!block.visible) continue;
      index.array.set(block.indices, count);
      count += block.indices.length;
    }
    geo.setDrawRange(0, count);
    if (!count) return;
    index.clearUpdateRanges();
    index.addUpdateRange(0, count);
    index.needsUpdate = true;
  };
}

function shoreStones(scene, material) {
  // Cluster worn rock into small exposed shelves with open stretches between them.
  const rock = new T.IcosahedronGeometry(1, 1);
  const pos = rock.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i);
    const scale = 1 + 0.087 * Math.sin(x * 4.4 + y * 6.5 - z * 3.7);
    pos.setXYZ(i, x * scale, y * scale, z * scale);
  }
  rock.computeVertexNormals();
  const locations = [],
    pose = new T.Object3D();
  const hue = new T.Color();
  let seed = 520;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const limit = 1450;
  for (const p of layout.shoreline) {
    if (rand() < 0.42) continue;
    for (let i = 0; i < 14; i++) {
      const dx = rand() - 0.5,
        dz = rand() - 0.5;
      const x = p.x + dx * 5,
        z = p.z + dz * 5;
      if (
        Math.abs(shoreDistance(x, z)) > 0.86 ||
        layout.docks.some((d) => Math.hypot(x - d.shoreX, z - d.shoreZ) < 2)
      )
        continue;
      if (locations.length >= limit) break;
      const r = (0.09 + Math.pow(rand(), 2) * 0.51) * (1 - Math.abs(dx * dz));
      pose.position.set(x, height(x, z) - r * 0.095, z);
      pose.rotation.set(rand() * 0.65, rand() * 6, rand() * 0.35);
      pose.scale.set(r * (1 + rand()), r * 0.67, r);
      pose.updateMatrix();
      locations.push({ x, z, transform: pose.matrix.clone(), light: 0.53 + rand() * 0.67 });
    }
  }
  const near = new T.InstancedMesh(rock, material, locations.length);
  const far = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), material, locations.length);
  near.castShadow = near.receiveShadow = true;
  for (const mesh of [near, far]) {
    mesh.layers.enable(1);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0, hue);
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
  }
  let lastX = Infinity,
    lastZ = Infinity,
    lastYaw = Infinity,
    lastSlope = Infinity;
  return (camera) => {
    const { x, z } = camera.position,
      yaw = -camera.rotation.y,
      slope = viewSlope(camera);
    if (
      (lastX - x) ** 2 + (lastZ - z) ** 2 < 4 &&
      Math.abs(yaw - lastYaw) < 0.13 &&
      Math.abs(lastSlope - slope) < 0.06
    )
      return;
    lastX = x;
    lastZ = z;
    lastYaw = yaw;
    lastSlope = slope;
    near.count = far.count = 0;
    const fx = Math.sin(yaw),
      fz = -Math.cos(yaw);
    for (const p of locations) {
      const dx = p.x - x,
        dz = p.z - z,
        d2 = dx * dx + dz * dz;
      // Keep all possible shadow casters around the visitor. Outside this
      // band the stones need only a distant silhouette facing the camera.
      if (d2 > 142 * 142 || (d2 > 41 * 41 && dx * fx + dz * fz < Math.sqrt(d2) * slope - 4)) continue;
      const mesh = d2 < 41 * 41 ? near : far;
      mesh.setMatrixAt(mesh.count, p.transform);
      mesh.setColorAt(mesh.count++, hue.setScalar(p.light));
    }
    for (const mesh of [near, far]) {
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      upload(mesh.instanceMatrix, mesh.count);
      upload(mesh.instanceColor, mesh.count);
    }
  };
}

export function makeGrounds(scene, mat, gl, climate) {
  const paths = [];
  const field = ground(scene, mat, paths);
  const updateStones = shoreStones(scene, mat.rock);
  const sky = mat.maps.daylight;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.environment = sky;
  scene.environmentIntensity = 0.38;
  scene.environmentRotation.y = 2.12;
  scene.fog = new T.FogExp2(0xb0c2bf, 0.003);
  const ambience = new T.HemisphereLight(0xdbeaff, 0x998262, 1.39);
  const sun = new T.DirectionalLight(0xffe2b2, 4.65);
  sun.castShadow = true;
  const mobile = gl.domElement.clientWidth < 780 || window.matchMedia('(pointer:coarse)').matches;
  sun.shadow.mapSize.setScalar(mobile ? 1024 : 1536);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 172 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00016;
  sun.shadow.normalBias = 0.024;
  sun.shadow.radius = 2;
  scene.add(ambience, sun, sun.target);
  ambience.layers.enable(1);
  sun.layers.enable(1);
  const surface = new T.PlaneGeometry(218, 165, 112, 88);
  const points = surface.attributes.position;
  const depth = Float32Array.from({ length: points.count }, (_, i) =>
    clamp(-height(points.getX(i), -points.getY(i)) / 3.1, 0, 1),
  );
  surface.setAttribute('depthBelow', new T.BufferAttribute(depth, 1));
  const water = new Reflector(surface, {
    shader: waterShader,
    textureWidth: mobile ? 320 : 512,
    textureHeight: mobile ? 192 : 320,
    multisample: 0,
    clipBias: 0.001,
  });
  // The mirror sees the banks, canopy and piers. Skip the hull, fish,
  // ground cover and tiny details that break up at reflection resolution.
  water.camera.layers.set(1);
  water.rotation.x = -Math.PI / 2;
  const uniforms = water.material.uniforms;
  Object.assign(uniforms, climate.uniforms);
  uniforms.waveMap.value = rippleSlopes();
  water.material.transparent = true;
  water.material.depthWrite = false;
  water.renderOrder = 2;
  let lastReflection = -10,
    lastShadow = -10,
    previousLook = 0,
    previousPitch = 0;
  const drawReflection = water.onBeforeRender.bind(water);
  const supported = !!gl.extensions.has('EXT_color_buffer_float');
  uniforms.reflection.value = supported ? 1 : 0;
  // Render a small guard band beyond the viewport so ripples and head
  // turns can sample the reflected bank right up to the edges.
  const mirrorView = new T.PerspectiveCamera();
  let lastX = Infinity,
    lastZ = Infinity,
    lastY = Infinity,
    lastAspect = 0,
    lastFov = 0;
  let now = 0,
    interval = 0.08,
    moveCamera = false;
  water.onBeforeRender = (renderer, world, camera) => {
    if (!supported || (!moveCamera && now - lastReflection < interval)) return;
    mirrorView.matrixWorld.copy(camera.matrixWorld);
    mirrorView.far = camera.far;
    mirrorView.projectionMatrix.copy(camera.projectionMatrix);
    mirrorView.projectionMatrix.elements[0] *= 0.85;
    mirrorView.projectionMatrix.elements[5] *= 0.87;
    drawReflection(renderer, world, mirrorView);
    previousLook = camera.rotation.y;
    previousPitch = camera.rotation.x;
    lastX = camera.position.x;
    lastY = camera.position.y;
    lastZ = camera.position.z;
    lastAspect = camera.aspect;
    lastFov = camera.fov;
    lastReflection = now;
    moveCamera = false;
  };
  scene.add(water);
  const cull = visibleGround(field, paths, water);
  const bow = { value: new T.Vector3() };
  return {
    field,
    climate,
    ambience,
    sun,
    dusk: uniforms.dusk,
    moon: uniforms.moon,
    bow,
    lampMap: uniforms.lampMap,
    clock: uniforms.clock,
    refresh() {
      moveCamera = true;
    },
    prepareMirror(group) {
      if (!supported) return;
      // The mirror renders linear colour, so it has its own set of shader
      // programs. Collect references without reparenting any scene objects.
      const reflected = new T.Group();
      group.traverse((object) => {
        if (object.isMesh && object.layers.test(water.camera.layers)) reflected.children.push(object);
      });
      const target = gl.getRenderTarget();
      try {
        gl.setRenderTarget(water.getRenderTarget());
        gl.compile(reflected, water.camera, scene);
      } finally {
        gl.setRenderTarget(target);
      }
    },
    update(time, s, economy, camera, impacts) {
      cull(camera);
      updateStones(camera);
      const bank = shoreDistance(s.x, s.z);
      now = time;
      // Reproject the last planar reflection between updates. The surface
      // normals and wake still animate every frame. Refresh for quick turns.
      const travel = Math.abs(s.speed) > 0.05;
      const close = bank < 12;
      const underway = economy ? 0.093 : 0.052;
      const distant = (economy ? 0.24 : 0.13) * clamp(1 + bank / 30, 1, 4);
      interval = s.flight?.altitude > 20 ? 0.22 : close ? (travel ? underway : 0.135) : distant;
      uniforms.clock.value = time;
      if (impacts) {
        uniforms.port.value.copy(impacts[0]);
        uniforms.starboard.value.copy(impacts[1]);
      }
      uniforms.boat.value.set(s.boat.x, s.boat.z, s.boat.yaw, s.mode === 'boat' ? s.speed : 0);
      const { x, z, yaw } = s.boat;
      bow.value.set(
        x + 1.61 * Math.sin(yaw) + 0.126 * Math.cos(yaw),
        0.51,
        z - 1.61 * Math.cos(yaw) + 0.126 * Math.sin(yaw),
      );
      water.visible = bank < 145 && surface.drawRange.count > 0;
      const turn = Math.abs(camera.rotation.y - previousLook) + Math.abs(camera.rotation.x - previousPitch);
      const viewMotion = (camera.position.x - lastX) ** 2 + (camera.position.z - lastZ) ** 2;
      if (
        turn > Math.min(camera.aspect, 1) * 0.073 ||
        camera.aspect !== lastAspect ||
        camera.fov !== lastFov ||
        viewMotion > (close ? 0.096 : 4) ||
        Math.abs(camera.position.y - lastY) > 0.09
      )
        moveCamera = true;
      // Only props use the local shadow map. Use a stable projection until
      // the visitor moves out of its central region.
      const dx = Math.round(s.x / 4) * 4,
        dz = Math.round(s.z / 4) * 4;
      if (
        time - lastShadow > (economy ? 0.6 : 0.28) ||
        sun.target.position.x !== dx ||
        sun.target.position.z !== dz
      ) {
        sun.target.position.set(dx, 0, dz);
        sun.position.copy(sun.target.position).addScaledVector(climate.sun, 90);
        gl.shadowMap.needsUpdate = true;
        lastShadow = time;
      }
    },
    dispose() {
      uniforms.waveMap.value.dispose();
      water.dispose();
      sun.shadow.dispose();
      scene.environment = null;
      Object.values(mat.maps).forEach((texture) => texture.dispose());
    },
  };
}
