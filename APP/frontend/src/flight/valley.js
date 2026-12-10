import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { buildHarbour } from './harbour';
import { raceCenter, scenicSites } from './region';

const BASE = '/cloudline/valley/';
const GRID = 289;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function gridAxis(i) {
  const t = 2 * i / (GRID - 1) - 1;
  return t * 1600 + t * t * t * 4100;
}

function gridIndex(coordinate, axis) {
  let lo = 0;
  let hi = axis.length - 1;
  while (hi - lo > 1) {
    const middle = (lo + hi) >> 1;
    if (axis[middle] > coordinate) hi = middle;
    else lo = middle;
  }
  return lo + clamp((coordinate - axis[lo]) / (axis[hi] - axis[lo]), 0, 1);
}

function buildTerrain(THREE, root, relief, material, fir, addRock, random) {
  const axis = Array.from({ length: GRID }, (_, i) => gridAxis(i));
  const sample = (i, j) => relief[j * GRID + i] / 16 - 100;

  function height(x, z) {
    const u = gridIndex(x, axis), v = gridIndex(z, axis);
    const i = Math.min(Math.floor(u), GRID - 2), j = Math.min(Math.floor(v), GRID - 2);
    const dx = u - i, dz = v - j;
    const a = sample(i, j), b = sample(i + 1, j), c = sample(i, j + 1), d = sample(i + 1, j + 1);
    return dx + dz <= 1 ? a + dx * (b - a) + dz * (c - a) : d + (1 - dx) * (c - d) + (1 - dz) * (b - d);
  }

  // Separate patches let Three cull the far side of the reservoir. Normals are
  // calculated from adjacent samples in the full lattice to avoid seams.
  const patch = 36;
  for (let row = 0; row < GRID - 1; row += patch) {
    for (let column = 0; column < GRID - 1; column += patch) {
      const geom = new THREE.PlaneGeometry(1, 1, patch, patch);
      let highest = -Infinity;
      for (let r = 0; r <= patch; r++) {
        for (let c = 0; c <= patch; c++) {
          const i = column + c, j = row + r, p = r * (patch + 1) + c;
          const x = axis[i], z = axis[j], y = sample(i, j);
          const left = Math.max(0, i - 1), right = Math.min(GRID - 1, i + 1);
          const back = Math.max(0, j - 1), front = Math.min(GRID - 1, j + 1);
          const dx = (sample(right, j) - sample(left, j)) / (axis[right] - axis[left]);
          const dz = (sample(i, front) - sample(i, back)) / (axis[front] - axis[back]);
          const length = Math.hypot(dx, 1, dz);
          geom.attributes.position.setXYZ(p, x, y, z);
          geom.attributes.normal.setXYZ(p, -dx / length, 1 / length, -dz / length);
          highest = Math.max(highest, y);
        }
      }
      if (highest < -1) {
        geom.dispose();
        continue;
      }
      geom.computeBoundingSphere();
      const mesh = new THREE.Mesh(geom, material);
      mesh.receiveShadow = true;
      root.add(mesh);
    }
  }

  // Natural stands concentrate on sheltered shelves. The higher outer chain
  // stays bare above the tree line and along steep avalanche chutes.
  for (let i = 0; i < 78000; i++) {
    const span = i < 57000 ? 5150 : 8900;
    const x = (random() - .5) * span, z = (random() - .5) * span;
    const y = height(x, z);
    if (y < 2 || y > 540 + 110 * Math.sin(x * .003 + z * .0035)) continue;
    const trackRadius=Math.hypot((x-raceCenter.x)/580,(z-raceCenter.z)/475);
    if (Math.abs(trackRadius-1)<.12 || scenicSites.some(site=>Math.hypot(x-site.x,z-site.z)<85)) continue;
    const sx = (height(x + 8, z) - height(x - 8, z)) / 16;
    const sz = (height(x, z + 8) - height(x, z - 8)) / 16;
    const slope = Math.hypot(sx, sz);
    const grove = Math.sin(x * .007 + z * .004) + .66 * Math.sin(z * .018 - x * .012) + .24 * Math.sin(x * .051 + z * .035);
    if (slope > 1 || grove < -.35 + slope * .35) continue;
    const size = (9 + random() * 15) * (1 - y * .00032);
    fir(x, y - .7, z, size);
  }

  if (addRock) {
    for (let i = 0; i < 3000; i++) {
      const span = i < 1700 ? 4550 : 9450;
      const x = (random() - .5) * span, z = (random() - .5) * span;
      const y = height(x, z);
      if (y < -2 || y > 1380) continue;
      const dx = (height(x + 9, z) - height(x - 9, z)) / 18;
      const dz = (height(x, z + 9) - height(x, z - 9)) / 18;
      const slope = Math.hypot(dx, dz);
      if (slope < .34 || (y > 100 && slope < .59)) continue;
      const width = 9 + random() * 29;
      addRock(x, y - 1.9 - .12 * width, z, width, 5 + random() * 5.8, 7 + random() * 9, Math.atan2(-dx, -dz) + random() * .62);
    }
  }
}

function treeImpostor(THREE) {
  // Three overlapping crown scans give both the trunk and the interior foliage
  // a continuous silhouette. Near the viewer, separate branches extend past it.
  const positions = [], uv = [], normals = [];
  const triangle = [0, 1, 2, 1, 3, 2];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, x = .29 * Math.cos(a), z = .29 * Math.sin(a);
    const corners = [[-x, 0, -z], [x, 0, z], [-x, 1, -z], [x, 1, z]];
    for (const index of triangle) {
      positions.push(...corners[index]);
      uv.push(index % 2, index < 2 ? 0 : 1);
      normals.push(index % 2 ? x : -x, .6, index % 2 ? z : -z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return geometry;
}

function unpackOutcrop(THREE, raw) {
  const [vertices, indices] = new Uint32Array(raw, 0, 2);
  if (raw.byteLength !== 8 + vertices * 32 + indices * 2) throw new Error('Invalid rock survey');
  const data = new THREE.InterleavedBuffer(new Float32Array(raw, 8, vertices * 8), 8);
  const shape = new THREE.BufferGeometry();
  shape.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0));
  shape.setAttribute('normal', new THREE.InterleavedBufferAttribute(data, 3, 3));
  shape.setAttribute('uv', new THREE.InterleavedBufferAttribute(data, 2, 6));
  shape.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, 8 + vertices * 32, indices), 1));
  shape.computeBoundingSphere();
  return shape;
}

function coniferGeometry(THREE) {
  const positions = [], uvs = [], colors = [];
  function vertex(p, u, v, shade) {
    positions.push(...p);
    uvs.push(u, v);
    colors.push(shade * .79, shade, shade * 1.04);
  }
  for (let i=0;i<28;i++) {
    const base=.18+i*.027, a=i*2.39996+.13*Math.sin(i*3.8);
    const radius=(.24+.034*Math.sin(i*6.7))*(1-base)**.73;
    const spread=radius*.31, drop=radius*(.26+.16*Math.cos(i*3.8));
    const point=(r,side,h)=>[Math.sin(a)*r+Math.cos(a)*side,h,Math.cos(a)*r-Math.sin(a)*side];
    const inner=point(radius*.11,0,base+.045),tip=point(radius,0,base-drop);
    const left=point(radius*.69,-spread,base-drop*.56),right=point(radius*.66,spread,base-drop*.48);
    vertex(inner,.50,.97,.84);vertex(left,.04,.36,.93);vertex(tip,.48,.015,1);
    vertex(inner,.50,.97,.84);vertex(tip,.48,.015,1);vertex(right,.96,.36,.96);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export function buildValley(THREE, scene, stops) {
  const root = new THREE.Group();
  root.name = 'Cloudline reservoir';
  scene.add(root);
  const textures = new Set(), materials = new Set(), geometries = new Set();
  const manager = new THREE.LoadingManager();
  const texturesReady = new Promise(resolve => { manager.onLoad = resolve; });
  const loader = new THREE.TextureLoader(manager);
  let disposed = false;
  function texture(path, color = false, tiled = false) {
    const t = loader.load(path);
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    if (tiled) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 2;
    textures.add(t);
    return t;
  }
  function surface(color, roughness = .61, metalness = .05, extras = {}) {
    const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extras });
    materials.add(mat);
    return mat;
  }
  const sky = texture(BASE + 'alpine-dusk.webp', true);
  sky.mapping = THREE.EquirectangularReflectionMapping;
  const oldSky = scene.background, oldEnv = scene.environment, oldFog = scene.fog;
  const oldBlur = scene.backgroundBlurriness, oldIntensity = scene.environmentIntensity;
  scene.background = sky;
  scene.environment = sky;
  scene.backgroundBlurriness = 0;
  scene.environmentIntensity = 1.04;
  scene.fog = new THREE.FogExp2(0x93a1a8, .00029);
  root.add(new THREE.HemisphereLight(0xbdd3e8, 0x626960, .74));
  const sunlight = new THREE.DirectionalLight(0xffdeb5, 1.85);
  sunlight.position.set(-780, 315, 160);
  sunlight.castShadow=true;
  sunlight.shadow.mapSize.set(1024,1024);
  Object.assign(sunlight.shadow.camera,{left:-94,right:94,bottom:-94,top:94,near:5,far:470});
  sunlight.shadow.camera.updateProjectionMatrix();
  sunlight.shadow.normalBias=.10;
  sunlight.shadow.bias=-.0003;
  root.add(sunlight,sunlight.target);

  const rockScan = texture(BASE + 'strata.webp', true, true);
  const rockNormal = texture(BASE + 'strata-normal.webp', false, true);
  const satellite = texture(BASE + 'massif.webp', true);
  const ridgeLight = texture(BASE + 'ridge-light.webp');
  const cliffBands = texture(BASE + 'cliff-bands.webp', true, true);
  const granite = texture(BASE + 'granite.webp', true, true);
  const graniteNormal = texture(BASE + 'granite-normal.webp', false, true);
  // Bedrock is projected in vertical elevation on each side of a ridge.
  // Overhead imagery is useful for a snowfield but would smear on a cliff.
  const terrain = surface(0xffffff, .91, .015);
  terrain.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      alpineMosaic: { value: satellite }, ridgeLighting: { value: ridgeLight },
      cragWall: { value: cliffBands }, detailRock: { value: granite }, detailNormal: { value: graniteNormal }
    });
    shader.vertexShader = 'varying vec3 landPosition, landNormal;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n landPosition = position; landNormal = normal;'
    );
    shader.fragmentShader = `
      varying vec3 landPosition, landNormal;
      uniform sampler2D alpineMosaic, ridgeLighting, cragWall, detailRock, detailNormal;
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 ng = normalize(landNormal);
      vec3 weights = max(pow(abs(ng), vec3(4.)), vec3(.0001));
      weights /= dot(weights, vec3(1.));
      vec2 geoUv = vec2(.5 + landPosition.x / 11400., .5 - landPosition.z / 11400.);
      vec3 mosaic = texture2D(alpineMosaic, geoUv).rgb;
      vec3 weather = texture2D(ridgeLighting, geoUv).rgb;
      float macroLum = dot(mosaic, vec3(.23, .58, .19));
      float slope = 1. - abs(ng.y);
      float altitude = smoothstep(180., 900., landPosition.y);
      float snow = smoothstep(.28,.77, macroLum) * smoothstep(410.,1080.,landPosition.y) * (1.-smoothstep(.24,.59,slope));
      float wallWeight = smoothstep(.08,.44,slope);
      float forest = (1. - smoothstep(180.,690.,landPosition.y)) * (1. - smoothstep(.09,.35,slope));
      vec2 yz = vec2(landPosition.z,landPosition.y);
      vec2 xy = landPosition.xy;
      vec2 xz = landPosition.xz;
      float faceRatio = weights.x / max(weights.x + weights.z, .0001);
      vec3 wallX = texture2D(cragWall, yz / vec2(395.,295.) + vec2(.17,.32)).rgb;
      vec3 wallZ = texture2D(cragWall, xy / vec2(327.,267.) + vec2(.64,.13)).rgb;
      vec3 wall = mix(wallZ, wallX, faceRatio);
      vec3 small = texture2D(detailRock, yz / vec2(27.,20.)).rgb * weights.x
                 + texture2D(detailRock, xz / 25.).rgb * weights.y
                 + texture2D(detailRock, xy / vec2(31.,24.)).rgb * weights.z;
      float smallLum = dot(small, vec3(.23,.58,.19));
      vec3 scree = mix(vec3(.041,.051,.059), vec3(.35,.37,.38), smoothstep(.012,.54,macroLum));
      scree *= .89 + .23 * vec3(.6,.9,1.2) * clamp(mosaic / max(macroLum,.018),.3,1.8);
      vec3 trees = mix(vec3(.018,.034,.030),vec3(.11,.13,.096),smoothstep(.005,.34,macroLum));
      vec3 ground = mix(scree,trees,forest);
      float lowerMeadow=(1.-smoothstep(470.,800.,landPosition.y))*(1.-smoothstep(.11,.28,slope));
      ground=mix(ground, mix(vec3(.063,.074,.040),vec3(.19,.19,.112),clamp(macroLum+.25*smallLum,0.,1.)),lowerMeadow*.61);
      ground = mix(ground, wall * (.81 + .62 * sqrt(max(macroLum,.001))), wallWeight * .94);
      ground = mix(ground, vec3(.68,.74,.80) * (.71 + .36*macroLum), snow);
      ground *= mix(1.,.68 + smallLum*2.5, 1.-smoothstep(220.,1700.,distance(cameraPosition,landPosition)));
      vec3 penumbra = mix(vec3(.43,.53,.66),vec3(1.10,1.02,.92),weather.r);
      diffuseColor.rgb = ground * penumbra * mix(.55,1.,weather.g);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `
      #include <normal_fragment_maps>
      vec2 nX = texture2D(detailNormal, yz / vec2(27.,20.)).rg * 2. - 1.;
      vec2 nY = texture2D(detailNormal, xz / 25.).rg * 2. - 1.;
      vec2 nZ = texture2D(detailNormal, xy / vec2(31.,24.)).rg * 2. - 1.;
      vec3 perturb = vec3(0.,nX.y,nX.x)*weights.x + vec3(nY.x,0.,nY.y)*weights.y + vec3(nZ.x,nZ.y,0.)*weights.z;
      float detailStrength = (1.-smoothstep(180.,1400.,distance(cameraPosition,landPosition))) * .47;
      normal = normalize(normal + mat3(viewMatrix) * perturb * detailStrength);
    `);
  };
  const asphaltScan = texture(BASE+'apron.webp',true,true);
  asphaltScan.repeat.set(5,11);
  const palette = {
    asphalt: surface(0xcec7bb,.91,.02,{map:asphaltScan}),
    limestone: surface(0xb7b4a4, .88),
    precast: surface(0x999b94, .81),
    shadow: surface(0x373f41, .76),
    glass: surface(0x64909a, .14, .74),
    satin: surface(0xc6c6be, .29, .59),
    darkSteel: surface(0x424e50, .37, .55),
    wood: surface(0xa77b58, .72),
    oxidized: surface(0xa25433, .55, .48),
    accent: surface(0xf05f32, .46, .21),
    lamp: surface(0xffd9a6, .46, .1, { emissive: 0xffbb7c, emissiveIntensity: .7 }),
    tire: surface(0x273433, .84),
    workwear: surface(0x384e60, .9),
    skin: surface(0xa97b5e, .86)
  };
  // Project grain at metre scale on the actual slabs. A stretched unit-box UV
  // makes the long roof and the slender quay piers look like flat painted blocks.
  for (const finish of [palette.precast,palette.limestone]) {
    finish.onBeforeCompile=shader=>{
      shader.uniforms.stoneGrain={value:rockScan};
      shader.vertexShader='varying vec3 surfacePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec4 supportPoint=vec4(position,1.);
        #ifdef USE_INSTANCING
          supportPoint=instanceMatrix*supportPoint;
        #endif
        surfacePoint=(modelMatrix*supportPoint).xyz;
      `);
      shader.fragmentShader='varying vec3 surfacePoint;uniform sampler2D stoneGrain;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 facing=abs(normalize(cross(dFdx(surfacePoint),dFdy(surfacePoint))));
        vec2 plane=facing.y>.65?surfacePoint.xz:(facing.x>facing.z?surfacePoint.zy:surfacePoint.xy);
        float stone=dot(texture2D(stoneGrain,plane*.37).rgb,vec3(.24,.58,.18));
        float stain=dot(texture2D(stoneGrain,plane*vec2(.047,.029)).rgb,vec3(.24,.58,.18));
        diffuseColor.rgb*=clamp(.65+stone*1.15+stain*.42,.65,1.09);
      `);
    };
  }
  const trees = surface(0xe6f1e9, .92, 0, { map: texture(BASE + 'fir-needles.webp', true), alphaTest: .31, vertexColors: true, side: THREE.DoubleSide });
  const firCrown = surface(0xb8c1b2, .94, 0, { map: texture(BASE + 'fir-crown.webp', true), alphaTest: .30, side: THREE.DoubleSide });
  const outcropMat = surface(0xa6a6a4, .92, 0, { map: texture(BASE+'outcrop-diff.webp',true), normalMap: texture(BASE+'outcrop-normal.webp'), normalScale: new THREE.Vector2(.65,.65) });
  const sceneryLOD = [];
  const shapes = {
    box: new THREE.BoxGeometry(1, 1, 1),
    round: new THREE.CylinderGeometry(.5, .5, 1, 28),
    pipe: new THREE.CylinderGeometry(.5, .5, 1, 8),
    dome: new THREE.SphereGeometry(.5, 26, 14, 0, Math.PI * 2, 0, Math.PI * .5),
    oval: new THREE.SphereGeometry(.5, 14, 10),
    fir: coniferGeometry(THREE),
    crown: treeImpostor(THREE)
  };
  Object.values(shapes).forEach(g => geometries.add(g));
  const batches = new Map();
  const tmp = new THREE.Object3D(), matrix = new THREE.Matrix4();
  const random = randomGenerator(640137);
  function put(shape, mat, x, y, z, w, h, d, yaw = 0, frame = null, tilt = 0) {
    tmp.position.set(x, y, z); tmp.scale.set(w, h, d); tmp.rotation.set(0, yaw, tilt, 'YXZ');
    tmp.updateMatrix();
    matrix.copy(tmp.matrix);
    if (frame) matrix.premultiply(frame);
    // Cull groups of trees independently so distant forest doesn't fill the near draw list.
    const terrainDetail = shape === shapes.fir || shape === shapes.crown || shape === shapes.outcrop;
    const cell = terrainDetail ? ':' + Math.floor(matrix.elements[12]/430) + ':' + Math.floor(matrix.elements[14]/430) : '';
    const key = shape.uuid + mat.uuid + cell;
    if (!batches.has(key)) batches.set(key, { shape, mat, transforms: [] });
    batches.get(key).transforms.push(matrix.clone());
  }
  function flush() {
    batches.forEach(({ shape, mat, transforms }) => {
      const mesh = new THREE.InstancedMesh(shape, mat, transforms.length);
      mesh.receiveShadow = shape!==shapes.fir && shape!==shapes.crown && shape!==shapes.outcrop;
      mesh.castShadow = mesh.receiveShadow && mat!==palette.lamp;
      transforms.forEach((item, i) => mesh.setMatrixAt(i, item));
      mesh.computeBoundingSphere();
      if ([shapes.fir, shapes.crown, shapes.outcrop].includes(shape)) {
        sceneryLOD.push({ mesh, type: shape });
      }
      root.add(mesh);
    });
    batches.clear();
  }
  const fir = (x, y, z, size, frame = null) => {
    const yaw = random() * Math.PI * 2;
    const width = size * (.82 + random() * .33);
    put(shapes.fir, trees, x, y, z, width, size, width, yaw, frame);
    put(shapes.crown, firCrown, x, y, z, width, size, width, yaw, frame);
  };
  const tubeStart = new THREE.Vector3(), tubeEnd = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  function beam(x1,y1,z1,x2,y2,z2,diameter,mat,frame) {
    tubeStart.set(x1,y1,z1); tubeEnd.set(x2,y2,z2).sub(tubeStart);
    const length = tubeEnd.length();
    tmp.position.copy(tubeStart).addScaledVector(tubeEnd,.5);
    tmp.quaternion.setFromUnitVectors(up,tubeEnd.normalize());
    tmp.scale.set(diameter,length,diameter); tmp.updateMatrix();
    const transform = tmp.matrix.clone();
    if (frame) transform.premultiply(frame);
    const key = shapes.pipe.uuid + mat.uuid;
    if (!batches.has(key)) batches.set(key,{shape:shapes.pipe,mat,transforms:[]});
    batches.get(key).transforms.push(transform);
  }
  const occupants = [];
  function label(stop, frame) {
    const canvas = document.createElement('canvas');
    canvas.width = 768; canvas.height = 112;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#273235'; ctx.fillRect(0,0,768,112);
    ctx.fillStyle = '#ef7144'; ctx.fillRect(0,0,14,112);
    ctx.fillStyle = '#eee9dc'; ctx.font = '600 49px Arial';
    ctx.fillText(stop.location.toUpperCase(),32,69,700);
    const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
    textures.add(map);
    function panel(mapOrPhoto, w, h, x, y, z) {
      const mat = new THREE.MeshBasicMaterial({map:mapOrPhoto,toneMapped:false});
      materials.add(mat);
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
      plane.position.set(x,y,z); plane.updateMatrix(); plane.applyMatrix4(frame);
      root.add(plane);
    }
    panel(map,27,3.94,-4,26,-20.12);
    if (stop.image) {
      put(shapes.box,palette.darkSteel,26,25,-21,16.9,10.2,1.9,0,frame);
      panel(texture(stop.image,true),16.1,9.05,26,25,-20.01);
    }
  }
  const islandMat = surface(0x9a9789, .98,0,{map:rockScan,normalMap:rockNormal});
  function island(frame, rx, rz, peak) {
    const rings = 6, edges = 37, p = [], uv = [], indices = [];
    const jagged = Array.from({length:edges}, () => .88 + random() * .22);
    for(let r=0;r<=rings;r++) {
      const t=r/rings;
      for(let k=0;k<edges;k++) {
        const a=k/edges*Math.PI*2;
        const magnitude=t*jagged[k];
        const x=Math.sin(a)*rx*magnitude, z=Math.cos(a)*rz*magnitude-43;
        const y=peak*(1-Math.pow(t,2.4))-4.5+Math.sin(2*a+.4)*3*t+(random()-.5)*4*t;
        p.push(x,y,z);uv.push((x+y*.5)/32,(z-y*.42)/32);
        if(r<rings) {
          const a0=r*edges+k, a1=r*edges+(k+1)%edges;
          indices.push(a0,a0+edges,a1,a1,a0+edges,a1+edges);
        }
      }
    }
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2)); g.setIndex(indices);
    g.computeVertexNormals();g.applyMatrix4(frame);
    root.add(new THREE.Mesh(g,islandMat));
  }
  for (const [index,stop] of stops.entries()) {
    const frame=new THREE.Matrix4().makeRotationY(Math.atan2(-stop.x,-stop.z));
    frame.setPosition(stop.x,0,stop.z);
    const box=(m,x,y,z,w,h,d,angle=0)=>put(shapes.box,m,x,y,z,w,h,d,angle,frame);
    const round=(m,x,y,z,w,h,d)=>put(shapes.round,m,x,y,z,w,h,d,0,frame);
    const strut=(a,b,diam,m)=>beam(...a,...b,diam,m,frame);
    const { limestone,precast,shadow,glass,satin,darkSteel,wood,oxidized,accent,lamp }=palette;

    island(frame,83+random()*17,65+random()*19,17);
    // Floating apron, breakwater, fenders and the ribbed roof carried by a glass hall.
    box(precast,0,6.8,-10,94,9.4,46); box(shadow,0,12.1,-10,96,1.5,47);
    box(limestone,0,13.3,-10,97,1.4,48); box(wood,0,14.04,3,93,.16,17.5);
    for(let px=-44;px<=44;px+=7.2) {
      box(palette.tire,px,7.7,13.2,1.65,4.2,1.1);
      box(darkSteel,px,14.95,12.85,.13,1.75,.13);
    }
    box(satin,0,15.62,12.85,89,.14,.14);
    box(glass,-6,21.2,-32,74,14.2,22);
    box(darkSteel,-5,26.4,-21.2,48,5.1,1.9);
    box(shadow,-4,30.1,-31,82,1.2,31);
    box(limestone,-4,31.2,-31,84,1.25,32);
    for(let x=-42;x<=30;x+=5.2) box(satin,x,21.6,-20.88,.29,14.5,.48);
    for(let x=-40;x<35;x+=12) {
      box(darkSteel,x,19.9,-16,.65,11.8,.65);
      box(lamp,x,28.95,-17,4,.13,.34);
    }
    for(let row=0;row<3;row++) {
      box(shadow,-24+row*9,32.8,-38,5.7,1.8,4.3);
      for(let l=0;l<5;l++) box(satin,-26.1+l*1.05+row*9,33.82,-38,.24,.12,3.65);
    }
    label(stop,frame);
    const signature=stop.id;
    if(signature==='algosort'||signature==='billdesk') {
      for(let row=0;row<3;row++) for(let col=0;col<5;col++) {
        const x=-31+col*14, z=-52-row*6;
        const levels = 1+Math.floor(random()*3);
        for(let h=0;h<levels;h++) {
          const m=[oxidized,darkSteel,precast,wood][(row+col+h)%4];
          box(m,x,15.7+h*3.9,z,12.5,3.7,4.5);
          for(let k=0;k<9;k++) box(shadow,x-5.6+k*1.38,15.7+h*3.9,z+2.28,.11,3.2,.06);
        }
      }
      for (const x of [-34,32]) {
        box(oxidized,x,31,-58,2.4,33,3); box(oxidized,x,31,-40,2.4,33,3);
        strut([x,24,-58],[x,44,-40],1.15,oxidized);
      }
      box(oxidized,0,46.6,-49,76,3.7,22);
      box(darkSteel,11,42.2,-46,7,4.5,7);
      strut([13,42,-45],[13,28,-45],.22,shadow);
    } else if(signature==='experience'||signature==='calchub') {
      round(precast,9,22,-62,42,20,42);
      round(glass,9,34,-62,39,8,39);
      round(darkSteel,9,38.4,-62,43,1.7,43);
      put(shapes.dome,satin,9,39,-62,38,31,38,0,frame);
      box(shadow,9,47,-62,2.1,12,23);
      for(let t=0;t<8;t++) {
        const a=t*Math.PI/4;
        strut([9+Math.sin(a)*19,38.8,-62+Math.cos(a)*19],[9+Math.sin(a)*10,50.1,-62+Math.cos(a)*10],.46,satin);
      }
    } else if(signature==='contact') {
      for(let m=0;m<3;m++){
        const x=-17+17*m, z=-64-m*3, top=43+m*6;
        for(const side of [-1,1]) strut([x+side*4,15,z],[x+side*.45,top,z],.6,satin);
        for(let k=0;k<5;k++) strut([x-3+k*.43,18+k*4.6,z],[x+2.8-k*.44,22+k*4.6,z],.32,oxidized);
        put(shapes.oval,limestone,x+2,top-4,z,7.8,6.1,2.3,0,frame,-.52);
        round(lamp,x,top+.5,z,.8,1,.8);
      }
    } else if(signature==='about'||signature==='craftedweb') {
      // Set-back glazed terraces and finely spaced brise-soleil.
      for(let story=0;story<3;story++){
        const w=70-story*12,z=-58-story*2,y=20.2+8.4*story;
        box(glass,0,y,z,w,7.3,27);
        box(limestone,0,y+4.25,z,w+4.5,1.4,31);
        for(let x=-w*.47;x<w*.48;x+=3.1) box(wood,x,y,z+13.8,.38,7.1,1.7);
      }
    } else {
      // A row of sawtooth daylight monitors above the print floor / design workshops.
      box(precast,0,23.6,-62,71,18,30);
      for(let x=-29;x<33;x+=10){
        box(glass,x,35,-62,7,6,30);
        box(satin,x+1,38.3,-62,11,1.2,31);
        box(oxidized,x+3.7,27.5,-46.5,.9,22,1);
      }
    }
    for(let j=0;j<22;j++){
      const a=random()*Math.PI*2, r=.79+random()*.15;
      const x=Math.sin(a)*80*r,z=-43+Math.cos(a)*58*r;
      if(z < -36 || Math.abs(x)>54) fir(x,3.3,z,7+random()*9,frame);
    }
    for(let j=0;j<5;j++){
      const person=new THREE.Group(); person.position.set(-28+12*j,14.15,-6+random()*10);
      const crew=new THREE.Group(); crew.applyMatrix4(frame); crew.add(person); root.add(crew);
      function limb(g,m,x,y,z,w,h,d) {
        const mesh=new THREE.Mesh(g,m); mesh.scale.set(w,h,d);mesh.position.set(x,y,z);person.add(mesh);return mesh;
      }
      limb(shapes.box,palette.workwear,0,1.16,0,.47,.65,.26);
      if(j%3===0) limb(shapes.box,accent,0,1.19,.012,.44,.38,.27);
      limb(shapes.oval,palette.skin,0,1.68,0,.28,.34,.28);
      if(j%2===0) limb(shapes.dome,satin,0,1.77,0,.34,.23,.35);
      // Crews close enough to resolve have independent walking cycles.
      const left = limb(shapes.box,palette.workwear,-.13,.49,0,.17,.83,.19);
      const right = limb(shapes.box,palette.workwear,.13,.49,0,.17,.83,.19);
      const arm1=limb(shapes.box,palette.workwear,-.28,1.06,.035,.13,.55,.16);
      const arm2=limb(shapes.box,palette.workwear,.28,1.06,-.035,.13,.55,.16);
      occupants.push({ person, parts:[left,right,arm1,arm2], x:person.position.x, phase:index*1.3+j*1.9, moving:j%2===0 });
      person.rotation.y=random()*Math.PI*2;
    }
  }
  // A curved shore viaduct visually connects several settlements across the northern cove.
  let previous=null;
  const origin=new THREE.Vector3(), endpoint=new THREE.Vector3();
  for(let p=0;p<=28;p++) {
    const a=-1.35+p/28*2.4;
    const x=1040*Math.sin(a), z=-820*Math.cos(a), y=25+5*Math.cos(a*2);
    if(p%2===0) {
      put(shapes.round,palette.precast,x,y/2-1,z,4.5,y+2,4.5);
      put(shapes.box,palette.limestone,x,y-2,z,12,2.7,8,a);
    }
    if(previous) {
      origin.copy(previous);endpoint.set(x,y,z);
      const mid=origin.clone().lerp(endpoint,.5), length=origin.distanceTo(endpoint);
      const yaw=Math.atan2(x-previous.x,z-previous.z);
      put(shapes.box,palette.precast,mid.x,mid.y,mid.z,8.9,2.7,length+.44,yaw);
      for(const side of [-1,1]) {
        const bx=mid.x+Math.cos(yaw)*3.8*side, bz=mid.z-Math.sin(yaw)*3.8*side;
        put(shapes.box,palette.darkSteel,bx,mid.y+1.7,bz,.29,.8,length+.3,yaw);
      }
    }
    previous=new THREE.Vector3(x,y,z);
  }
  const moveTrams = buildHarbour(THREE,root,shapes,palette,put,beam,random);
  flush();

  // Draw the water with reflected alpine light and coherent wind ripples at two scales.
  const waterNormal=texture(BASE+'water-normal.png',false,true);
  const waterShader={
    uniforms:{ color:{value:null}, tDiffuse:{value:null}, textureMatrix:{value:null}, ripple:{value:null}, time:{value:0}, sunlight:{value:sunlight.position.clone().normalize()} },
    vertexShader:`
      varying vec3 wPos; varying vec4 reflectedUv; uniform mat4 textureMatrix;
      void main(){ vec4 p=modelMatrix*vec4(position,1.);wPos=p.xyz;reflectedUv=textureMatrix*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*p; }`,
    fragmentShader:`
      uniform sampler2D tDiffuse; varying vec4 reflectedUv;
      uniform sampler2D ripple;
      uniform vec3 sunlight;
      uniform float time;
      varying vec3 wPos;
      void main(){
        vec2 a=texture2D(ripple,wPos.xz*.019+vec2(.004*time,.001*time)).rg*2.-1.;
        vec2 b=texture2D(ripple,wPos.zx*.007-vec2(.001*time,.003*time)).rg*2.-1.;
        vec3 ray=normalize(wPos-cameraPosition);
        vec2 wind=texture2D(ripple, wPos.xz*.0013+vec2(time*.0003,0.)).rg*2.-1.;
        float gust=.45+.55*smoothstep(-.65,.45,wind.x);
        float calm=gust*mix(.15,.055,smoothstep(40.,1800.,distance(cameraPosition,wPos)));
        vec3 n=normalize(vec3((a.x+b.x*.7)*calm,1.,(a.y+b.y*.7)*calm));
        vec3 r=reflect(ray,n); r.y=max(.001,r.y);
        vec2 uv=reflectedUv.xy/reflectedUv.w;
        vec3 reflection=texture2D(tDiffuse,clamp(uv+(a+b*.6+wind*.4)*.006*gust,.001,.999)).rgb;
        float fres=.065+.62*pow(1.-max(dot(-ray,n),0.),4.);
        vec3 tint=mix(vec3(.017,.043,.049),vec3(.032,.076,.078),smoothstep(-1150.,900.,wPos.z)) * (.87 + .23*gust);
        float glitter=pow(max(dot(r,sunlight),0.),270.)*(1.+.7*a.y);
        vec3 result=mix(tint,reflection,fres)+vec3(1.,.83,.58)*glitter*.8;
        float fog=1.-exp(-pow(distance(cameraPosition,wPos)*.00016,2.));
        gl_FragColor=vec4(mix(result,vec3(.26,.31,.33),fog),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  };
  const water = new Reflector(new THREE.PlaneGeometry(18500,18500), {
    textureWidth: 384, textureHeight: 256, multisample: 0, clipBias: .002, shader: waterShader
  });
  const waterMaterial = water.material;
  waterMaterial.uniforms.ripple.value = waterNormal;
  const captureReflection = water.onBeforeRender;
  let previousReflection = -Infinity, reflectionInterval=100, economy=false;
  water.onBeforeRender = function(renderer, world, camera) {
    const now = performance.now();
    if(now - previousReflection > reflectionInterval) {
      previousReflection = now;
      captureReflection.call(this, renderer, world, camera);
    }
  };
  water.rotation.x=-Math.PI/2;
  root.add(water);

  const request=new AbortController();
  const outcropReady = fetch(BASE+'outcrop.bin',{signal:request.signal})
    .then(response => response.ok ? response.arrayBuffer() : null)
    .then(raw => {
      if (!raw || disposed) return null;
      shapes.outcrop = unpackOutcrop(THREE, raw);
      geometries.add(shapes.outcrop);
      return (...args) => put(shapes.outcrop, outcropMat, ...args);
    }).catch(() => null);
  const terrainReady = fetch(BASE+'relief.bin',{signal:request.signal}).then(response=>{
    if(!response.ok) throw new Error('Missing elevation data');
    return response.arrayBuffer();
  }).then(async raw=>{
    const addRock = await outcropReady;
    if(disposed) return;
    const elevation=new Uint16Array(raw);
    if(elevation.length!==GRID*GRID) throw new Error('Invalid elevation data');
    buildTerrain(THREE,root,elevation,terrain,fir,addRock,random);
    flush();
  }).catch(()=>{
    if(disposed) return;
    const relief=new Uint16Array(GRID*GRID);
    for(let j=0;j<GRID;j++) for(let i=0;i<GRID;i++){
      const x=gridAxis(i),z=gridAxis(j);
      const edge=Math.max(Math.abs(x)/1150,Math.abs(z)/980);
      const outside=clamp(edge-1,0,1);
      relief[j*GRID+i]=(85+outside*(450+180*Math.sin(x*.0017+z*.002)))*16;
    }
    buildTerrain(THREE,root,relief,terrain,fir,null,random);flush();
  });

  return {
    ready: Promise.all([texturesReady, terrainReady]),
    setEconomy(value) { economy=value; reflectionInterval=value?195:100; },
    update(timeSeconds,playerPosition) {
      moveTrams(timeSeconds);
      if(playerPosition){
        const x=Math.round(playerPosition.x/2)*2,z=Math.round(playerPosition.z/2)*2;
        const y = Math.max(25, Math.round((playerPosition.y - 29) / 3) * 3);
        sunlight.target.position.set(x,y,z);
        sunlight.position.set(x-195,y+78.75,z+40);
      }
      if (playerPosition) {
        for (const item of sceneryLOD) {
          const center = item.mesh.boundingSphere.center;
          const distance = Math.hypot(center.x-playerPosition.x, center.z-playerPosition.z, (center.y-playerPosition.y)*.7);
          if (item.type === shapes.outcrop) item.mesh.visible = distance < (economy ? 740 : 1050);
          else if (item.type === shapes.fir) item.mesh.visible = distance < (economy ? 340 : 515);
          else item.mesh.visible = distance < (economy ? 3300 : 4400);
        }
      }
      waterMaterial.uniforms.time.value=timeSeconds;
      for(const npc of occupants){
        const district=npc.person.parent.position;
        const nearby=!playerPosition || ((district.x-playerPosition.x)**2+(district.z-playerPosition.z)**2)<220**2;
        npc.person.visible=nearby;
        if(!nearby || !npc.moving) continue;
        const t=timeSeconds*.15+npc.phase;
        npc.person.position.x=npc.x+Math.sin(t)*6.8;
        npc.person.rotation.y=Math.cos(t)>0 ? Math.PI*.5 : -Math.PI*.5;
        const swing=Math.sin(timeSeconds*4.6+npc.phase)*.23;
        npc.parts.forEach((limb,i)=>{limb.rotation.x=(i===0||i===3)?swing:-swing;});
      }
    },
    dispose() {
      disposed=true;
      request.abort();
      sunlight.shadow.dispose();
      water.dispose();
      root.traverse(obj=>{
        if(obj.geometry) geometries.add(obj.geometry);
        if(obj.isInstancedMesh) obj.dispose();
      });
      scene.remove(root);
      if(scene.background===sky) scene.background=oldSky;
      if(scene.environment===sky) scene.environment=oldEnv;
      scene.fog=oldFog; scene.backgroundBlurriness=oldBlur; scene.environmentIntensity=oldIntensity;
      geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());
    }
  };
}
