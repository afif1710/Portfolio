import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { clamp, height, layout, shoreDistance } from './layout';
import { viewSlope } from './foliage';

export const surfaceFiles = [
  'daylight',
  'lawn',
  'lawn-n',
  'soil',
  'path',
  'path-n',
  'gravel',
  'gravel-n',
  'stone',
  'stone-n',
  'oak',
  'oak-n',
  'rock',
  'sandstone',
];
export function surfaceMaterials(images) {
  const maps = {};
  surfaceFiles.forEach((name, i) => {
    const tex = images[i];
    tex.colorSpace = name.endsWith('-n') ? T.NoColorSpace : T.SRGBColorSpace;
    if (name !== 'daylight') tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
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
        '#include <begin_vertex>\n worldPoint=position;',
      );
    shader.fragmentShader =
      'uniform sampler2D shoreRock, earth, blades; varying vec3 worldPoint;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 p=worldPoint.xz;
      vec3 blade=texture2D(map,p/2.6).rgb;
      vec3 variation=texture2D(map,(p.yx+8.)/17.).rgb;
      vec3 bump=texture2D(blades,p/2.6).rgb-.5;
      float sweep=sin(p.x*.34+p.y*.27+variation.r*4.)*sin(p.x*.22-p.y*.13);
      float wear=clamp(.79+variation.g*1.22+.18*sweep+dot(bump.xy,vec2(-.54,.47)),.50,1.48);
      vec3 field=blade*mix(vec3(.215,.59,.49),vec3(.49,.83,.59),clamp(.37+variation.g*1.8+sweep*.33,0.,1.))*wear;
      // Accumulated shade and root density break up the lawn under beds.
      vec3 soil=texture2D(earth,p*.57+variation.rg*.042).rgb;
      float roots=1.-smoothstep(.23,.68,vColor.g+.19*(blade.r-.18));
      field=mix(field,soil*vec3(1.42,1.28,.98),roots*.82);
      if(worldPoint.y<1.){
        vec3 bank=texture2D(shoreRock,p/2.7).rgb*(.45+variation.g);
        field=mix(bank,field,smoothstep(.13,.83,worldPoint.y+.28*blade.r));
        field=mix(vec3(.012,.045,.033),field,smoothstep(-1.55,.14,worldPoint.y));
      }
      diffuseColor.rgb=field;
    `,
      );
  };
  const brick = surface('path', 0xffebd5, 0.76);
  const gravel = surface('gravel', 0xb4a688);
  for (const mat of [brick, gravel]) {
    // Centimetre-scale dirt, lichen and aggregate on the shoulders.
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.edgeSoil = { value: maps.soil };
      shader.vertexShader =
        'attribute float verge; varying float shoulder;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n shoulder=verge;');
      shader.fragmentShader =
        'uniform sampler2D edgeSoil; varying float shoulder;\n' +
        shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          #include <map_fragment>
          vec3 grit=texture2D(edgeSoil,vMapUv*.83).rgb;
          float roughnessMask=texture2D(edgeSoil,vMapUv*.13).g;
          float age=smoothstep(.76,1.08,shoulder+.24*grit.r+.43*roughnessMask);
          diffuseColor.rgb*=.84+roughnessMask*1.37+.5*grit.r;
          diffuseColor.rgb=mix(diffuseColor.rgb,grit*vec3(1.15,1.32,.87),age*.46);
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

function ground(scene, mat) {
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
    const count = 3;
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
    for (const geo of geos) {
      const mesh = new T.Mesh(geo, mat[type]);
      mesh.renderOrder = -1;
      mesh.receiveShadow = true;
      scene.add(mesh);
    }
  }
  return field;
}

// Keep the vertex grid unchanged, but submit only its visible blocks. One
// index buffer and a generous margin cover both the eye and its reflection.
function visibleGround(field) {
  const geo = field.geometry,
    position = geo.attributes.position;
  const { widthSegments: cols, heightSegments: rows } = geo.parameters;
  const blockSize = 12,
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
      for (let z = j; z < endZ; z++) {
        const start = 6 * (z * cols + i),
          count = 6 * (endX - i);
        packed.set(index.array.subarray(start, start + count), offset);
        offset += count;
      }
      blocks.push({
        x: (x0 + x1) / 2,
        z: (z0 + z1) / 2,
        margin: Math.hypot(x1 - x0, z1 - z0) + 5,
        indices: packed.subarray(first, offset),
      });
    }
  index.setUsage(T.DynamicDrawUsage);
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
    let count = 0;
    for (const block of blocks) {
      const dx = block.x - x,
        dz = block.z - z;
      if (dx * nx + dz * nz < slope * Math.sqrt(dx * dx + dz * dz) - block.margin) continue;
      index.array.set(block.indices, count);
      count += block.indices.length;
    }
    geo.setDrawRange(0, count);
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
  const stones = new T.InstancedMesh(rock, material, 1450),
    pose = new T.Object3D();
  const hue = new T.Color();
  let seed = 520;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  stones.count = 0;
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
      if (stones.count === stones.instanceMatrix.count) break;
      const r = (0.09 + Math.pow(rand(), 2) * 0.51) * (1 - Math.abs(dx * dz));
      pose.position.set(x, height(x, z) - r * 0.095, z);
      pose.rotation.set(rand() * 0.65, rand() * 6, rand() * 0.35);
      pose.scale.set(r * (1 + rand()), r * 0.67, r);
      pose.updateMatrix();
      stones.setMatrixAt(stones.count, pose.matrix);
      stones.setColorAt(stones.count++, hue.setScalar(0.53 + rand() * 0.67));
    }
  }
  stones.layers.enable(1);
  stones.castShadow = true;
  stones.receiveShadow = true;
  scene.add(stones);
}

// Tileable slopes of short wind-driven waves. Integer frequencies make
// the four edges match, even in the small mip levels near the horizon.
function rippleSlopes() {
  const size = 192,
    pixels = new Uint8Array(size * size * 2);
  const field = new Float32Array(pixels.length);
  for (let i = 0; i < 32; i++) {
    const a = 0.72 + 1.12 * Math.sin(i * 13.9);
    const frequency = 3 + Math.floor(31 * (i / 32) ** 1.8);
    const dx = Math.round(Math.cos(a) * frequency),
      dz = Math.round(Math.sin(a) * frequency);
    const amplitude = 1 / Math.sqrt(1 + frequency * 0.42);
    const wave = Float32Array.from(
      { length: size },
      (_, k) => amplitude * Math.cos((Math.PI * 2 * k) / size + i * 5.123),
    );
    for (let j = 0; j < size; j++) {
      for (let k = 0; k < size; k++) {
        const offset = (j * size + k) * 2;
        const h = wave[(dx * k + dz * j + size * 96) % size];
        field[offset] += h * Math.cos(a);
        field[offset + 1] += h * Math.sin(a);
      }
    }
  }
  for (let i = 0; i < field.length; i++) pixels[i] = clamp(128 + field[i] * 26, 0, 255);
  const texture = new T.DataTexture(pixels, size, size, T.RGFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const waterShader = {
  uniforms: {
    color: { value: null },
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    clock: { value: 0 },
    boat: { value: new T.Vector4() },
    waveMap: { value: null },
    reflection: { value: 1 },
    dusk: { value: 0 },
    moon: { value: new T.Vector3(0.098, 0.29, -1).normalize() },
    lampMap: { value: null },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    uniform float clock;
    varying vec3 world;
    varying vec4 mirror;
    varying float deep;
    attribute float depthBelow;
    void main(){
      deep=depthBelow;
      vec3 p=position;
      p.z+=.014*sin(p.x*1.2+p.y*.7+clock*1.8)+.009*sin(p.y*3.-clock*2.1);
      world=(modelMatrix*vec4(p,1.)).xyz;
      mirror=textureMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse,waveMap;
    uniform float clock,reflection,dusk;
    uniform vec3 moon;
    uniform sampler2D lampMap;
    uniform vec4 boat;
    varying vec3 world;
    varying vec4 mirror;
    varying float deep;
    void main(){
      vec2 p=world.xz;
      vec3 v=normalize(cameraPosition-world);
      float ripples=.63+.26*sin(p.x*.34+p.y*.4-clock*.56)+.11*sin(p.y*.91-clock*.68);
      vec2 wave=texture2D(waveMap,p*.098+vec2(-.032,.012)*clock).rg-.5;
      wave+=.55*(texture2D(waveMap,p.yx*.213-vec2(.019,.033)*clock).gr-.5);
      wave*=ripples;
      vec2 f=vec2(sin(boat.z),-cos(boat.z));
      vec2 local=vec2(dot(p-boat.xy,vec2(-f.y,f.x)),dot(p-boat.xy,f));
      float rear=-local.y*sign(boat.w);
      float edge=abs(local.x)-.62-max(0.,rear)*.34;
      float wake=exp(-abs(edge)*2.6)*smoothstep(-.9,1.,rear)*(1.-smoothstep(2.,9.,rear))*clamp(abs(boat.w)*.6,0.,1.);
      wave+=wake*vec2(.47,.36)*cos(edge*12.-clock*3.);
      vec3 n=normalize(vec3(wave.x*.215,1.,wave.y*.232));
      float fresnel=pow(1.-clamp(dot(v,n),0.,1.),4.);
      float distanceToEye=length(cameraPosition-world);
      vec2 uv=mirror.xy/max(.001,mirror.w)+wave*vec2(.024,.054)/(1.+.012*distanceToEye);
      vec3 image=texture2D(tDiffuse,clamp(uv,.002,.998)).rgb;
      image=mix(mix(vec3(.22,.35,.39),vec3(.026,.061,.125),dusk),image,reflection);
      float shine=max(dot(reflect(-normalize(vec3(-.77,1.,-.54)),n),v),0.);
      float spec=pow(shine,1300.)*4.+pow(shine,80.)*.18;
      // Absorption increases over deeper water. Keep a clear window into
      // the shallows, including the shoals passing below the gunwales.
      vec3 depthTint=mix(vec3(.083,.152,.086),vec3(.009,.065,.061),deep);
      depthTint*=mix(vec3(1.),vec3(.074,.145,.3),dusk);
      vec3 water=mix(depthTint,image*vec3(.79,.88,.90),.13+.83*fresnel);
      float hull=length(vec2(local.x,local.y*.36));
      water*=.57+.43*smoothstep(.54,1.37,hull);
      water+=vec3(1.,.88,.68)*spec*(1.-dusk)+mix(vec3(.68,.82,.79),vec3(.16,.29,.46),dusk)*wake*.105;
      if(dusk>0.){
        float gleam=max(dot(reflect(-moon,n),v),0.);
        float lamp=texture2D(lampMap,.5+p/vec2(768.,576.)).r;
        // Long broken streak from small facets tilted toward the moon.
        float axis=dot(normalize(-v.xz+wave*.24),normalize(moon.xz));
        float trail=pow(max(axis,0.),390.)*smoothstep(.028,.165,wave.y)*fresnel;
        float deck=1.-smoothstep(.45,2.9,length(local-vec2(.126,1.61)));
        water+=dusk*(vec3(.59,.78,1.)*(pow(gleam,860.)*1.65+.18*pow(gleam,65.)+.49*trail)
                    +vec3(.12,.052,.009)*(lamp+.48*deck)*(.7+wave.x));
      }
      gl_FragColor=vec4(water,mix(.20+.31*deep,.985,fresnel));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
export function makeGrounds(scene, mat, gl) {
  const field = ground(scene, mat);
  const cull = visibleGround(field);
  shoreStones(scene, mat.rock);
  const sky = mat.maps.daylight;
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.environment = sky;
  scene.environmentIntensity = 0.38;
  scene.backgroundIntensity = 1.13;
  scene.backgroundRotation.y = 2.12;
  scene.environmentRotation.y = 2.12;
  scene.fog = new T.FogExp2(0xb4cfd6, 0.00362);
  const ambience = new T.HemisphereLight(0xeaf6ff, 0xb9b591, 1.58);
  const sun = new T.DirectionalLight(0xffecd0, 3.32);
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
  let now = 0,
    interval = 0.08,
    moveCamera = false;
  water.onBeforeRender = (...args) => {
    if (!supported || (!moveCamera && now - lastReflection < interval)) return;
    drawReflection(...args);
    lastReflection = now;
    moveCamera = false;
  };
  scene.add(water);
  const bow = { value: new T.Vector3() };
  return {
    field,
    dusk: uniforms.dusk,
    moon: uniforms.moon,
    bow,
    lampMap: uniforms.lampMap,
    clock: uniforms.clock,
    refresh() {
      moveCamera = true;
    },
    prepareMirror() {
      if (!supported) return;
      // The mirror renders linear colour, so it has its own set of shader
      // programs. Collect references without reparenting any scene objects.
      const reflected = new T.Group();
      scene.traverse((object) => {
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
    update(time, s, economy, camera) {
      cull(camera);
      const bank = shoreDistance(s.x, s.z);
      now = time;
      // Reproject the last planar reflection between updates. The surface
      // normals and wake still animate every frame. Refresh for quick turns.
      interval = bank < 12 ? (economy ? 0.045 : 0) : (economy ? 0.24 : 0.11) * clamp(1 + bank / 30, 1, 5);
      uniforms.clock.value = time;
      uniforms.boat.value.set(s.boat.x, s.boat.z, s.boat.yaw, s.mode === 'boat' ? s.speed : 0);
      const { x, z, yaw } = s.boat;
      bow.value.set(
        x + 1.61 * Math.sin(yaw) + 0.126 * Math.cos(yaw),
        0.51,
        z - 1.61 * Math.cos(yaw) + 0.126 * Math.sin(yaw),
      );
      water.visible = bank < 145;
      if (
        Math.abs(camera.rotation.y - previousLook) + Math.abs(camera.rotation.x - previousPitch) >
        (bank < 12 ? 0.05 : 0.16)
      ) {
        moveCamera = true;
        previousLook = camera.rotation.y;
        previousPitch = camera.rotation.x;
      }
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
        sun.position.set(dx - 50, 65, dz - 35);
        gl.shadowMap.needsUpdate = true;
        lastShadow = time;
      }
    },
    dispose() {
      uniforms.waveMap.value.dispose();
      water.dispose();
      sun.shadow.dispose();
      scene.environment = null;
      scene.background = null;
    },
  };
}
