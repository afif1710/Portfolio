import {makeLibrary} from './libraryHall';
import * as T from 'three';
import {
  falls,
  court,
  chimes,
  stones,
  launchField,
  height,
  brook,
  deckLevel,
  streamEdge,
  clamp,
} from './layout';
const tau = Math.PI * 2;
const up = new T.Vector3(0, 1, 0);

// Share a single draw across all instances of the same joinery, rock,
// ironwork or planting in a clearing. Keep the batches local for culling.
export function makeLandmarks(scene, materials, grounds, structures) {
  const { maps } = materials;
  let seed = 621;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const matte = new T.MeshLambertMaterial();
  const alloy = new T.MeshStandardMaterial({ roughness: 0.39, metalness: 0.27 });
  const lamp = new T.MeshBasicMaterial({ color: 0xffe6ad });
  lamp.userData.lantern = true;
  const moss = new T.MeshLambertMaterial({ map: maps.lawn });
  const gravel = new T.MeshLambertMaterial({ map: maps.gravel });
  const brass = 0xc48a44,
    iron = 0x23312f,
    cedar = 0xbb8962;
  const cube = new T.BoxGeometry(),
    round = new T.CylinderGeometry(1, 1, 1, 12),
    stone = new T.IcosahedronGeometry(1, 2),
    orb = new T.SphereGeometry(1, 10, 7),
    ring = new T.TorusGeometry(1, 0.032, 6, 48).rotateX(Math.PI / 2);
  // Displace the same point identically on both sides of a UV seam.
  const rockPos = stone.attributes.position;
  for (let i = 0; i < rockPos.count; i++) {
    const x = rockPos.getX(i),
      y = rockPos.getY(i),
      z = rockPos.getZ(i);
    const noise = 0.094 * Math.sin(5 * x + 3 * y) * Math.cos(z * 4) + 0.036 * Math.sin(13 * z - 5 * y);
    const radius = (1 + noise) / Math.pow(x ** 4 + y ** 4 + z ** 4, 0.18);
    rockPos.setXYZ(i, x * radius + 0.12 * y, radius * y + 0.047 * Math.sin(z * 6 + x), z * radius);
  }
  stone.computeVertexNormals();
  const leaflet = new T.SphereGeometry(1, 6, 4);
  const group = (parent, x = 0, y = 0, z = 0) => {
    const obj = new T.Group();
    parent.add(obj);
    obj.position.set(x, y, z);
    return obj;
  };
  function place(site) {
    const root = group(scene, site.center.x, site.base, site.center.z);
    root.rotation.y = -site.yaw;
    root.visible = false;
    return root;
  }
  function mesh(parent, geometry, material) {
    const m = new T.Mesh(geometry, material);
    parent.add(m);
    m.receiveShadow = true;
    return m;
  }
  function block(site, x, z, r, material = 'stone') {
    structures.colliders.push({ ...site.world(x, z), r, material });
  }
  function parts(parent) {
    const batches = new Map(),
      obj = new T.Object3D();
    function part(geo, material, color, x, y, z, w, h, d, rotation) {
      const id = geo.id + '-' + material.id;
      if (!batches.has(id)) batches.set(id, { geo, material, items: [] });
      obj.position.set(x, y, z);
      obj.scale.set(w, h, d);
      if (rotation?.isQuaternion) obj.quaternion.copy(rotation);
      else obj.rotation.set(...(rotation || [0, 0, 0]));
      obj.updateMatrix();
      batches.get(id).items.push([obj.matrix.clone(), new T.Color(color)]);
    }
    function beam(a, b, r, color, mat = matte) {
      const v = new T.Vector3(...b).sub(new T.Vector3(...a)),
        len = v.length();
      const q = new T.Quaternion().setFromUnitVectors(up, v.normalize());
      part(round, mat, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, len, r, q);
    }
    function lantern(site, x, y, z, size = 1) {
      const r = 0.095 * size;
      part(round, alloy, iron, x, y / 2, z, r * 0.52, y, r * 0.52);
      part(round, lamp, 0xffffff, x, y, z, r, r * 2.4, r);
      for (const h of [-1, 1]) part(round, alloy, iron, x, y + h * r * 1.25, z, r * 1.3, 0.053, r * 1.3);
      part(orb, alloy, brass, x, y + r * 1.56, z, r * 0.8, r * 0.38, r * 0.8);
      structures.lanterns.push({ ...site.world(x, z), y: y + site.base, reach: 5.6, size: r * 2, range: 85 });
    }
    function finish() {
      for (const { geo, material, items } of batches.values()) {
        const m = new T.InstancedMesh(geo, material, items.length);
        items.forEach(([matrix, color], i) => {
          m.setMatrixAt(i, matrix);
          m.setColorAt(i, color);
        });
        m.receiveShadow = material !== water;
        m.castShadow = parent !== rigging && material !== water && material !== lamp && geo !== leaflet;
        parent.add(m);
      }
      batches.clear();
    }
    return { part, beam, lantern, finish };
  }
  // Follow the grade of the existing paths at the joins.
  function approach(site, root, from, width) {
    const g = new T.PlaneGeometry(1, 1, 6, 28),
      { position: p, uv } = g.attributes;
    for (let i = 0; i < p.count; i++) {
      const v = uv.getY(i),
        z = from + (site.depth - from) * v,
        x = p.getX(i) * width * (1 + 0.3 * v ** 6);
      const a = site.world(x, z);
      p.setXYZ(i, x, height(a.x, a.z) - site.base + 0.035, z);
      uv.setXY(i, x / 2, -z / 2);
    }
    g.setIndex(Array.from(g.index.array).reverse());
    g.computeVertexNormals();
    mesh(root, g, gravel);
  }
  const clock = { value: 0 };
  // Use the rock texture as moving noise. The stream and the falling
  // sheets use the same shader, with UVs aligned to the direction of flow.
  const water = new T.ShaderMaterial({
    uniforms: { pattern: { value: maps.rock }, dusk: grounds.dusk, clock },
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 v; varying vec3 local;
    void main(){v=uv;vec4 pos=vec4(position,1.);\n#ifdef USE_INSTANCING\n pos=instanceMatrix*pos;v.x=-1.;\n#endif\n local=pos.xyz;gl_Position=projectionMatrix*modelViewMatrix*pos;}`,
    fragmentShader: `
    varying vec2 v; varying vec3 local; uniform sampler2D pattern;
    uniform float clock,dusk;
    void main(){
      if(v.x<0.){
      float sparkle=.78+.19*sin(local.y*32.+clock*10.+local.x*24.);
      gl_FragColor=vec4(vec3(.64,.89,.96)*sparkle*mix(vec3(1.),vec3(.56,.57,.59),dusk),.82);
      }else{
      float sheet=step(1.5,v.x);
      vec2 st=mix(local.xz*vec2(.37,.93),v*vec2(4.2,.44),sheet);
      vec2 flow=mix(vec2(-.29,.012),vec2(.011,-.75),sheet);
      float a=texture2D(pattern,st+flow*clock).g;
      float b=texture2D(pattern,st*1.85+flow*clock*1.31+vec2(0.,a*.29)).r;
      float n=clamp((a+b)*1.12,0.,1.);
      float fine=texture2D(pattern,st*vec2(3.17,1.38)+flow*clock*1.52).g;
      n=clamp(n*.81+fine*.48,0.,1.);
      float pool=length((local.xz-vec2(-4.55,-1.8))*vec2(.85,1.));
      float scour=1.-smoothstep(.62,2.65,pool+n*.47);
      float ripple=sin(18.*pool-clock*6.+n*5.);
      vec3 bottom=mix(vec3(.008,.067,.063),vec3(.12,.30,.25),n);
      vec3 white=vec3(.88,.97,1.);
      vec3 river=mix(bottom,white,clamp(scour*(.46+n*.79)+smoothstep(.65,.95,n)*.4+.061*ripple,0.,1.));
      vec3 cascade=mix(vec3(.092,.22,.27),white,.18+.76*n);
      float rim=smoothstep(0.,.1,min(fract(v.x),1.-fract(v.x))+.08*(n-.4));
      gl_FragColor=vec4(mix(river,cascade,sheet)*mix(vec3(1.),vec3(.135,.21,.34),dusk),mix(.92,(.55+.42*n)*rim,sheet));
      }
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const gorge = place(falls),
    basket = group(scene),
    rigging = group(basket);
  approach(falls, gorge, 8.8, 2.48);
  function ravine() {
    const { part, beam, lantern, finish } = parts(gorge);
    const bank = (x) => brook(x) - streamEdge(x, brook(x));
    const g = new T.PlaneGeometry(1, 1, 70, 12),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = (p.getX(i) + 0.5) * 18.2 - 7.2;
      p.setXYZ(i, x, 0.118, brook(x) + p.getY(i) * 2 * (bank(x) - brook(x) + 0.06));
    }
    mesh(gorge, g, water).renderOrder = 1;
    function boulder(x, y, z, r, h, d, green) {
      const a = rand() * tau;
      // Lichen clings to the exposed face, with scree along the foot.
      if (h > 1) {
        for (let j = 0; j < 6; j++) {
          const u = (rand() - 0.5) * 2.12,
            v = (rand() - 0.5) * h * 1.44;
          part(
            stone,
            materials.rock,
            0xbac1ab,
            x + r * 0.86,
            y + v,
            z + u,
            0.32 + rand() * 0.34,
            0.18 + rand() * 0.4,
            0.58 + rand() * 0.41,
            [0.31 * rand(), 0.42 * rand(), 0.35 * rand()],
          );
        }
      }
      part(stone, materials.rock, rand() < 0.5 ? 0xb7c4bd : 0xd4cbbb, x, y, z, r, h, d, [
        0.15 * rand(),
        a,
        0.15 * rand(),
      ]);
      if (green)
        part(stone, moss, 0x568947, x, y + 0.63 * h, z, r * 0.84, 0.398 * h, d * 0.81, [
          0.18 * rand(),
          a,
          0.086,
        ]);
    }
    for (let j = 0; j < 3; j++)
      for (let i = -3; i <= 3; i++) {
        const x = -7.96 - j * 0.72 + rand() * 0.47 + Math.abs(i) * 0.17,
          z = -1.8 + i * 1.64;
        const h = (1.08 + j * 0.99) * (1 - 0.12 * Math.abs(i)) + 0.45 * rand();
        boulder(x, h * 0.66, z, 1.64, h, 1.58, Math.abs(i) > 1 || j === 2);
        block(falls, x, z, 1.6);
      }
    for (let i = 0; i < 3; i++) {
      const plane = new T.PlaneGeometry(1, 1, 18, 25),
        { uv, position } = plane.attributes;
      for (let n = 0; n < position.count; n++) {
        const u = uv.getX(n),
          v = uv.getY(n),
          h = [3.55, 4.61, 3.82][i];
        position.setXYZ(
          n,
          -8.34 +
            Math.sqrt(v) * [3.37, 4.09, 3.67][i] +
            0.059 * Math.sin(25 * u + i) +
            0.065 * Math.sin(31 * v),
          h * (1 - v) + 0.088,
          -1.8 + (i - 1) * 1.11 + (u - 0.5) * (1.1 + 0.52 * v) + 0.13 * Math.sin(i + v * 3),
        );
        uv.setXY(n, 2 + u, v);
      }
      mesh(gorge, plane, water).renderOrder = 2;
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 54; i++) {
        const x = -6.89 + i * 0.332,
          z = brook(x) + side * (bank(x) - brook(x) + rand() * 0.46);
        const r = 0.27 + rand() * 0.44;
        if (Math.abs(x) > 1.64) boulder(x, 0.075, z, r, 0.24 + rand() * 0.51, r * 0.88, rand() < 0.64);
        if (Math.abs(x) > 1.27) block(falls, x, z, 0.37);
      }
      for (let i = 0; i < 6; i++)
        boulder(10.85, 0.12, brook(10.8) + side * i * 0.32, 0.68, 0.55 + rand() * 0.48, 0.62, true);
      block(falls, 10.75, brook(10.75) + side * 0.7, 0.98);
      const x = 1.22 * side;
      for (const z of [-6, 6]) {
        part(cube, materials.wood, cedar, x, 1.45, z, 0.28, 3.19, 0.28);
        part(cube, alloy, iron, x, 2.96, z, 0.31, 0.17, 0.31);
        part(orb, alloy, brass, x, 3.1, z, 0.093, 0.14, 0.093);
        lantern(falls, x * 1.3, 2.1, z, 1.2);
      }
      function rope(z) {
        return Math.abs(z) < 6 ? 1.76 + 1.15 * (z / 6) ** 2 : (2.91 * (9.5 - Math.abs(z))) / 3.5;
      }
      for (let i = 0; i < 36; i++) {
        const z = -9 + i * 0.5;
        block(falls, x, z, 0.102, 'wood');
        beam([x, rope(z), z], [x, rope(z + 0.5), z + 0.5], 0.048, 0x765439);
        beam([x, deckLevel(z) + 0.84, z], [x, deckLevel(z + 0.5) + 0.84, z + 0.5], 0.034, 0xc6a07a);
        if (i % 2 === 0 || Math.abs(z) < 6)
          beam([x, deckLevel(z) - 0.07, z], [x, Math.max(rope(z), deckLevel(z) + 0.85), z], 0.024, 0x805c3d);
      }
    }
    for (let i = 0; i < 60; i++) {
      const z = -8.85 + i * 0.3,
        slope = (deckLevel(z + 0.15) - deckLevel(z - 0.15)) / 0.3;
      part(
        cube,
        materials.wood,
        rand() < 0.5 ? 0xbf916f : 0xaa896f,
        0,
        deckLevel(z) - 0.077,
        z,
        2.62,
        0.154,
        0.292,
        [-Math.atan(slope), 0, 0],
      );
      if (i % 3 === 0)
        for (const side of [-1, 1])
          part(round, alloy, iron, side * 1.07, deckLevel(z), z, 0.038, 0.015, 0.038);
    }
    finish();
  }
  ravine();
  // Backlit droplets rise briefly then fall into the plunge pool.
  const mistGeo = new T.BufferGeometry(),
    spatter = new Float32Array(112 * 3);
  for (let i = 0; i < spatter.length; i++) spatter[i] = rand();
  mistGeo.setAttribute('position', new T.BufferAttribute(spatter, 3));
  const spray = new T.Points(
    mistGeo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { clock, dusk: grounds.dusk },
      vertexShader: `uniform float clock;varying float fade;
    void main(){float t=fract(clock*(.77+.6*position.y)+position.x);
    vec3 p=vec3(-5.1+1.8*t*position.y,.2+t*(1.-t)*position.x*4.,-1.8+(position.z-.5)*(3.+t));
    vec4 eye=modelViewMatrix*vec4(p,1.);
    gl_Position=projectionMatrix*eye;gl_PointSize=clamp(65./-eye.z,1.,23.);fade=1.-t;}`,
      fragmentShader: `uniform float dusk;varying float fade;void main(){gl_FragColor=vec4(.85,.98,1.,(1.-dusk*.63)*fade*(1.-smoothstep(.06,.5,length(gl_PointCoord-.5)))*.72);}`,
    }),
  );
  spray.frustumCulled = false;
  spray.renderOrder = 3;
  gorge.add(spray);
  const garden = place(court),
    curtains = [];
  approach(court, garden, 4.74, 2.85);
  function courtyard() {
    const { part, beam, lantern, finish } = parts(garden);
    const paving = new T.CircleGeometry(5.14, 64).rotateX(-Math.PI / 2);
    const uv = paving.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 6);
    mesh(garden, paving, materials.sand).position.y = 0.047;
    part(ring, alloy, brass, 0, 0.048, 0, 4.74, 0.47, 4.74);
    for (let i = 0; i < 28; i++) {
      const a = ((i + 0.5) * tau) / 28,
        x = Math.sin(a),
        z = Math.cos(a);
      if (z > 0 && Math.abs(x) < 0.21) continue;
      part(cube, materials.stone, 0xc6c6a9, 8 * x, 1.2, 8 * z, 1.85, 2.56, 0.5, [0, a, 0]);
      part(cube, materials.sand, 0xf0ddbe, 8 * x, 2.47, 8 * z, 1.89, 0.16, 0.67, [0, a, 0]);
      for (let n = -1; n <= 1; n++) block(court, x * 8 + z * 0.58 * n, z * 8 - x * 0.58 * n, 0.37);
      for (let j = 0; j < 10; j++) {
        const r = 7.78 + rand() * 0.39;
        const offset = (rand() - 0.5) * 1.78,
          lift = rand() * 1.8 + 0.83;
        part(
          orb,
          moss,
          rand() < 0.55 ? 0x547a42 : 0x73924a,
          x * r + z * offset,
          lift,
          z * r - x * offset,
          0.56,
          0.58 + rand() * 0.31,
          0.58,
        );
        for (let k = 0; k < 5; k++) {
          const u = offset + (rand() - 0.5) * 0.66;
          part(
            leaflet,
            matte,
            rand() > 0.4 ? 0x396434 : 0x64873a,
            x * (r - 0.57) + z * u,
            lift + (rand() - 0.5) * 1.29,
            z * (r - 0.57) - x * u,
            0.074,
            0.13,
            0.021,
            [rand() - 0.62, a, rand() * 2 - 1],
          );
        }
      }
      if (i % 4 === 1) {
        lantern(court, x * 4.9, 0.59, z * 4.9);
        block(court, x * 4.9, z * 4.9, 0.11, 'metal');
      }
    }
    for (const side of [-1, 1]) {
      const x = 1.75 * side;
      part(cube, materials.stone, 0xe8dbc1, x, 1.56, 7.76, 0.65, 3.12, 0.69);
      part(cube, materials.sand, 0xc0b28e, x, 2.91, 7.76, 0.82, 0.25, 0.89);
      block(court, x, 7.76, 0.42);
      lantern(court, x, 2.04, 8.23, 1.34);
      block(court, x, 8.22, 0.16, 'metal');
      const curtain = group(garden, 0, 0, 7.86),
        vines = parts(curtain);
      curtains.push(curtain);
      for (let j = 0; j < 15; j++) {
        const u = (j + 0.36) / 8,
          top = 2.76 + Math.sqrt(Math.max(0, 3.4 - u * u)) * 0.55;
        let prev = [side * u, top, 0];
        const len = 1.45 + u * 0.44 + rand() * 1.06;
        for (let k = 1; k <= 13; k++) {
          const pos = [
            side * (u + 0.104 * Math.sin(j + k)),
            top - (len * k) / 13,
            0.16 * Math.cos(j * 2 + k * 0.4),
          ];
          vines.beam(prev, pos, 0.012, 0x425330);
          vines.part(
            leaflet,
            matte,
            [0x3f6b36, 0x284e27, 0x708b37, 0x57833c][(j * k) % 4],
            ...pos,
            0.115,
            0.206,
            0.029,
            [rand() - 0.48, rand() - 0.51, (k % 2 ? 1 : -1) * 0.71],
          );
          if (k > 7 && rand() < 0.19)
            vines.part(orb, matte, rand() < 0.46 ? 0xf5dff8 : 0xad7ebf, ...pos, 0.061, 0.11, 0.07);
          prev = pos;
        }
      }
      vines.finish();
    }
    for (let j = 0; j < 24; j++) {
      const arch = (t) => [1.83 * Math.cos(t), 2.75 + 1.08 * Math.sin(t), 7.77];
      beam(arch((j * Math.PI) / 24), arch(((j + 1) * Math.PI) / 24), 0.104, iron);
      const q = arch((j * Math.PI) / 24);
      part(orb, moss, 0x568047, ...q, 0.44, 0.37 + rand() * 0.14, 0.41);
    }
    block(court, 0, 0, 1.72);
    // Turned limestone bowls, bronze fillets and scalloped spillways.
    const basin = new T.LatheGeometry(
      [
        [0.02, 0],
        [1.8, 0],
        [1.82, 0.14],
        [1.74, 0.17],
        [1.71, 0.4],
        [1.82, 0.44],
        [1.81, 0.52],
        [1.51, 0.52],
        [1.5, 0.24],
        [0.05, 0.22],
      ].map((p) => new T.Vector2(...p)),
      64,
    );
    mesh(garden, basin, materials.sand);
    for (const [r, h] of [
      [1.49, 0.435],
      [0.67, 1.27],
      [0.34, 1.93],
    ]) {
      part(round, materials.sand, 0xf5ead0, 0, h * 0.5, 0, r * 0.58, h, r * 0.58);
      part(round, alloy, brass, 0, h - 0.24, 0, r * 0.78, 0.09, r * 0.78);
      if (h > 1) {
        const bowl = new T.LatheGeometry(
          [
            [0.09, -0.44],
            [r * 0.42, -0.31],
            [r * 0.83, -0.18],
            [r + 0.07, -0.04],
            [r + 0.085, 0.04],
            [r, 0.04],
            [0.09, -0.12],
          ].map((p) => new T.Vector2(...p)),
          40,
        );
        mesh(garden, bowl, materials.sand).position.y = h;
      }
      const surface = new T.CircleGeometry(r, 44).rotateX(-Math.PI / 2);
      mesh(garden, surface, water).position.y = h;
    }
    part(orb, alloy, brass, 0, 2.01, 0, 0.146, 0.18, 0.146);
    for (let i = 0; i < 12; i++) {
      const a = (tau * i) / 12;
      part(orb, alloy, brass, 0.62 * Math.sin(a), 1.271, 0.62 * Math.cos(a), 0.055, 0.055, 0.055);
      for (const [r, h, landing, end, bulge] of [
        [0.59, 1.23, 1.34, 0.44, 0.31],
        [0.12, 2.09, 0.58, 1.25, 0.35],
      ]) {
        let prev;
        for (let n = 0; n <= 12; n++) {
          const t = n / 12,
            d = r + (landing - r) * t;
          const pt = [d * Math.sin(a), h + (end - h) * t * t + bulge * 4 * t * (1 - t), d * Math.cos(a)];
          if (prev) beam(prev, pt, 0.014 * (1 + 0.31 * t), 0xffffff, water);
          prev = pt;
        }
      }
    }
    for (const x of [-0.91, 0.91])
      structures.lanterns.push({
        ...court.world(x, 0.54),
        y: court.base + 0.61,
        size: 0.11,
        reach: 4.4,
        range: 54,
      });
    finish();
  }
  courtyard();
  const music = place(chimes),
    notes = [];
  approach(chimes, music, 4.82, 1.87);
  function path() {
    const { part, lantern, finish } = parts(music);
    const seal = new T.MeshStandardMaterial({
      color: 0xefbc69,
      roughness: 0.34,
      metalness: 0.44,
      emissive: 0xffae45,
      emissiveIntensity: 0,
    });
    for (const { across: x, along: z, index } of stones) {
      const a = (rand() - 0.5) * 0.19;
      part(round, materials.rock, 0x8b9391, x, -0.049, z, 0.881, 0.24, 0.561, [0, a, 0]);
      part(ring, alloy, brass, x, 0.071, z, 0.69, 0.26, 0.401, [0, a, 0]);
      const leaf = mesh(music, leaflet, seal.clone());
      leaf.scale.set(0.093, 0.246, 0.013);
      leaf.position.set(x, 0.079, z);
      leaf.rotation.set(Math.PI / 2, 0, index % 2 ? 0.54 : -0.54);
      notes.push(leaf.material);
      if (index % 3 === 1)
        for (const side of [-1, 1]) {
          lantern(chimes, side * 1.34, 0.41, z, 0.82);
          block(chimes, side * 1.34, z, 0.11, 'metal');
        }
    }
    seal.dispose();
    finish();
  }
  path();
  const field = place(launchField);
  approach(launchField, field, 1.53, 2.72);
  basket.rotation.y = -launchField.yaw;
  basket.visible = false;
  function balloon() {
    const lawn = parts(field);
    block(launchField, 0, 0, 1.55, 'wood');
    for (const side of [-1, 1]) {
      lawn.lantern(launchField, side * 2.47, 1.1, 2.54);
      block(launchField, side * 2.47, 2.54, 0.13, 'metal');
    }
    lawn.part(round, materials.wood, 0xa68157, 0, 0.002, 0, 2.11, 0.084, 2.11);
    lawn.finish();
    const { part, beam, finish } = parts(rigging);
    // Sew a lobed envelope along a bell profile. Colour bands wrap the
    // curved panels and the seams sit at their true shared edges.
    const shape = new T.CatmullRomCurve3(
      [
        [1.31, 5.62],
        [3.39, 8.2],
        [6.52, 12.8],
        [7.65, 16.65],
        [7.1, 19.83],
        [5.28, 22.44],
        [2.32, 23.89],
        [0.03, 24.12],
      ].map(([r, y]) => new T.Vector3(r, y, 0)),
    );
    const skin = new T.PlaneGeometry(1, 1, 120, 42);
    const { position, uv } = skin.attributes;
    const palette = [0x154942, 0xf2d193, 0x8b3027, 0xb45132, 0xf4d9a3];
    for (let i = 0; i < position.count; i++) {
      const u = uv.getX(i),
        v = uv.getY(i),
        a = u * tau;
      const point = shape.getPoint(v),
        lobe = Math.abs(Math.sin(u * 20 * Math.PI));
      const r = point.x * (0.975 + 0.034 * lobe);
      position.setXYZ(i, Math.sin(a) * r, point.y, Math.cos(a) * r);

      uv.setXY(i, u * 36, v * 22);
    }
    skin.computeVertexNormals();
    // Split at the seams so the woven gore colours have a crisp edge.
    const panels = skin.toNonIndexed();
    const positions = panels.attributes.position,
      pigment = new T.BufferAttribute(new Float32Array(positions.count * 3), 3);
    panels.setAttribute('color', pigment);
    const fabric = palette.map((c) => new T.Color(c)),
      gold = new T.Color(0xeebe68);
    for (let i = 0; i < pigment.count; i += 3) {
      const a = Math.atan2(
        positions.getX(i) + positions.getX(i + 1) + positions.getX(i + 2),
        positions.getZ(i) + positions.getZ(i + 1) + positions.getZ(i + 2),
      );
      const panel = Math.floor((1 + a / tau) * 20) % 5;
      for (let n = i; n < i + 3; n++) {
        const y = positions.getY(n);
        const dark = 0.84 + 0.11 * Math.cos(y * 7);
        const color =
          y < 6.22 || Math.abs(y - 9.75 - 0.48 * Math.sin(a * 10)) < 0.36 || Math.abs(y - 22) < 0.26
            ? gold
            : fabric[panel];
        pigment.setXYZ(n, color.r * dark, color.g * dark, color.b * dark);
      }
    }
    skin.dispose();
    mesh(
      basket,
      panels,
      new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.94 }),
    );
    part(round, materials.wood, 0x865236, 0, 0.108, 0, 1.5, 0.162, 1.5);
    for (let i = 0; i < 32; i++) {
      const a = (tau * i) / 32,
        s = Math.sin(a),
        c = Math.cos(a);
      for (let j = 0; j < 12; j++) {
        const r = 1.43 + j * 0.005 + ((i + j) % 2) * 0.022;
        part(
          cube,
          materials.wood,
          j % 3 ? 0xd79e63 : 0xa67f56,
          s * r,
          0.21 + j * 0.063,
          c * r,
          0.326,
          0.071,
          0.087,
          [0, a, 0],
        );
      }
      part(round, matte, 0x764825, s * 1.45, 0.56, c * 1.45, 0.032, 0.74, 0.032);
      if (i % 8 === 4) {
        beam([s * 1.46, 0.69, c * 1.46], [s * 0.94, 2.68, c * 0.94], 0.042, iron, alloy);
        beam([s * 1.46, 0.79, c * 1.46], [s * 1.33, 1.28, c * 1.33], 0.07, 0x582b1d);
        for (const dir of [-1, 1])
          beam(
            [s * 0.94, 2.68, c * 0.94],
            [Math.sin(a + dir * 0.46) * 1.28, 5.65, Math.cos(a + dir * 0.46) * 1.28],
            0.02,
            0x493d2c,
          );
      }
    }
    part(ring, matte, 0x462719, 0, 0.966, 0, 1.51, 2.36, 1.51);
    part(ring, alloy, brass, 0, 2.68, 0, 0.95, 1.83, 0.95);
    part(ring, alloy, iron, 0, 5.65, 0, 1.31, 2, 1.31);
    for (let i = 0; i < 6; i++) part(ring, alloy, brass, 0, 2.79 + i * 0.061, 0, 0.42, 0.79, 0.42);
    for (const side of [-1, 1]) beam([side * 0.9, 2.68, 0], [side * 0.24, 2.84, 0], 0.051, iron);
    part(orb, lamp, 0xff8b3e, 0, 3.26, 0, 0.09, 0.23, 0.09);
    finish();
  }
  balloon();
 const hall=makeLibrary(scene,{place,parts,approach,blockShape:cube,round,orb,matte,alloy,lamp,maps,structures,leaflet});
  let previous = 0,
    opening = 0;
  return {
    hall,
    update(s, reduced) {
      const dt = clamp(s.time - previous, 0, 0.1);
      previous = s.time;
      clock.value = reduced ? 0 : s.time;
      const near = (site, d) => (s.x - site.center.x) ** 2 + (s.z - site.center.z) ** 2 < d * d;
      gorge.visible = near(falls, 106);
      garden.visible = near(court, 91);
      music.visible = near(chimes, 52);
      field.visible = near(launchField, 71);
      basket.visible = !!s.flight || near(launchField, 236);
      rigging.visible = !!s.flight || near(launchField, 85);
      basket.position.set(
        s.flight ? s.x : launchField.center.x,
        launchField.base + 0.044 + (s.flight?.altitude || 0),
        s.flight ? s.z : launchField.center.z,
      );
      if (garden.visible) {
        const { x, z } = court.local(s.x, s.z);
        const target = clamp((3.95 - Math.hypot(z - 7.85, x)) / 1.7, 0, 1);
        opening = reduced ? target : opening + (target - opening) * (1 - Math.exp(-dt * 6));
        curtains.forEach((v, i) => {
          v.position.x = (i ? 1 : -1) * opening * 1.31;
          v.scale.x = 1 - 0.55 * opening;
        });
      } else opening = 0;
      if (music.visible)
        notes.forEach((m, i) => {
          m.emissiveIntensity =
            s.chime?.index === i ? Math.max(0, 1 - (s.time - s.chime.time) * 1.27) * 2 : 0.09;
        });
    },
  };
}
