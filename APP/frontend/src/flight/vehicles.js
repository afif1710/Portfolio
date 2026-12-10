// The same metre-scale vehicle models serve the close chase camera and the traffic lanes.
// Parts are packed by finish, so bolts, fan blades and trim do not each cost a draw call.
const vehicleLibraries = new WeakMap();
const TAU = Math.PI * 2;

function partBuilder(T) {
  const batches = new Map();
  const matrix = new T.Matrix4();
  const rotation = new T.Quaternion();
  const normalMatrix = new T.Matrix3();
  const vector = new T.Vector3();

  function add(finish, geometry, position = [0, 0, 0], angle = [0, 0, 0], size = [1, 1, 1]) {
    let batch = batches.get(finish);
    if (!batch) {
      batch = { positions: [], normals: [], indices: [], mappedUV: [] };
      batches.set(finish, batch);
    }
    rotation.setFromEuler(new T.Euler(...angle));
    matrix.compose(new T.Vector3(...position), rotation, new T.Vector3(...size));
    normalMatrix.getNormalMatrix(matrix);
    const vertices = geometry.attributes.position;
    const normals = geometry.attributes.normal;
    const base = batch.positions.length / 3;
    for (let i = 0; i < vertices.count; i++) {
      vector.fromBufferAttribute(vertices, i).applyMatrix4(matrix);
      batch.positions.push(vector.x, vector.y, vector.z);
      vector.fromBufferAttribute(normals, i).applyNormalMatrix(normalMatrix);
      batch.normals.push(vector.x, vector.y, vector.z);
      if (finish === 'ductSkin' && geometry.attributes.uv) {
        batch.mappedUV.push(geometry.attributes.uv.getX(i), geometry.attributes.uv.getY(i));
      }
    }
    const indices = geometry.index;
    for (let i = 0; i < (indices ? indices.count : vertices.count); i++) {
      batch.indices.push(base + (indices ? indices.getX(i) : i));
    }
    geometry.dispose();
  }

  function finishGroup(materials, name) {
    const group = new T.Group();
    group.name = name;
    batches.forEach((batch, key) => {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(batch.positions, 3));
      geometry.setAttribute('normal', new T.Float32BufferAttribute(batch.normals, 3));
      geometry.setIndex(batch.indices);
      // Metre-scaled paint and interior formation grain can continue across adjoining panels.
      if (batch.mappedUV.length) {
        geometry.setAttribute('uv', new T.Float32BufferAttribute(batch.mappedUV, 2));
      } else if (key === 'coachPaint') {
        const uv = [];
        for (let i = 0; i < batch.positions.length; i += 3) {
          uv.push((batch.positions[i] + 2.6) / 5.2, 1 - (batch.positions[i + 2] + 4.14) / 8.28);
        }
        geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      } else if (materials[key].roughnessMap) {
        const uv = [];
        for (let i = 0; i < batch.positions.length; i += 3) {
          const x = batch.positions[i], y = batch.positions[i + 1], z = batch.positions[i + 2];
          const nx = Math.abs(batch.normals[i]), ny = Math.abs(batch.normals[i + 1]);
          uv.push(nx > ny ? z + x * 0.18 : x + y * 0.18, nx > ny ? y : z + y * 0.1);
        }
        geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      }
      geometry.computeBoundingSphere();
      const mesh = new T.Mesh(geometry, materials[key]);
      mesh.name = key;
      group.add(mesh);
    });
    return group;
  }

  function tube(finish, points, radius, segments = 16, sides = 6) {
    const line = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    add(finish, new T.TubeGeometry(line, segments, radius, sides, false));
  }

  function ellipsoid(finish, at, radii, segments = 16) {
    add(finish, new T.SphereGeometry(1, segments, Math.max(6, segments / 2)), at, undefined, radii);
  }

  function strut(finish, p1, p2, radius, topRadius = radius, sides = 8) {
    const start = new T.Vector3(...p1);
    const end = new T.Vector3(...p2);
    const direction = end.clone().sub(start);
    const length = direction.length();
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
    const angle = new T.Euler().setFromQuaternion(q);
    add(finish, new T.CylinderGeometry(topRadius, radius, length, sides),
      start.lerp(end, 0.5).toArray(), [angle.x, angle.y, angle.z]);
  }

  return { add, tube, strut, ellipsoid, finishGroup };
}

// Each station along the chassis specifies longitudinal position, half-width, beltline
// and roof/keel heights. Interpolated cross sections give the body continuous highlights.
function monocoque(T, stations, sides = 36, steps = 3, exponent = 0.77) {
  const positions = [];
  const indices = [];
  const signedPower = n => Math.sign(n) * Math.abs(n) ** exponent;
  function ring(a, b, i, t) {
    const section = [a[0] + (b[0] - a[0]) * t];
    const previous = stations[Math.max(0, i - 1)];
    const next = stations[Math.min(stations.length - 1, i + 2)];
    const span = b[0] - a[0];
    const h = t * t * (3 - 2 * t);
    for (let j = 1; j < a.length; j++) {
      const incoming = (b[j] - previous[j]) * span / (b[0] - previous[0]);
      const outgoing = (next[j] - a[j]) * span / (next[0] - a[0]);
      section.push(a[j] * (1 - h) + b[j] * h +
        incoming * t * (1 - t) ** 2 - outgoing * t * t * (1 - t));
    }
    const [z, width, y, roof, keel, centerX = 0, crossFall = 0] = section;
    for (let j = 0; j < sides; j++) {
      const theta = TAU * j / sides;
      const c = Math.cos(theta);
      const lateral = signedPower(Math.sin(theta));
      positions.push(centerX + Math.max(0.01, width) * lateral,
        y + (c >= 0 ? roof : keel) * signedPower(c) + lateral * crossFall, z);
    }
  }
  for (let i = 0; i < stations.length - 1; i++) {
    for (let step = 0; step < steps; step++) ring(stations[i], stations[i + 1], i, step / steps);
  }
  const last = stations.length - 2;
  ring(stations[last], stations[last + 1], last, 1);
  const rings = (stations.length - 1) * steps + 1;
  for (let i = 0; i < rings - 1; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j;
      const b = i * sides + (j + 1) % sides;
      indices.push(a, a + sides, b, b, a + sides, b + sides);
    }
  }
  for (let j = 1; j < sides - 1; j++) {
    const tail = (rings - 1) * sides;
    indices.push(0, j, j + 1, tail, tail + j + 1, tail + j);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function brushedFinish(T) {
  const width = 128;
  const data = new Uint8Array(width * width * 4);
  let state = 766;
  const sample = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let y = 0; y < width; y++) {
    const brush = sample() * 25;
    for (let x = 0; x < width; x++) {
      const value = Math.round(188 + brush + sample() * 28);
      data.set([value, value, value, 255], (y * width + x) * 4);
    }
  }
  const texture = new T.DataTexture(data, width, width);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

function makeFinishes(T) {
  const metal = (color, metalness, roughness) => new T.MeshStandardMaterial({ color, metalness, roughness });
  const grain = brushedFinish(T);
  return {
    paint: new T.MeshPhysicalMaterial({
      color: 0xe7e6df, metalness: 0.83, roughness: 0.32, roughnessMap: grain,
      clearcoat: 0.72, clearcoatRoughness: 0.12, envMapIntensity: 1.22
    }),
    glass: new T.MeshPhysicalMaterial({
      color: 0x26383c, metalness: 0.28, roughness: 0.14, clearcoat: 1,
      transparent: true, opacity: 0.87, depthWrite: false
    }),
    structure: metal(0x293035, 0.62, 0.35),
    rubber: metal(0x13191b, 0.11, 0.68),
    titanium: metal(0xa6a9a8, 0.83, 0.28),
    ceramic: metal(0xb9b5a6, 0.82, 0.29),
    nickel: metal(0x8b8075, 0.87, 0.26),
    seal: metal(0x11171c, 0.23, 0.36),
    tailLens: new T.MeshPhysicalMaterial({ color: 0x6e150d, metalness: 0.25, roughness: 0.23, clearcoat: 1 }),
    lightCore: new T.MeshBasicMaterial({ color: 0xffab6b, toneMapped: false }),
    rotor: metal(0x494f51, 0.65, 0.34),
    upholstery: metal(0x64584f, 0.04, 0.86),
    pilot: metal(0x8f7360, 0.06, 0.74),
    aft: new T.MeshStandardMaterial({ color: 0xf34b26, emissive: 0xff3314, emissiveIntensity: 2.5, roughness: 0.22 }),
    lamp: new T.MeshStandardMaterial({ color: 0xeaf7ff, emissive: 0xc9e8ff, emissiveIntensity: 2.1, roughness: 0.19 })
  };
}

const coupeHull = [
  [-3.94, 0.36, -0.02, 0.07, 0.08], [-3.63, 0.96, 0.04, 0.17, 0.22],
  [-2.91, 1.27, 0.12, 0.24, 0.34], [-1.42, 1.40, 0.16, 0.32, 0.44],
  [0.32, 1.38, 0.20, 0.30, 0.48], [1.80, 1.46, 0.22, 0.38, 0.40],
  [2.90, 1.49, 0.22, 0.36, 0.42], [3.52, 1.32, 0.17, 0.24, 0.32],
  [3.72, 0.84, 0.12, 0.16, 0.21]
];
const coupeGlass = [
  [-2.13, 0.22, 0.37, 0.09, 0.08], [-1.70, 0.90, 0.39, 0.32, 0.16],
  [-0.74, 1.12, 0.41, 0.82, 0.15], [0.16, 1.14, 0.47, 0.90, 0.16],
  [0.95, 1.04, 0.50, 0.72, 0.15], [1.85, 0.85, 0.46, 0.39, 0.12],
  [2.49, 0.42, 0.47, 0.10, 0.07]
];
const shuttleHull = [
  [-4.85, 0.66, 0.15, 0.22, 0.25], [-4.04, 1.48, 0.24, 0.40, 0.46],
  [-2.70, 1.70, 0.19, 0.45, 0.54], [2.80, 1.72, 0.19, 0.45, 0.54],
  [4.28, 1.56, 0.18, 0.34, 0.48], [4.61, 1.27, 0.14, 0.28, 0.35]
];
const shuttleGlass = [
  [-4.13, 0.54, 0.58, 0.30, 0.12], [-3.47, 1.37, 0.66, 0.80, 0.22],
  [-2.55, 1.55, 0.66, 1.09, 0.24], [2.70, 1.54, 0.67, 1.08, 0.22],
  [3.68, 1.36, 0.63, 0.92, 0.18], [4.16, 0.88, 0.62, 0.46, 0.13]
];

function heroCoatings(T, finishes) {
  if (finishes.coachPaint) return;
  finishes.coachPaint = finishes.paint.clone();
  finishes.ductSkin = finishes.paint.clone();
  finishes.ductSkin.color.setHex(0xb7b4ad);
  finishes.ductSkin.clearcoat = 0.30;
  finishes.ductSkin.roughness = 0.37;
  finishes.ductSkin.metalness = 0.76;
  if (typeof document === 'undefined') return;
  const loader = new T.TextureLoader();
  for (const [finish, file] of [['coachPaint', 'alloy-skin.webp'], ['ductSkin', 'duct-skin.webp']]) {
    const map = loader.load('/cloudline/vehicle/' + file);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    finishes[finish].map = map;
  }
}

function formedDuct(T, parts, x, z, radius) {
  // The nacelle tapers into the outlet and leans forward on its trunnion.
  // The skin follows the forming die and shares one continuous service-decal unwrap.
  const profile = [[0.88,0.34,1.1],[1.02,0.24,1.13],[1.045,0.07,1.15],
    [1.00,-0.18,1.15],[0.936,-0.42,1.12],[0.82,-0.65,1.04],[0.71,-0.72,1]];
  const segments = 42;
  const positions = [], uv = [], indices = [];
  profile.forEach(([r,h,stretch], row) => {
    for (let j = 0; j <= segments; j++) {
      const a = j * TAU / segments;
      const sweep = Math.cos(a);
      positions.push(Math.sin(a)*r*radius, (h + 0.12*sweep)*radius,
        (sweep*r*stretch + h*0.20)*radius);
      uv.push(j/segments, 1 - row/(profile.length-1));
    }
  });
  for (let i = 0; i < profile.length-1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i*(segments+1)+j, b = a+segments+1;
      indices.push(a,b,a+1,a+1,b,b+1);
    }
  }
  const skin = new T.BufferGeometry();
  skin.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  skin.setAttribute('uv', new T.Float32BufferAttribute(uv,2));
  skin.setIndex(indices);
  skin.computeVertexNormals();
  parts.add('ductSkin', skin, [x,-0.06,z]);
  // Dark intake and outlet liners preserve the sense of a deep motor well.
  const liner = [[0.92,0.331],[0.82,0.33],[0.744,0.21],[0.70,-0.25],[0.62,-0.60],[0.69,-0.73],[0.72,-0.70]];
  const inset = new T.LatheGeometry(liner.map(([r,h]) => new T.Vector2(r*radius,h*radius)),segments);
  parts.add('structure',inset,[x,-0.067,z],[-0.09,0,0],[1,1,1.12]);
  parts.add('titanium',new T.TorusGeometry(radius*0.904,0.023,6,segments),
    [x,0.33*radius-0.063,z+radius*0.05],[Math.PI/2-0.094,0,0],[1,1.115,1]);
  parts.add('nickel',new T.TorusGeometry(radius*0.70,0.049,6,segments),
    [x,-0.72*radius-0.055,z-radius*0.12],[Math.PI/2-0.105,0,0]);
}

function liftPod(T, parts, x, z, radius, detailed) {
  // A continuous spun-metal lip, an actual open duct, and a pitched radial impeller.
  const radial = detailed ? 40 : 18;
  const section = [[0.68, -0.77], [0.88, -0.63], [1.00, -0.24], [1.05, 0.15], [1.00, 0.34],
    [0.90, 0.39], [0.80, 0.29], [0.76, -0.14], [0.65, -0.70], [0.68, -0.77]];
  const profile = section.map(([r, y]) => new T.Vector2(r * radius, y * radius));
  if (detailed) {
    formedDuct(T,parts,x,z,radius);
  } else {
    parts.add('paint', new T.LatheGeometry(profile, radial), [x, -0.06, z]);
    for (const [y, r, thickness, key] of [[0.36, 0.94, 0.026, 'titanium'], [-0.71, 0.71, 0.055, 'structure']]) {
      parts.add(key, new T.TorusGeometry(radius * r, radius * thickness, 5, radial),
        [x, -0.06 + y * radius, z], [Math.PI / 2, 0, 0]);
    }
  }
  parts.ellipsoid('titanium', [x, 0.02, z], [radius * 0.20, radius * 0.23, radius * 0.20], detailed ? 16 : 8);
  const coordinates = [], indices = [];
  const blades = detailed ? 15 : 8;
  for (let i = 0; i < blades; i++) {
    const a = TAU * i / blades;
    for (const [r, t, y] of [[0.15, 0, -0.03], [0.78, 0.18, 0.05], [0.79, 0.39, -0.02], [0.19, 0.22, -0.08]]) {
      coordinates.push(x + Math.cos(a + t) * r * radius, y, z + Math.sin(a + t) * r * radius);
    }
    const s = i * 4;
    indices.push(s, s + 2, s + 1, s, s + 3, s + 2);
  }
  const rotor = new T.BufferGeometry();
  rotor.setAttribute('position', new T.Float32BufferAttribute(coordinates, 3));
  rotor.setIndex(indices);
  rotor.computeVertexNormals();
  parts.add('rotor', rotor);
  if (detailed) {
    parts.add('lamp', new T.TorusGeometry(radius * 0.57, 0.018, 5, radial), [x, -0.06 - radius * 0.71, z], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 3; i++) {
      const a = TAU * i / 3;
      parts.strut('structure', [x, 0.13, z],
        [x + Math.cos(a) * radius * 0.84, 0.13, z + Math.sin(a) * radius * 0.84], 0.018);
    }
  }
}

function occupant(parts, x, z, height = 0.50) {
  parts.ellipsoid('upholstery', [x, height + 0.09, z + 0.12], [0.30, 0.40, 0.15], 10);
  parts.ellipsoid('structure', [x, height + 0.14, z], [0.24, 0.28, 0.17], 10);
  parts.ellipsoid('pilot', [x, height + 0.44, z - 0.02], [0.135, 0.18, 0.13], 10);
}

// Close vehicle. The alloy skins sit on a recessed graphite tub. The shoulders are
// swept asymmetrically in cross-section so their highlights travel as the craft banks.
function sculptCoachwork(T, parts) {
  const shell = (finish, sections, sides = 34, smooth = 3, exponent = 0.70) =>
    parts.add(finish === 'paint' ? 'coachPaint' : finish, monocoque(T, sections, sides, smooth, exponent));
  const body = [
    [-3.91,0.38,-0.07,0.08,0.10], [-3.54,0.97,0.02,0.18,0.22], [-2.85,1.22,0.05,0.25,0.35],
    [-1.53,1.32,0.02,0.34,0.43], [0.12,1.29,0.05,0.32,0.50], [1.38,1.26,0.06,0.35,0.53],
    [2.57,1.31,0.00,0.31,0.54], [3.30,1.23,-0.025,0.33,0.49],
    [3.75,1.03,-0.03,0.26,0.43], [3.84,0.87,-0.04,0.20,0.35]
  ];
  shell('structure', body, 34, 3, 0.57);
  const upper = [
    [-3.95,0.36,0.035,0.07,0.06], [-3.64,0.89,0.11,0.14,0.08], [-2.92,1.21,0.23,0.13,0.10],
    [-1.83,1.30,0.28,0.15,0.14], [0.05,1.15,0.34,0.18,0.24],
    [1.28,1.10,0.41,0.25,0.19], [2.10,1.16,0.40,0.24,0.13],
    [3.10,1.21,0.38,0.10,0.11], [3.70,1.05,0.31,0.08,0.045], [3.86,0.79,0.30,0.053,0.045]
  ];
  shell('paint', upper, 40, 3, 0.73);
  const canopy = [
    [-2.23,0.58,0.36,0.085,0.055], [-1.88,0.91,0.39,0.29,0.10], [-1.20,1.03,0.42,0.64,0.13],
    [-0.44,1.09,0.47,0.81,0.13], [0.28,1.10,0.47,0.83,0.11], [0.93,1.02,0.49,0.73,0.13],
    [1.49,0.88,0.48,0.54,0.12], [2.02,0.73,0.47,0.32,0.10], [2.35,0.48,0.48,0.13,0.07]
  ];
  shell('glass', canopy, 46, 4, 0.81);
  for (const [x,z] of [[-0.46,-0.13],[0.46,0]]) {
    occupant(parts, x, z, 0.48);
    parts.ellipsoid('upholstery', [x,0.94,z+0.12], [0.175,0.19,0.13], 12);
  }
  const cowl = [
    [1.28,0.43,0.995,0.065,0.07], [1.53,0.65,0.946,0.095,0.16],
    [2.07,0.72,0.759,0.105,0.19], [2.55,0.66,0.611,0.10,0.14], [2.71,0.42,0.548,0.084,0.10]
  ];
  shell('seal', cowl, 32, 3, 0.67);
  for (let i = 0; i < 10; i++) {
    const t = i / 9;
    const z = 1.50 + t * 1.05;
    const y = 1.059 - t * 0.344;
    const w = 0.51 + Math.sin(t * Math.PI) * 0.118;
    parts.tube('rotor', [[-w,y-0.045,z+0.085],[-w*0.70,y-0.012,z+0.022],[0,y,z],
      [w*0.70,y-0.012,z+0.022],[w,y-0.045,z+0.085]], 0.026, 12, 6);
  }
  // Swept diffuser recess. Slats run between two fabricated vertical gearbox carriers.
  const stern = [
    [3.49,0.94,-0.09,0.26,0.30],[3.71,1.03,-0.10,0.32,0.33],
    [3.86,0.94,-0.12,0.31,0.30],[3.91,0.82,-0.12,0.28,0.25]
  ];
  shell('seal', stern, 26, 3, 0.49);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const y = 0.082 - t * 0.385;
    const z = 3.935 - t * 0.064;
    const w = 0.77 - t * 0.085;
    parts.tube(i === 0 || i === 6 ? 'nickel' : 'rotor',
      [[-w,y+0.035,z-0.023],[-w*0.60,y,z],[0,y-0.009,z+0.015],[w*0.60,y,z],[w,y+0.035,z-0.023]],
      i === 0 ? 0.023 : 0.016, 14, 5);
  }
  const tail = [[-1.37,0.33,2.73],[-1.32,0.333,3.20],[-1.22,0.347,3.57],[-1.00,0.344,3.82],
    [-0.67,0.321,3.94],[0,0.305,3.98],[0.67,0.321,3.94],[1.00,0.344,3.82],
    [1.22,0.347,3.57],[1.32,0.333,3.20],[1.37,0.33,2.73]];
  parts.tube('seal',tail,0.089,54,8);
  parts.tube('tailLens',tail.map(([x,y,z])=>[x*1.010,y+0.016,z+0.025]),0.070,54,8);
  parts.tube('aft',tail.map(([x,y,z])=>[x*1.036,y+0.019,z+0.073]),0.032,54,7);
  parts.tube('lightCore',tail.map(([x,y,z])=>[x*1.041,y+0.025,z+0.092]),0.010,54,5);

  for (const side of [-1,1]) {
    const p = (x,y,z) => [side*x,y,z];
    const sideShell = (finish, sections, sides, steps, exponent) =>
      shell(finish,sections.map(([z,width,y,roof,keel,mid,fall])=>[z,width,y,roof,keel,mid*side,fall*side]),
        sides,steps,exponent);
    // Separate door skin and sill sit inboard of the forward and aft compression rings.
    sideShell('paint',[
      [-2.30,0.07,0.17,0.13,0.11,1.08,0.025],[-1.81,0.21,0.22,0.14,0.16,1.20,0.025],
      [-1.05,0.22,0.20,0.19,0.24,1.19,0.055],[0.10,0.19,0.16,0.19,0.22,1.165,0.085],
      [0.95,0.18,0.25,0.21,0.25,1.12,0.075],[1.39,0.08,0.33,0.18,0.12,1.09,0.025]
    ],26,3,0.64);
    sideShell('structure',[
      [-2.61,0.04,-0.17,0.05,0.04,1.16,0.02],[-1.72,0.19,-0.21,0.09,0.12,1.28,0.055],
      [-0.28,0.18,-0.27,0.12,0.12,1.22,0.03],[0.92,0.21,-0.22,0.13,0.14,1.23,0.06],
      [1.66,0.11,-0.15,0.13,0.13,1.30,0.02],[2.04,0.03,-0.17,0.05,0.07,1.36,0.02]
    ],24,3,0.68);
    // The inner shoulder sweeps up over the motors and then relaxes toward the tail lamp.
    sideShell('paint',[
      [0.43,0.045,0.44,0.05,0.05,1.01,0.008],[0.83,0.17,0.48,0.10,0.18,1.105,0.040],
      [1.32,0.295,0.47,0.19,0.23,1.24,0.072],[1.92,0.39,0.47,0.23,0.19,1.34,0.079],
      [2.55,0.37,0.45,0.28,0.22,1.38,0.074],[3.08,0.31,0.41,0.22,0.20,1.32,0.085],
      [3.50,0.19,0.36,0.09,0.075,1.16,0.042],[3.81,0.045,0.33,0.033,0.03,0.91,0.01]
    ],34,3,0.72);
    sideShell('paint',[
      [-3.68,0.05,0.12,0.055,0.06,0.82,0.01],[-3.34,0.18,0.23,0.11,0.13,1.02,0.06],
      [-2.72,0.31,0.31,0.17,0.20,1.24,0.09],[-2.16,0.32,0.34,0.16,0.17,1.27,0.065],
      [-1.67,0.21,0.30,0.10,0.13,1.13,0.05],[-1.28,0.045,0.29,0.04,0.06,1.04,0.01]
    ],26,3,0.76);
    // Extend the greenhouse rearward into painted sail panels on either side of the black intake.
    sideShell('paint',[
      [0.14,0.032,1.29,0.012,0.019,0.21,-0.008],[0.56,0.052,1.235,0.027,0.032,0.49,-0.022],
      [0.95,0.07,1.12,0.056,0.047,0.65,-0.053],[1.41,0.11,0.976,0.067,0.07,0.765,-0.069],
      [1.98,0.17,0.764,0.052,0.12,0.78,-0.068],[2.44,0.20,0.617,0.056,0.095,0.83,-0.045],
      [2.76,0.065,0.548,0.021,0.047,0.93,-0.013]
    ],24,3,0.76);
    parts.tube('rubber',[p(0.67,0.405,-2.19),p(0.97,0.48,-1.76),p(1.107,0.50,-0.35),
      p(1.12,0.49,0.45),p(0.97,0.55,1.28),p(0.735,0.553,2.10)],0.037,28);
    parts.tube('nickel',[p(0.94,0.467,-1.86),p(1.075,0.527,-1.15),p(1.127,0.535,-0.11),p(1.117,0.538,0.51)],0.014,19);
    parts.tube('seal',[p(1.08,0.56,0.10),p(1.012,0.91,-0.05),p(0.79,1.13,-0.20),
      p(0.46,1.251,-0.32),p(0.008,1.292,-0.35)],0.030,18);
    parts.tube('titanium',[p(0.93,0.53,-1.80),p(0.85,0.81,-1.51),p(0.67,1.02,-1.13),
      p(0.34,1.154,-0.94),p(0.005,1.177,-0.89)],0.016,18);
    parts.tube('seal',[p(1.315,0.354,-1.48),p(1.37,0.205,-1.36),p(1.37,-0.010,-1.12),
      p(1.332,-0.055,-0.38),p(1.316,-0.024,0.47),p(1.302,0.208,0.91)],0.014,24,4);
    parts.tube('nickel',[p(1.337,0.25,0.19),p(1.349,0.25,0.40),p(1.336,0.27,0.51)],0.024,6);
    for (const [z,x,radius] of [[-2.29,1.65,0.67],[2.77,1.67,0.79]]) {
      liftPod(T,parts,side*x,z,radius,true);
      // Ring clamp, exposed heat exchanger fins, hydraulic trunnion and insulated feed.
      parts.strut('nickel',p(1.19,-0.17,z+0.24),p(x,-0.16,z+0.15),0.29,0.25,16);
      for (let j=0;j<6;j++) {
        parts.strut('rotor',p(1.25+j*0.055,-0.16,z+0.17),p(1.28+j*0.055,-0.16,z+0.17),0.29,0.29,16);
      }
      parts.tube('rubber',[p(1.19,-0.09,z+0.79),p(1.29,-0.25,z+0.78),
        p(1.40,-0.41,z+0.62),p(1.57,-0.41,z+0.48)],0.055,12);
      parts.tube('nickel',[p(1.23,-0.09,z+0.80),p(1.35,-0.22,z+0.77),
        p(1.47,-0.33,z+0.59)],0.024,9);
      for (const angle of [-0.84,-0.48,0.48,0.84]) {
        const a=angle*Math.PI;
        const dx=Math.cos(a)*radius,dz=Math.sin(a)*radius;
        parts.tube('seal',[[side*x+dx*0.96,0.19,z+dz*0.96],[side*x+dx*1.041,0.015,z+dz*1.041],
          [side*x+dx*0.95,-0.30,z+dz*0.95],[side*x+dx*0.86,-0.40,z+dz*0.86]],0.010,6,4);
      }
    }
    const nose=[p(0.46,0.087,-3.92),p(0.90,0.19,-3.65),p(1.105,0.278,-3.39),p(1.252,0.34,-3.05)];
    parts.tube('seal',nose,0.077,18);
    parts.tube('lamp',nose.map(([x,y,z])=>[x*1.05,y+0.045,z-0.090]),0.023,18);
    sideShell('rotor',[
      [2.70,0.07,0.11,0.10,0.14,1.19,0.01],[2.98,0.17,0.12,0.13,0.32,1.35,0.015],
      [3.30,0.19,0.11,0.16,0.37,1.34,0.022],[3.56,0.13,0.06,0.17,0.37,1.23,0.012],
      [3.77,0.06,-0.05,0.14,0.26,1.03,0.009]
    ],20,2,0.60);
    parts.tube('ceramic',[p(0.04,-0.435,3.65),p(0.56,-0.421,3.70),p(0.85,-0.373,3.68),
      p(0.98,-0.23,3.73),p(1.02,-0.03,3.74),p(1.11,0.12,3.68)],0.046,21,8);
    for(let j=0;j<4;j++) {
      const d=j*0.069;
      parts.tube(j === 0 ? 'nickel' : 'structure',[p(1.10+d,0.30,3.60-d),p(1.15+d,0.18,3.63-d),
        p(1.16+d,-0.03,3.64-d),p(1.12+d,-0.25,3.60-d),p(1.04+d,-0.35,3.56-d)],0.036,10,6);
    }
    parts.tube('ceramic',[p(0.80,-0.24,3.78),p(0.93,-0.25,3.74),p(1.10,-0.15,3.61),
      p(1.24,-0.07,3.47),p(1.31,-0.06,3.29)],0.038,15);
    for (let j=0;j<5;j++) {
      const z=3.12-j*0.12;
      parts.tube('rotor',[p(1.21,-0.17,z),p(1.39,-0.09,z+0.045),p(1.47,0.11,z+0.035),
        p(1.48,0.23,z-0.005)],0.026,8);
    }
  }
}

function sculptCoupe(T, parts, detailed, interceptor) {
  const n = detailed ? 40 : 24;
  parts.add('paint', monocoque(T, coupeHull, n, detailed ? 4 : 2));
  parts.add('glass', monocoque(T, coupeGlass, n, detailed ? 4 : 2, 0.93), undefined, undefined,
    interceptor ? [0.78, 0.91, 1.14] : undefined);
  occupant(parts, interceptor ? -0.10 : -0.49, 0.08);
  if (!interceptor) occupant(parts, 0.49, 0.28, 0.43);
  const rear = [[-1.40, 0.28, 2.54], [-1.36, 0.29, 3.14], [-1.15, 0.25, 3.57],
    [-0.68, 0.23, 3.75], [0, 0.245, 3.79], [0.68, 0.23, 3.75],
    [1.15, 0.25, 3.57], [1.36, 0.29, 3.14], [1.40, 0.28, 2.54]];
  parts.tube('structure', rear, 0.092, 32, 8);
  parts.tube('aft', rear.map(([x, y, z]) => [x * 1.016, y + 0.022, z + 0.057]), 0.028, 36);
  const stern = [
    [1.52, 0.76, -0.02, 0.20, 0.24], [2.52, 1.33, -0.012, 0.30, 0.45],
    [3.36, 1.26, -0.018, 0.26, 0.405], [3.69, 1.02, -0.04, 0.21, 0.32],
    [3.75, 0.73, -0.04, 0.18, 0.255]
  ];
  parts.add('structure', monocoque(T, stern, 24, 2, 0.59));
  for (let i = 0; i < (detailed ? 5 : 3); i++) {
    const y = -0.13 - i * 0.031;
    const z = 3.77 - i * 0.011;
    parts.tube('rubber', [[-0.72, y + 0.02, z - 0.04], [-0.36, y, z], [0.36, y, z], [0.72, y + 0.02, z - 0.04]],
      0.014, 8, 5);
  }
  const intake = [
    [1.27, 0.35, 0.85, 0.10, 0.11], [1.55, 0.70, 0.77, 0.09, 0.11],
    [1.96, 0.73, 0.68, 0.07, 0.12], [2.29, 0.65, 0.58, 0.055, 0.07],
    [2.39, 0.51, 0.55, 0.04, 0.05]
  ];
  parts.add('rubber', monocoque(T, intake, 20, 2, 0.63));
  for (let i = 0; i < 7; i++) {
    const z = 1.46 + i * 0.121;
    const y = 0.89 - i * 0.041;
    const width = 0.52 + Math.sin(i * 0.47) * 0.13;
    parts.tube('rotor', [[-width, y - 0.028, z + 0.022], [0, y, z], [width, y - 0.028, z + 0.022]], 0.018, 8, 5);
  }
  for (const side of [-1, 1]) {
    const p = (x, y, z) => [x * side, y, z];
    // Cast shoulders carry the vertical fan loads into the passenger cell.
    for (const z of [-2.19, 2.02]) {
      const fairing = [
        [-1.04, 0.045, 0.14, 0.04, 0.045], [-0.69, 0.27, 0.19, 0.14, 0.17],
        [-0.16, 0.41, 0.245, 0.22, 0.24], [0.41, 0.40, 0.27, 0.19, 0.29],
        [0.87, 0.21, 0.19, 0.10, 0.19], [1.03, 0.045, 0.15, 0.04, 0.05]
      ];
      parts.add('paint', monocoque(T, fairing, detailed ? 24 : 14, 2),
        p(1.19, 0, z), [0, side * 0.12, 0]);
    }
    const nose = [p(0.57, 0.10, -3.83), p(0.91, 0.18, -3.58), p(1.09, 0.22, -3.22), p(1.18, 0.245, -2.95)];
    parts.tube('rubber', nose, 0.092, 14);
    parts.tube('lamp', nose.map(([x, y, z]) => [x * 1.016, y + 0.051, z - 0.034]), 0.025, 14);
    parts.tube('structure', [p(1.25, -0.08, -2.71), p(1.45, -0.11, -1.06),
      p(1.42, -0.10, 1.23), p(1.47, -0.02, 2.18)], 0.125, 18);
    const glazing = (x, y, z) => interceptor ? p(x * 0.78, y * 0.91, z * 1.14) : p(x, y, z);
    parts.tube('titanium', [glazing(0.52, 0.48, -1.98), glazing(0.94, 0.57, -1.61), glazing(1.105, 0.65, -0.67),
      glazing(1.10, 0.70, 0.49), glazing(0.96, 0.67, 1.25), glazing(0.59, 0.54, 2.21)], 0.033, 24);
    parts.tube('structure', [glazing(1.07, 0.62, 0.37), glazing(1.00, 0.99, 0.34), glazing(0.75, 1.22, 0.33),
      glazing(0.40, 1.34, 0.32), glazing(0.005, 1.373, 0.32)], 0.044, 15);
    for (const z of [-2.19, 2.02]) {
      const x = side * (interceptor ? 1.73 : 1.59);
      parts.strut('structure', p(1.08, -0.12, z - 0.27), [x, -0.09, z], 0.155, 0.125);
      liftPod(T, parts, x, z, detailed ? 0.66 : 0.61, detailed);
    }
    if (interceptor) {
      parts.tube('paint', [p(1.28, 0.19, 1.33), p(1.43, 0.60, 2.82),
        p(1.47, 0.78, 3.45), p(1.38, 0.38, 3.24)], 0.115);
    }
    if (detailed) {
      parts.tube('rubber', [p(1.23, 0.39, -1.27), p(1.38, 0.21, -1.07), p(1.40, 0.11, -0.57),
        p(1.40, 0.11, 0.77), p(1.36, 0.32, 1.20)], 0.014, 22, 4);
      parts.tube('titanium', [p(1.38, 0.28, 0.45), p(1.385, 0.29, 0.74)], 0.025, 3);
      parts.tube('rubber', [p(0.71, 0.44, -2.05), p(0.68, 0.35, -2.67), p(0.46, 0.25, -3.19)], 0.011, 14, 4);
      parts.tube('rubber', [p(0.68, 0.59, 2.34), p(0.72, 0.585, 2.61),
        p(0.76, 0.55, 2.95), p(0.81, 0.466, 3.23)], 0.009, 14, 4);
    }
  }
  for (let i = -2; i <= 2; i++) {
    parts.add('rubber', new T.BoxGeometry(0.042, 0.12, 0.64), [i * 0.34, -0.37, 3.26], [-0.07, 0, 0]);
  }
}

function sculptShuttle(T, parts) {
  parts.add('paint', monocoque(T, shuttleHull, 24, 2, 0.65));
  parts.add('glass', monocoque(T, shuttleGlass, 24, 2, 0.73));
  for (const side of [-1, 1]) {
    for (const z of [-2.84, -1.48, 0, 1.48, 2.8]) {
      occupant(parts, side * 0.91, z, 0.70);
      parts.tube('structure', [[side * 1.55, 0.65, z], [side * 1.39, 1.34, z],
        [side * 1.02, 1.60, z], [side * 0.25, 1.74, z]], 0.054, 8);
    }
    for (const z of [-2.96, 2.80]) liftPod(T, parts, side * 1.94, z, 0.77, false);
    parts.tube('lamp', [[side * 0.54, 0.38, -4.74], [side * 1.05, 0.48, -4.49], [side * 1.34, 0.48, -4.08]], 0.044, 10);
    parts.tube('aft', [[side * 1.48, 0.45, 4.20], [side * 1.30, 0.41, 4.59], [side * 0.61, 0.41, 4.67]], 0.039, 10);
  }
  parts.ellipsoid('paint', [0, 1.68, 0.11], [1.08, 0.18, 3.15], 20);
}

function sculptFreighter(T, parts) {
  parts.add('structure', monocoque(T, shuttleHull, 20, 2, 0.64), [0, -0.18, 0], undefined, [1, 1, 1.17]);
  parts.add('paint', monocoque(T, coupeHull, 22, 2), [0, 0.33, -2.91], undefined, [1.04, 1.44, 0.63]);
  parts.add('glass', monocoque(T, coupeGlass, 20, 2), [0, 0.28, -3.07], undefined, [0.99, 1.29, 0.68]);
  occupant(parts, -0.46, -3.04, 0.95);
  parts.add('rubber', new T.BoxGeometry(2.69, 1.78, 5.29), [0, 0.73, 1.43]);
  parts.add('paint', new T.BoxGeometry(2.72, 0.16, 5.40), [0, 1.65, 1.43]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const z = -0.98 + i * 0.58;
      parts.add('rotor', new T.BoxGeometry(0.056, 1.62, 0.39), [side * 1.358, 0.77, z]);
    }
    for (const z of [-1.17, 1.43, 4.02]) {
      parts.add('titanium', new T.BoxGeometry(0.10, 1.83, 0.073), [side * 1.392, 0.76, z]);
    }
    for (const z of [-3.61, 0.06, 3.85]) liftPod(T, parts, side * 1.84, z, 0.80, false);
    parts.tube('aft', [[side * 1.27, 0.32, 4.37], [side * 1.25, 0.46, 4.49], [side * 0.7, 0.46, 4.49]], 0.061, 7);
    parts.tube('lamp', [[side * 0.62, 0.44, -5.24], [side * 1.03, 0.55, -5.14]], 0.058, 3);
  }
}

function distantModel(T, variant, finishes) {
  const parts = partBuilder(T);
  const isCoupe = variant === 'coupe' || variant === 'interceptor';
  const isFreighter = variant === 'freighter';
  parts.add('paint', monocoque(T, isCoupe ? coupeHull : shuttleHull, 10, 1), undefined, undefined,
    isFreighter ? [1, 1, 1.17] : undefined);
  if (isFreighter) {
    parts.add('structure', new T.BoxGeometry(2.69, 1.78, 5.29), [0, 0.73, 1.43]);
    parts.add('structure', monocoque(T, coupeGlass, 10, 1), [0, 0.28, -3.07], undefined, [0.99, 1.29, 0.68]);
  } else {
    parts.add('structure', monocoque(T, isCoupe ? coupeGlass : shuttleGlass, 10, 1),
      undefined, undefined, variant === 'interceptor' ? [0.78, 0.91, 1.14] : undefined);
  }
  const size = isCoupe ? 0.65 : 0.77;
  const x = isCoupe ? 1.6 : 1.94;
  const z = isCoupe ? 2.09 : isFreighter ? 3.72 : 2.88;
  for (const side of [-1, 1]) {
    for (const dz of (isFreighter ? [-z, 0, z] : [-z, z])) {
      parts.add('paint', new T.CylinderGeometry(size, size * 0.9, size * 0.43, 10), [side * x, -0.09, dz]);
      parts.add('structure', new T.CylinderGeometry(size * 0.78, size * 0.78, 0.012, 10),
        [side * x, size * 0.215 - 0.083, dz]);
    }
  }
  return parts.finishGroup(finishes, 'Distant ' + variant);
}

export function createVehicle(THREE, variant = 'coupe', color = 0xe7e6df, hero = false) {
  let library = vehicleLibraries.get(THREE);
  if (!library) {
    library = { models: new Map(), paints: new Map(), finishes: makeFinishes(THREE) };
    vehicleLibraries.set(THREE, library);
  }
  const key = variant + (hero ? '-close' : '-traffic');
  if (!library.models.has(key)) {
    const parts = partBuilder(THREE);
    if (hero) heroCoatings(THREE, library.finishes);
    if (variant === 'shuttle') sculptShuttle(THREE, parts);
    else if (variant === 'freighter') sculptFreighter(THREE, parts);
    else if (variant === 'coupe' && hero) sculptCoachwork(THREE, parts);
    else sculptCoupe(THREE, parts, hero, variant === 'interceptor');
    library.models.set(key, parts.finishGroup(library.finishes, variant));
  }
  const car = library.models.get(key).clone();
  const paintColor = new THREE.Color(color);
  const coachPaint = car.getObjectByName('coachPaint');
  const finishKey = (coachPaint ? 'coach-' : '') + paintColor.getHex();
  if (!library.paints.has(finishKey)) {
    const paint = (coachPaint ? library.finishes.coachPaint : library.finishes.paint).clone();
    paint.color.copy(paintColor);
    library.paints.set(finishKey, paint);
  }
  (coachPaint || car.getObjectByName('paint')).material = library.paints.get(finishKey);
  if (hero) return car;
  const distantKey = variant + '-distant';
  if (!library.models.has(distantKey)) {
    library.models.set(distantKey, distantModel(THREE, variant, library.finishes));
  }
  const distant = library.models.get(distantKey).clone();
  distant.getObjectByName('paint').material = library.paints.get(finishKey);
  const levels = new THREE.LOD();
  levels.addLevel(car, 0);
  levels.addLevel(distant, 86, 0.12);
  const vehicle = new THREE.Group();
  vehicle.name = variant;
  vehicle.add(levels);
  return vehicle;
}

function instrumentPanel(T) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 220;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const glass = new T.MeshBasicMaterial({ map: texture, toneMapped: false });
  const panel = new T.Mesh(new T.PlaneGeometry(0.51, 0.146), glass);
  panel.position.set(0, -0.464, -0.995);
  panel.rotation.x = -0.23;
  let lastUpdate = -Infinity;
  let lastValues = '';
  function setInstruments(speedKmh, altitudeMetres, headingDegrees) {
    const now = Date.now();
    if (now - lastUpdate < 140) return;
    const speed = Math.max(0, Math.round(speedKmh));
    const altitude = Math.round(altitudeMetres);
    const heading = ((Math.round(headingDegrees) % 360) + 360) % 360;
    if (![speed, altitude, heading].every(Number.isFinite)) return;
    const values = [speed, altitude, heading].join('/');
    if (values === lastValues) return;
    lastValues = values;
    lastUpdate = now;
    ctx.fillStyle = '#091315';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#33464c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(307, 32);
    ctx.lineTo(307, 182);
    ctx.moveTo(542, 32);
    ctx.lineTo(542, 182);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.font = '500 23px monospace';
    ctx.fillStyle = '#bdc9c8';
    ctx.fillText('SPEED   KM/H', 26, 56);
    ctx.fillText('ALT    M', 334, 56);
    ctx.fillText('HDG    °', 569, 56);
    ctx.font = '500 86px monospace';
    ctx.fillStyle = '#f1f6f2';
    ctx.fillText(String(speed).padStart(3, '0'), 22, 149);
    ctx.font = '500 68px monospace';
    ctx.fillText(String(altitude), 329, 147);
    ctx.fillText(String(heading).padStart(3, '0'), 563, 147);
    for (let i = 0; i < 44; i++) {
      ctx.fillStyle = i / 44 < Math.min(speed / 500, 1) ? '#e59a63' : '#35464b';
      ctx.fillRect(27 + i * 16.5, 180, 11.5, 8);
    }
    texture.needsUpdate = true;
  }
  return { panel, setInstruments };
}

// Designed around a 58–72 degree vertical field of view. The binnacle stays central
// on portrait screens while the windshield pillars naturally fall outside their crop.
export function createCockpit(THREE) {
  const parts = partBuilder(THREE);
  const materials = makeFinishes(THREE);
  const dash = [
    [-1.99, 0.39, -0.58, 0.038, 0.07], [-1.77, 0.84, -0.57, 0.09, 0.13],
    [-1.38, 1.10, -0.57, 0.13, 0.19], [-1.05, 1.12, -0.60, 0.13, 0.21],
    [-0.81, 0.98, -0.65, 0.09, 0.21]
  ];
  parts.add('rubber', monocoque(THREE, dash, 38, 3, 0.64));
  const hood = [
    [-3.08, 0.21, -0.61, 0.025, 0.04], [-2.85, 0.59, -0.59, 0.055, 0.09],
    [-2.30, 0.83, -0.57, 0.065, 0.10], [-1.69, 0.95, -0.56, 0.05, 0.11]
  ];
  parts.add('paint', monocoque(THREE, hood, 30, 3));
  // Recessed cluster with a stitched overhang and separate bonded display glass.
  const cluster = [
    [-1.33, 0.17, -0.49, 0.05, 0.07], [-1.24, 0.29, -0.47, 0.085, 0.08],
    [-1.04, 0.32, -0.47, 0.097, 0.095], [-1.005, 0.32, -0.47, 0.097, 0.095]
  ];
  parts.add('structure', monocoque(THREE, cluster, 36, 2, 0.62));
  parts.tube('rubber', [[-0.33, -0.45, -1.02], [-0.30, -0.399, -1.02], [-0.19, -0.378, -1.015],
    [0.17, -0.378, -1.015], [0.30, -0.403, -1.02], [0.33, -0.45, -1.02]], 0.017, 25);
  parts.tube('titanium', [[-0.96, -0.57, -0.94], [-0.68, -0.54, -1.00], [-0.38, -0.535, -1.02],
    [0, -0.59, -0.98], [0.38, -0.535, -1.02], [0.68, -0.54, -1.0], [0.96, -0.57, -0.94]], 0.0085, 48);
  for (const side of [-1, 1]) {
    const p = (x, y, z) => [x * side, y, z];
    const frame = [p(0.91, -0.53, -1.67), p(0.95, -0.285, -1.43), p(0.91, 0.13, -1.01),
      p(0.81, 0.47, -0.67), p(0.61, 0.60, -0.48)];
    parts.tube('structure', frame, 0.052, 24, 10);
    parts.tube('titanium', frame.map(([x, y, z]) => [x * 0.97, y + 0.012, z + 0.016]), 0.014, 24);
    parts.tube('rubber', [p(0.08,-0.52,-0.81),p(0.23,-0.49,-0.79),p(0.34,-0.434,-0.795),
      p(0.371,-0.372,-0.812),p(0.354,-0.330,-0.85),p(0.306,-0.322,-0.868)],0.033,22,10);
    parts.tube('titanium',[p(0.13,-0.519,-0.80),p(0.23,-0.497,-0.78),
      p(0.308,-0.459,-0.782)],0.012,11,6);
    parts.strut('rotor',p(0.075,-0.517,-0.82),p(0.355,-0.40,-0.82),0.035,0.027,10);
    parts.add('structure',new THREE.BoxGeometry(0.07,0.033,0.045),p(0.33,-0.36,-0.84),[0,0,side*-0.13]);
    parts.tube('nickel',[p(0.305,-0.326,-0.844),p(0.337,-0.332,-0.844)],0.004,4,5);
    for (let i = 0; i < 4; i++) {
      parts.tube('structure', [p(0.51, -0.455 - i * 0.009, -1.10 + i * 0.025),
        p(0.69, -0.462 - i * 0.009, -1.13 + i * 0.025)], 0.006, 2, 4);
    }
    parts.tube('rubber', [p(0.39, -0.536, -2.76), p(0.49, -0.525, -2.49), p(0.61, -0.51, -2.16)], 0.003, 9);
  }
  const cockpit = parts.finishGroup(materials, 'Pilot cockpit');
  const display = instrumentPanel(THREE);
  if (display) cockpit.add(display.panel);
  cockpit.userData.setInstruments = display?.setInstruments || (() => {});
  return cockpit;
}
