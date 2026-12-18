import { viewSlope } from './foliage';
import { bladeRipple, surfaceHeight } from './waves';
import { halfWheelbase } from './collision';

// All dimensions are metres. Forward is local -Z, and the hubs rotate around X.
const TAU = Math.PI * 2;
const tan = '#e4c497';
const nickel = '#c4c6be';
const brass = '#e1a754';
const jade = '#1a6559';
const black = '#202422';
const cream = '#fff1ce';

function makeMaterials(T) {
  const loader = new T.TextureLoader();
  function texture(file, color = false) {
    const map = loader.load('/garden/craft/' + file);
    if (color) map.colorSpace = T.SRGBColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.anisotropy = 4;
    return map;
  }
  function surface(roughness, metalness, options) {
    return new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness, ...options });
  }
  return {
    paint: surface(0.27, 0.42),
    metal: surface(0.24, 0.85, { envMapIntensity: 1.1 }),
    matte: surface(0.71, 0.05),
    lamp: surface(0.35, 0.04, { userData: { lantern: true } }),
    leather: surface(0.58, 0.02, {
      color: new T.Color(3.6, 3, 2.5),
      map: texture('leather_albedo.jpg', true),
      normalMap: texture('leather_nor_gl.jpg'),
      normalScale: new T.Vector2(0.56, 0.56),
    }),
    wood: surface(0.39, 0.07, {
      side: T.DoubleSide,
      color: new T.Color(4.1, 4.35, 3.6),
      map: texture('walnut.jpg', true),
      normalMap: texture('walnut-normal.jpg'),
      normalScale: new T.Vector2(0.36, 0.36),
    }),
  };
}

// Merge the fixed parts of each moving assembly per material. The 64 spokes,
// bolts, stirrup brackets, rings and hand stitching each add zero draw calls.
function workshop(T, materials) {
  const up = new T.Vector3(0, 1, 0);
  const v = new T.Vector3(),
    normal = new T.Vector3(),
    tint = new T.Color();
  const normalMatrix = new T.Matrix3(),
    matrix = new T.Matrix4(),
    transform = new T.Object3D();
  const unitBox = new T.BoxGeometry();
  const ball = new T.SphereGeometry(1, 18, 12);
  const shapes = new Map();
  function batch(parent, name) {
    const group = new T.Group();
    group.name = name;
    parent.add(group);
    const buckets = new Map();
    function add(geometry, material, color, center, orientation, scale) {
      if (!buckets.has(material))
        buckets.set(material, { position: [], normal: [], uv: [], color: [], index: [] });
      const data = buckets.get(material),
        start = data.position.length / 3;
      tint.set(color);
      transform.position.fromArray(center);
      transform.scale.fromArray(scale);
      if (orientation.isQuaternion) transform.quaternion.copy(orientation);
      else transform.rotation.set(...orientation);
      transform.updateMatrix();
      matrix.copy(transform.matrix);
      normalMatrix.getNormalMatrix(matrix);
      const attr = geometry.attributes;
      const across =
        (scale[0] > 0.3 && scale[0] > scale[2]) ||
        (geometry.type === 'CylinderGeometry' && Math.abs(matrix.elements[4]) > 0.3);
      for (let i = 0; i < attr.position.count; i++) {
        v.fromBufferAttribute(attr.position, i).applyMatrix4(matrix);
        normal.fromBufferAttribute(attr.normal, i).applyMatrix3(normalMatrix).normalize();
        data.position.push(v.x, v.y, v.z);
        data.normal.push(normal.x, normal.y, normal.z);
        data.color.push(tint.r, tint.g, tint.b);
        if (material === 'wood') {
          // Run the grain along the keel and around the transversely cut benches.
          const u = across ? (Math.abs(normal.z) > 0.6 ? v.y : v.z) : Math.abs(normal.x) > 0.6 ? v.y : v.x;
          data.uv.push(u * 1.17, (across ? v.x : v.z) * 0.79);
        } else {
          data.uv.push(attr.uv.getX(i), attr.uv.getY(i));
        }
      }
      if (geometry.index) {
        for (const i of geometry.index.array) data.index.push(start + i);
      } else {
        for (let i = 0; i < attr.position.count; i++) data.index.push(start + i);
      }
    }
    function box(m, c, p, size, rot = [0, 0, 0]) {
      add(unitBox, m, c, p, rot, size);
    }
    function oval(m, c, p, size, rot = [0, 0, 0]) {
      add(ball, m, c, p, rot, size);
    }
    function rod(m, c, a, b, r, tip = r, segments = 12) {
      const direction = new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a));
      const length = direction.length();
      if (length < 0.00001) return;
      const key = segments + '/' + tip / r;
      if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(tip / r, 1, 1, segments));
      const orientation = new T.Quaternion().setFromUnitVectors(up, direction.normalize());
      add(shapes.get(key), m, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], orientation, [
        r,
        length,
        r,
      ]);
    }
    function tube(m, c, points, r, segments = 20, sides = 8) {
      const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
      const geo = new T.TubeGeometry(path, segments, r, sides, false);
      add(geo, m, c, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
      geo.dispose();
    }
    function ring(m, c, center, radius, thickness, rot = [0, Math.PI / 2, 0], segments = 48, sides = 8) {
      const geo = new T.TorusGeometry(radius, thickness, sides, segments);
      add(geo, m, c, center, rot, [1, 1, 1]);
      geo.dispose();
    }
    function grid(m, c, columns, rows, point) {
      const geo = new T.PlaneGeometry(1, 1, columns, rows);
      for (let j = 0; j <= rows; j++)
        for (let i = 0; i <= columns; i++) {
          geo.attributes.position.setXYZ(j * (columns + 1) + i, ...point(i / columns, j / rows));
        }
      geo.computeVertexNormals();
      add(geo, m, c, [0, 0, 0], [0, 0, 0], [1, 1, 1]);
      geo.dispose();
    }
    function finish() {
      for (const [key, data] of buckets) {
        const geo = new T.BufferGeometry();
        for (const attribute of ['position', 'normal', 'color', 'uv']) {
          geo.setAttribute(
            attribute,
            new T.Float32BufferAttribute(data[attribute], attribute === 'uv' ? 2 : 3),
          );
        }
        geo.setIndex(data.index);
        geo.computeBoundingSphere();
        const mesh = new T.Mesh(geo, materials[key]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        group.add(mesh);
      }
      buckets.clear();
      return group;
    }
    return { group, box, oval, rod, ring, tube, grid, finish };
  }
  function release() {
    shapes.forEach((g) => g.dispose());
    unitBox.dispose();
    ball.dispose();
  }
  return { batch, release };
}

function wheel(batch, parent, z) {
  const w = batch(parent, 'Tan sidewall wheel');
  const center = [0, 0, 0];
  w.ring('matte', '#282823', center, 0.329, 0.022, [0, Math.PI / 2, 0], 72, 12);
  w.ring('metal', '#a8a99f', center, 0.305, 0.013, [0, Math.PI / 2, 0], 72);
  w.rod('metal', nickel, [-0.055, 0, 0], [0.055, 0, 0], 0.017);
  for (const side of [-1, 1]) {
    w.ring('matte', '#cba873', [side * 0.014, 0, 0], 0.322, 0.008, [0, Math.PI / 2, 0], 72);
    w.ring('matte', '#42433d', [side * 0.008, 0, 0], 0.347, 0.003, [0, Math.PI / 2, 0], 72, 5);
    w.rod('metal', '#7c827c', [side * 0.031, 0, 0], [side * 0.035, 0, 0], 0.028);
    for (let i = 0; i < 16; i++) {
      const a = (i * TAU) / 16 + (side === 1 ? 0 : Math.PI / 16);
      const b = a + (i % 2 ? 0.84 : -0.84);
      w.rod(
        'metal',
        '#a7b1ae',
        [side * 0.033, Math.sin(b) * 0.023, Math.cos(b) * 0.023],
        [0, Math.sin(a) * 0.299, Math.cos(a) * 0.299],
        0.00109,
        0.00109,
        4,
      );
    }
  }
  w.rod('matte', black, [0, 0.288, 0], [0, 0.268, 0], 0.003);
  w.rod('metal', brass, [0, 0.274, 0], [0, 0.266, 0], 0.0037);
  const mesh = w.finish();
  mesh.position.set(0, 0.351, z);
  return mesh;
}

function fender(batch, z, front) {
  function arc(x, r) {
    const points = [];
    for (let i = 0; i <= 22; i++) {
      const angle = (front ? -0.8 : -1.08) + (i / 22) * (front ? 2.04 : 2.55);
      points.push([x, 0.351 + Math.cos(angle) * r, z + Math.sin(angle) * r]);
    }
    return points;
  }
  batch.tube('paint', jade, arc(0, 0.352), 0.026, 40, 14);
  batch.tube('metal', brass, arc(0, 0.377), 0.0018, 40, 6);
  for (const side of [-1, 1]) {
    const rear = arc(0.022 * side, 0.365);
    batch.tube('metal', nickel, rear, 0.002, 36, 6);
    batch.rod('metal', nickel, [side * 0.047, 0.351, z], rear[20], 0.0027);
  }
}

function makeSpeedometer(T, steering, batch) {
  const pod = batch(steering, 'Enamel speedometer');
  pod.rod('metal', nickel, [0, -0.03, 0], [0, 0.002, 0], 0.037, 0.047, 40);
  pod.ring('metal', brass, [0, 0.003, 0], 0.045, 0.0035, [Math.PI / 2, 0, 0], 48);
  const dial = pod.finish();
  dial.position.set(0, 1.209, -0.603);
  dial.rotation.x = 0.54;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 320;
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#e8d9b6';
  pen.fillRect(0, 0, 320, 320);
  pen.translate(160, 160);
  pen.lineWidth = 3;
  pen.strokeStyle = '#213f38';
  pen.fillStyle = '#213f38';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  for (let i = 0; i <= 30; i++) {
    const angle = (i / 30 - 0.5) * Math.PI * 1.46;
    pen.save();
    pen.rotate(angle);
    pen.beginPath();
    pen.moveTo(0, -147);
    pen.lineTo(0, i % 5 === 0 ? -121 : -135);
    pen.stroke();
    pen.restore();
    if (i % 5 === 0) {
      pen.font = 'bold 30px Arial';
      pen.fillText(String(i), Math.sin(angle) * 97, -Math.cos(angle) * 97);
    }
  }
  pen.font = 'bold 22px Arial';
  pen.fillText('km/h', 0, 70);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  const dialFace = new T.Mesh(new T.CircleGeometry(0.044, 48), new T.MeshBasicMaterial({ map: texture }));
  dialFace.rotation.x = -Math.PI / 2;
  dialFace.position.y = 0.003;
  dial.add(dialFace);
  const pointer = batch(dial, 'Speed needle');
  pointer.rod('paint', '#9e3823', [0, 0.004, 0.011], [0, 0.004, -0.032], 0.0022, 0.0008);
  pointer.oval('metal', brass, [0, 0.004, 0], [0.004, 0.0024, 0.004]);
  return pointer.finish();
}

// Beyond the shadow radius the parked bicycle is only a few dozen pixels
// across. Retain its silhouette and colour without drawing individual spokes.
function distantBike(root, batch) {
  const frame = batch(root, 'Distant roadster');
  const rear = [0, 0.351, 0.553],
    front = [0, 0.351, -0.553],
    post = [0, 0.83, 0.208],
    head = [0, 0.911, -0.437],
    crank = [0, 0.308, 0.061];
  for (const hub of [front, rear]) {
    frame.ring('matte', black, hub, 0.329, 0.022, [0, Math.PI / 2, 0], 24, 5);
    frame.ring('matte', tan, hub, 0.309, 0.013, [0, Math.PI / 2, 0], 24, 4);
  }
  frame.rod('paint', jade, rear, post, 0.012);
  frame.rod('paint', jade, rear, crank, 0.012);
  frame.rod('paint', jade, post, crank, 0.019);
  frame.tube('paint', jade, [crank, [0, 0.37, -0.164], [0, 0.68, -0.49], head], 0.023, 8, 5);
  frame.tube('paint', jade, [front, [0, 0.68, -0.49], head], 0.02, 6, 5);
  frame.rod('matte', nickel, post, [0, 0.989, 0.27], 0.014);
  frame.rod('matte', tan, [0, 0.98, 0.32], [0, 0.98, 0.12], 0.081, 0.028, 7);
  frame.rod('matte', nickel, head, [0, 1.16, -0.59], 0.019);
  frame.rod('matte', nickel, [-0.21, 1.18, -0.59], [0.21, 1.18, -0.59], 0.02);
  for (const s of [-1, 1]) frame.rod('matte', tan, [s * 0.21, 1.18, -0.59], [s * 0.36, 1.205, -0.53], 0.024);
  return frame.finish();
}

function buildBike(T, root, batch) {
  const frame = batch(root, 'Roadster');
  const bike = frame.group;
  const pivot = new T.Group(),
    headset = new T.Group();
  pivot.position.z = -0.47;
  headset.position.z = 0.47;
  pivot.add(headset);
  bike.add(pivot);
  const steering = batch(headset, 'Fitted handlebars and front fork');
  const back = wheel(batch, bike, 0.553),
    front = wheel(batch, headset, -0.553);
  fender(frame, 0.553, false);
  fender(steering, -0.553, true);
  const crank = [0, 0.308, 0.061],
    seatJoint = [0, 0.83, 0.208],
    head = [0, 0.911, -0.437];
  // A lugged, curved step-through frame with a raked twin-blade fork.
  frame.rod('paint', jade, crank, seatJoint, 0.021, 0.0165);
  frame.tube(
    'paint',
    jade,
    [crank, [0, 0.368, -0.155], [0, 0.53, -0.344], [0, 0.763, -0.493]],
    0.025,
    22,
    12,
  );
  frame.tube('paint', jade, [[0, 0.521, 0.121], [0, 0.517, -0.119], [0, 0.625, -0.292], head], 0.016, 18, 12);
  frame.rod('paint', jade, [0, 0.737, -0.501], head, 0.027, 0.024);
  for (const y of [0.756, 0.89, 0.928]) {
    const z = -0.501 + (y - 0.737) * 0.36;
    frame.rod('metal', brass, [0, y - 0.004, z - 0.0014], [0, y + 0.004, z + 0.0014], 0.0275);
  }
  for (const s of [-1, 1]) {
    frame.rod('paint', jade, [s * 0.052, 0.351, 0.553], [s * 0.018, 0.304, 0.061], 0.009, 0.012);
    frame.rod('paint', jade, [s * 0.052, 0.351, 0.553], [s * 0.014, 0.795, 0.202], 0.008, 0.011);
    steering.tube(
      'paint',
      jade,
      [
        [s * 0.053, 0.351, -0.553],
        [s * 0.047, 0.419, -0.541],
        [s * 0.042, 0.677, -0.52],
        [s * 0.025, 0.734, -0.499],
      ],
      0.012,
    );
    steering.rod('metal', nickel, [s * 0.025, 0.734, -0.5], [0, 0.747, -0.5], 0.022);
    for (const end of [frame, steering]) {
      const z = end === frame ? 0.553 : -0.553;
      end.rod('metal', nickel, [s * 0.05, 0.351, z], [s * 0.061, 0.351, z], 0.012, 0.012, 6);
    }
  }
  frame.rod('metal', nickel, seatJoint, [0, 0.969, 0.246], 0.014);
  frame.rod('metal', brass, [0, 0.827, 0.208], [0, 0.844, 0.213], 0.019);
  frame.oval('leather', cream, [0, 0.989, 0.293], [0.111, 0.042, 0.108], [-0.04, 0, 0]);
  frame.oval('leather', cream, [0, 0.977, 0.197], [0.043, 0.029, 0.123], [-0.1, 0, 0]);
  for (const s of [-1, 1]) {
    frame.rod('metal', nickel, [0, 0.942, 0.25], [s * 0.062, 0.951, 0.324], 0.005);
    frame.rod('metal', '#62665e', [s * 0.041, 0.932, 0.29], [s * 0.041, 0.953, 0.29], 0.015);
    frame.oval('metal', brass, [s * 0.084, 0.989, 0.358], [0.004, 0.004, 0.004]);
  }
  // The chain, chain guard, sprocket and level pedal treads stay separate.
  frame.ring('metal', '#666c64', [0.063, 0.351, 0.553], 0.05, 0.006);
  frame.ring('metal', nickel, [0.063, 0.308, 0.061], 0.097, 0.006);
  frame.tube(
    'paint',
    jade,
    [
      [0.069, 0.421, 0.567],
      [0.069, 0.424, 0.062],
      [0.069, 0.388, -0.019],
      [0.069, 0.309, -0.055],
    ],
    0.017,
  );
  frame.rod('matte', '#393329', [0.064, 0.301, 0.553], [0.064, 0.211, 0.061], 0.004);
  frame.rod('metal', nickel, [-0.086, 0.308, 0.061], [0.086, 0.308, 0.061], 0.012);
  const drive = batch(bike, 'Crank');
  const treads = [];
  for (const s of [-1, 1]) {
    drive.rod('metal', nickel, [s * 0.086, 0, 0], [s * 0.099, 0, s * 0.168], 0.014, 0.01);
    drive.rod('metal', nickel, [s * 0.091, 0, s * 0.168], [s * 0.19, 0, s * 0.168], 0.0055);
    const tread = batch(drive.group, 'Pedal');
    tread.box('matte', '#292b25', [0, 0, 0], [0.082, 0.022, 0.074]);
    tread.box('paint', '#f4af42', [s * 0.042, 0, 0], [0.002, 0.012, 0.054]);
    treads.push(tread.finish());
    tread.group.position.set(s * 0.149, 0, s * 0.168);
  }
  const crankset = drive.finish();
  crankset.position.fromArray(crank);
  const stand = batch(bike, 'Folding kickstand');
  stand.rod('metal', '#6b716e', [0, 0, 0], [-0.142, -0.304, 0.03], 0.008);
  stand.oval('matte', black, [-0.142, -0.304, 0.03], [0.016, 0.012, 0.026]);
  const foot = stand.finish();
  foot.position.set(-0.032, 0.325, 0.27);
  steering.rod('metal', nickel, head, [0, 1.09, -0.373], 0.015);
  steering.tube(
    'metal',
    nickel,
    [
      [0, 1.081, -0.378],
      [0, 1.13, -0.402],
      [0, 1.152, -0.53],
      [0, 1.154, -0.618],
    ],
    0.014,
  );
  steering.rod('metal', brass, [0, 1.076, -0.377], [0, 1.092, -0.371], 0.018);
  steering.rod('metal', nickel, [0, 1.17, -0.604], [0, 1.205, -0.604], 0.012);
  steering.rod('metal', nickel, [-0.04, 1.151, -0.62], [0.04, 1.151, -0.62], 0.023);
  steering.rod('metal', '#6d776e', [-0.036, 1.152, -0.62], [0.036, 1.152, -0.62], 0.0232);
  for (const s of [-1, 1]) {
    const p = (x, y, z) => [x * s, y, z];
    steering.tube(
      'metal',
      nickel,
      [
        p(0.015, 1.153, -0.62),
        p(0.089, 1.16, -0.624),
        p(0.153, 1.202, -0.621),
        p(0.218, 1.207, -0.606),
        p(0.348, 1.207, -0.536),
      ],
      0.014,
      22,
      16,
    );
    steering.rod('metal', brass, p(0.064, 1.157, -0.624), p(0.073, 1.158, -0.624), 0.0157);
    // Hand-stitched leather, rolled ends and twin ferrules.
    const hand = (t, y = 0, z = 0) => p(0.217 + 0.142 * t, 1.207 + y, -0.607 + 0.077 * t + z);
    steering.rod('leather', cream, hand(0), hand(1), 0.021, 0.023, 24);
    steering.rod('metal', brass, hand(-0.03), hand(0.025), 0.0232, 0.0232, 24);
    steering.rod('metal', brass, hand(0.973), hand(1.025), 0.024, 0.024, 24);
    steering.rod('leather', tan, hand(0.93), hand(0.963), 0.0235, 0.0235, 24);
    steering.rod('metal', '#e2d9bb', hand(1.025), hand(1.053), 0.023, 0.0185, 24);
    steering.rod('paint', jade, hand(1.05), hand(1.061), 0.015, 0.015, 24);
    for (let i = 0; i < 17; i++) {
      const t = 0.043 + i * 0.052;
      steering.rod(
        'matte',
        '#e2bc88',
        hand(t, 0.016 + 0.002 * t, 0.013),
        hand(t + 0.029, 0.017 + 0.002 * t, 0.0115),
        0.00079,
        0.00079,
        5,
      );
    }
    // Brake lever, pivot, thumb adjuster and a gently crossed Bowden cable.
    steering.rod('metal', '#636e68', hand(-0.2), hand(-0.082), 0.019, 0.019, 18);
    steering.rod('metal', nickel, p(0.203, 1.206, -0.609), p(0.194, 1.183, -0.661), 0.014, 0.011);
    steering.rod('metal', brass, p(0.194, 1.177, -0.661), p(0.194, 1.197, -0.661), 0.009, 0.009, 8);
    steering.tube(
      'metal',
      nickel,
      [p(0.194, 1.182, -0.661), p(0.216, 1.184, -0.682), p(0.284, 1.179, -0.654), p(0.348, 1.17, -0.635)],
      0.006,
      16,
      10,
    );
    steering.oval('metal', nickel, p(0.348, 1.17, -0.635), [0.009, 0.008, 0.008]);
    steering.rod('metal', '#70766e', p(0.184, 1.18, -0.637), p(0.166, 1.179, -0.669), 0.007);
    steering.tube(
      'matte',
      '#262c24',
      [
        p(0.166, 1.18, -0.669),
        p(0.1, 1.154, -0.754),
        p(-0.007, 1.052, -0.79 + s * 0.035),
        p(-0.078, 0.91, -0.663),
        p(-0.03, 0.74, -0.498),
      ],
      0.0033,
      22,
    );
    steering.rod('metal', '#7a857d', p(0.035, 0.65, -0.53), p(0.007, 0.743, -0.522), 0.006);
    steering.rod('metal', nickel, p(0.035, 0.65, -0.53), p(0.035, 0.69, -0.56), 0.006);
  }
  // Brass dome and a spring-loaded striker on the left.
  steering.rod('metal', '#544e41', [-0.157, 1.189, -0.607], [-0.157, 1.224, -0.63], 0.012);
  steering.oval('metal', '#e1a743', [-0.157, 1.227, -0.631], [0.036, 0.028, 0.036]);
  steering.ring('metal', '#b57f35', [-0.157, 1.224, -0.631], 0.036, 0.002, [Math.PI / 2, 0, 0], 40);
  steering.rod('metal', nickel, [-0.157, 1.252, -0.631], [-0.157, 1.257, -0.631], 0.005, 0.005, 6);
  steering.rod('metal', '#433e34', [-0.157, 1.208, -0.621], [-0.176, 1.208, -0.569], 0.004);
  steering.oval('matte', '#353832', [-0.178, 1.208, -0.565], [0.017, 0.009, 0.009]);
  // Fork-mounted dynamo lamp.
  steering.rod('metal', nickel, [0, 0.773, -0.614], [0, 0.743, -0.497], 0.009);
  steering.rod('paint', jade, [0, 0.808, -0.566], [0, 0.808, -0.651], 0.024, 0.053, 24);
  steering.rod('metal', nickel, [0, 0.808, -0.651], [0, 0.808, -0.665], 0.054, 0.053, 24);
  steering.oval('paint', '#ffefce', [0, 0.808, -0.664], [0.048, 0.048, 0.009]);
  const pointer = makeSpeedometer(T, headset, batch);
  steering.finish();
  frame.finish();
  return { bike, front, back, pivot, crankset, treads, foot, pointer };
}

const lockOffset = 0.782;
const lockHeight = 0.46;
function makeOar(T, batch, boat, side) {
  const joint = new T.Group();
  joint.position.set(side * 0.715, lockHeight, -lockOffset);
  boat.add(joint);
  const oar = batch(joint, 'Ash oar');
  function shaft(s) {
    return [s * side, 0, 0];
  }
  oar.rod('wood', cream, shaft(-0.585), shaft(1.31), 0.023, 0.028, 18);
  oar.rod('leather', cream, shaft(-0.618), shaft(-0.399), 0.024, 0.024, 18);
  oar.rod('metal', brass, shaft(-0.414), shaft(-0.4), 0.026, 0.026, 18);
  oar.rod('leather', tan, shaft(-0.14), shaft(0.16), 0.03, 0.03, 18);
  oar.rod('metal', nickel, shaft(0.07), shaft(0.084), 0.037, 0.037, 18);
  oar.rod('metal', brass, shaft(-0.086), shaft(-0.067), 0.037, 0.037, 18);
  oar.oval('wood', cream, shaft(1.398), [0.329, 0.089, 0.018]);
  oar.oval('paint', jade, shaft(1.571), [0.162, 0.08, 0.015]);
  return { joint, shaft: oar.finish(), side, stowed: 1, impact: new T.Vector4(0, 0, -10, 0) };
}

// Fold the inboard blade along its gunwale while the boat clears a pier.
// Project the centre of the blade sweep into each landing's local axes.
function besidePier(boat, side, docks) {
  const x = boat.x + side * 2.1 * Math.cos(boat.yaw) + lockOffset * Math.sin(boat.yaw);
  const z = boat.z + side * 2.1 * Math.sin(boat.yaw) - lockOffset * Math.cos(boat.yaw);
  return docks.some((d) => {
    const dx = x - d.shoreX,
      dz = z - d.shoreZ;
    if (dx * dx + dz * dz > 115) return false;
    const across = dx * Math.cos(d.yaw) + dz * Math.sin(d.yaw);
    const along = dx * Math.sin(d.yaw) - dz * Math.cos(d.yaw);
    return Math.abs(across) < 2.39 && along < 10.2 && along > -1.7;
  });
}

function buildBoat(T, root, batch) {
  const hull = batch(root, 'Clinker-built rowing boat');
  const boat = hull.group;
  const width = (t) => 0.735 * Math.pow(Math.max(0.00001, 1 - Math.pow(Math.abs(t), 2.18)), 0.76);
  const sheer = (t) => 0.34 + 0.105 * t * t - 0.038 * t;
  const length = 1.95;
  function board(s, t, h) {
    // The garboards stay just above the rendered water on the inside.
    const x = width(t) * (0.52 + 0.48 * Math.sin(h * 1.48));
    return [s * x, 0.039 + (sheer(t) - 0.039) * h, t * length];
  }
  function line(sample, n = 32) {
    return Array.from({ length: n + 1 }, (_, i) => sample((i / n) * 2 - 1));
  }
  for (const s of [-1, 1]) {
    const bands = 6;
    for (let j = 0; j < bands; j++) {
      const tint = [0xcb986d, 0xf4cb9e, 0xe9b68d, 0xffdaaf, 0xffd7ab, 0xe5b78d][j];
      hull.grid('wood', tint, 44, 2, (u, v) => board(s, u * 2 - 1, (j + v) / bands));
      if (j > 0)
        hull.tube(
          'wood',
          '#765037',
          line((t) => board(s, t, j / bands)),
          0.003,
          40,
          5,
        );
    }
    // A second skin continues through the waterline and hides the raised floor.
    hull.grid('wood', '#be805b', 40, 5, (u, v) => {
      const t = u * 2 - 1;
      const [x, y, z] = board(s, t, v);
      return [x + s * 0.018 * width(t), y - 0.014 * (1 - v), z];
    });
    hull.grid('wood', '#97573b', 40, 4, (u, v) => {
      const t = u * 2 - 1;
      return [s * (width(t) * (0.095 + 0.443 * v)), -0.215 + 0.24 * v, t * length];
    });
    hull.tube(
      'paint',
      jade,
      line((t) => {
        const [x, y, z] = board(s, t, 0.79);
        return [x + s * 0.018 * width(t), y, z];
      }),
      0.022,
      40,
      8,
    );
    hull.tube(
      'wood',
      cream,
      line((t) => board(s, t, 1)),
      0.034,
      46,
      12,
    );
    hull.tube(
      'metal',
      brass,
      line((t) => {
        const [x, y, z] = board(s, t, 1);
        return [x + s * 0.009, y + 0.033, z];
      }),
      0.004,
      46,
      6,
    );
    hull.tube(
      'wood',
      '#ffdeb5',
      line((t) => board(s, t, 0.52)),
      0.012,
      48,
      8,
    );
    for (let i = 1; i < 18; i++) {
      const t = -1 + i / 9;
      const points = [];
      for (let h = 0; h <= 6; h++) {
        const [x, y, z] = board(s, t, h / 6);
        points.push([x - s * 0.014, y, z]);
      }
      hull.tube('wood', '#f8ce97', points, 0.015, 8, 6);
      const [x, y, z] = board(s, t, 0.98);
      hull.oval('metal', '#be934f', [x - s * 0.017, y + 0.034, z], [0.0055, 0.004, 0.0055]);
    }
  }
  // Longitudinal floorboards taper towards the two stems. Every strip gets
  // a different grain tint and a dark caulking line along the join.
  hull.grid('wood', '#87563e', 40, 1, (u, v) => [
    width(u * 2 - 1) * (2 * v - 1) * 0.52,
    0.045,
    (2 * u - 1) * length,
  ]);
  for (let i = -3; i <= 3; i++) {
    hull.grid('wood', i % 2 === 0 ? '#edc28a' : '#fff1c7', 40, 1, (u, v) => {
      const t = (u * 2 - 1) * 0.987;
      return [(width(t) * 0.52 * (i + (v - 0.5) * 0.952)) / 3.5, 0.073, t * length];
    });
    for (const z of [-0.7, 0.8]) {
      const x = (width(z / length) * 0.52 * i) / 3.5;
      hull.rod('metal', '#986e3c', [x, 0.072, z], [x, 0.075, z], 0.004, 0.004, 7);
    }
  }
  for (const z of [-1.075, 0.23, 1.095]) {
    const half = width((Math.abs(z) + 0.155) / length) * 0.805;
    for (const s of [-1, 1]) {
      hull.rod('wood', '#c68b5f', [s * half * 0.55, 0.072, z], [s * half, 0.263, z], 0.032);
      hull.rod('wood', '#ffcd92', [s * half, 0.25, z - 0.15], [s * half, 0.25, z + 0.15], 0.024);
    }
    for (let j = 0; j < 3; j++) {
      const seatZ = z + (j - 1) * 0.103;
      const reach = width((Math.abs(seatZ) + 0.05) / length) * 0.929;
      hull.box('wood', j === 1 ? '#edce9e' : '#fff3c5', [0, 0.284, seatZ], [reach * 2, 0.038, 0.099]);
      for (const s of [-1, 1]) {
        hull.rod(
          'metal',
          '#aa8347',
          [s * (reach - 0.04), 0.302, seatZ],
          [s * (reach - 0.04), 0.305, seatZ],
          0.005,
          0.005,
          8,
        );
      }
    }
  }
  for (const end of [-1, 1]) {
    hull.grid('wood', '#efc591', 12, 2, (u, v) => {
      const t = (0.786 + u * 0.214) * end;
      return [width(t) * (v * 2 - 1), sheer(t) - 0.006, t * length];
    });
    hull.tube(
      'wood',
      '#d99c64',
      line((u) => [width(0.785) * u, sheer(0.785 * end) - 0.019, 0.785 * length * end], 4),
      0.019,
      5,
      8,
    );
    const z = end * 1.722,
      y = sheer(z / length);
    hull.rod('metal', brass, [0, y, z], [0, y + 0.04, z], 0.018);
    hull.rod('metal', brass, [-0.069, y + 0.047, z], [0.069, y + 0.047, z], 0.011);
    hull.rod(
      'metal',
      '#bb8d49',
      [0, 0.016, end * length],
      [0, sheer(end) + 0.015, end * length],
      0.009,
      0.018,
    );
  }
  // A small, hooded brass deck light on the starboard side of the bow.
  const lamp = (y) => [0.126, y, -1.61];
  hull.rod('metal', brass, lamp(0.416), lamp(0.455), 0.064, 0.05);
  hull.rod('metal', black, lamp(0.454), lamp(0.464), 0.056);
  hull.rod('lamp', cream, lamp(0.464), lamp(0.555), 0.041);
  for (let i = 0; i < 5; i++) {
    const a = (i * TAU) / 5;
    const cage = (y) => [0.126 + 0.044 * Math.sin(a), y, -1.61 + 0.044 * Math.cos(a)];
    hull.rod('metal', brass, cage(0.46), cage(0.558), 0.003, 0.003, 6);
  }
  hull.rod('metal', brass, lamp(0.554), lamp(0.573), 0.063, 0.039);
  hull.rod('metal', black, lamp(0.573), lamp(0.586), 0.027);
  hull.ring('metal', brass, lamp(0.598), 0.015, 0.003, [0, 0, 0], 20, 5);
  // A loose coiled painter neatly laid over the forward deck.
  const turns = [];
  for (let i = 0; i < 82; i++) {
    const angle = 0.25 * i,
      r = 0.029 + 0.00089 * i;
    const z = -1.644 + Math.cos(angle) * r * 0.83;
    turns.push([-0.083 + Math.sin(angle) * r, sheer(z / length) + 0.006, z]);
  }
  turns.push([-0.08, 0.47, -1.732], [0, 0.479, -1.737], [0.036, 0.469, -1.719]);
  hull.tube('matte', '#c9ab7b', turns, 0.006, 92, 6);
  const oars = [];
  for (const s of [-1, 1]) {
    hull.rod(
      'metal',
      brass,
      [s * 0.647, 0.325, -lockOffset],
      [s * 0.715, lockHeight - 0.03, -lockOffset],
      0.017,
    );
    hull.ring('metal', brass, [s * 0.715, lockHeight, -lockOffset], 0.038, 0.007);
    hull.rod('metal', brass, [s * 0.623, 0.339, -lockOffset], [s * 0.697, 0.391, -lockOffset], 0.02);
    oars.push(makeOar(T, batch, boat, s));
  }
  hull.finish();
  const distant = batch(root, 'Distant rowing boat');
  for (const s of [-1, 1]) {
    distant.grid('wood', '#be805b', 16, 3, (u, v) => {
      const point = board(s, u * 2 - 1, v);
      if (v === 0) point[1] = -0.09;
      return point;
    });
    distant.tube(
      'paint',
      jade,
      line((t) => board(s, t, 0.79), 16),
      0.023,
      16,
      5,
    );
    distant.tube(
      'wood',
      cream,
      line((t) => board(s, t, 1), 16),
      0.04,
      16,
      5,
    );
  }
  distant.grid('wood', '#82482e', 16, 1, (u, v) => [
    width(u * 2 - 1) * (2 * v - 1) * 0.73,
    0.073,
    (2 * u - 1) * length,
  ]);
  for (const z of [-1.075, 0.23, 1.095]) {
    distant.box('wood', '#ffe2b7', [0, 0.284, z], [width(z / length) * 1.66, 0.038, 0.3]);
  }
  return { boat, oars, farBoat: distant.finish() };
}

// Local fish coordinates point along -Z. The forked caudal fin and narrow
// peduncle follow a lateral wave whose amplitude increases towards the tail.
function makeFish(T, palette) {
  const vertices = [],
    colors = [],
    indices = [],
    tint = new T.Color();
  const sample = (x, y, z, c) => {
    tint.set(c);
    const shade = Math.max(0.43, Math.min(1, 0.76 + y * 1.88));
    vertices.push(x, y, z);
    colors.push(tint.r * shade, tint.g * shade, tint.b * shade);
    return vertices.length / 3 - 1;
  };
  const rings = 22,
    sides = 12;
  for (let j = 0; j <= rings; j++) {
    const u = j / rings,
      z = u * 0.79 - 0.5;
    const taper = Math.pow(1 - u, 0.74);
    const radius = 0.013 + 0.183 * (1 - Math.exp(-u * 10)) * taper;
    for (let i = 0; i < sides; i++) {
      const angle = (i / sides) * TAU;
      const x = Math.sin(angle) * radius * 0.82,
        y = Math.cos(angle) * radius;
      const field =
        Math.sin(z * 21 + 3.3 * Math.cos(angle) + Math.sin(angle) * 1.52) +
        0.83 * Math.cos(z * 37 + Math.sin(angle) * 2) +
        0.44 * Math.sin(z * 25 + angle * 4);
      const color = field > 0.21 ? palette[1] : field < -1.04 ? palette[2] : palette[0];
      const n = sample(x, y, z, color);
      if (j === 0) continue;
      const a = n - sides,
        b = i === sides - 1 ? a - sides + 1 : a + 1;
      indices.push(a, n, b, n, b + sides, b);
    }
  }
  function fan(center, outline, c) {
    const anchor = sample(...center, c);
    const boundary = outline.map((p) => sample(...p, c));
    for (let i = 0; i < boundary.length - 1; i++) indices.push(anchor, boundary[i], boundary[i + 1]);
  }
  // Fine rays radiate from the base of each fin into its lighter, fluted edge.
  function fin(base, edge, color) {
    const anchor = sample(...base, palette[2]);
    const tip = new T.Color(color),
      t = new T.Color();
    let last;
    for (let i = 0; i < edge.length; i++) {
      const point = sample(...edge[i], t.copy(tip).lerp(new T.Color('#f8e4be'), i % 2 ? 0.1 : 0.38));
      if (i) indices.push(anchor, last, point);
      last = point;
    }
  }
  fin(
    [0, 0, 0.27],
    [
      [0, 0.03, 0.24],
      [0.007, 0.093, 0.408],
      [0.011, 0.115, 0.46],
      [0.014, 0.122, 0.5],
      [0.009, 0.055, 0.468],
      [0.003, 0.022, 0.445],
      [0, -0.013, 0.417],
      [-0.008, -0.056, 0.467],
      [-0.02, -0.105, 0.492],
      [-0.018, -0.098, 0.461],
      [-0.008, -0.074, 0.391],
      [0, -0.032, 0.25],
    ],
    palette[1],
  );
  fin(
    [0, 0.082, -0.138],
    [
      [0, 0.128, -0.21],
      [0, 0.174, -0.12],
      [0, 0.185, -0.073],
      [0, 0.162, -0.025],
      [0, 0.126, 0.044],
      [0, 0.101, 0.139],
      [0, 0.025, 0.208],
    ],
    palette[2],
  );
  for (const s of [-1, 1]) {
    fin(
      [s * 0.062, -0.022, -0.24],
      [
        [s * 0.11, -0.018, -0.27],
        [s * 0.164, -0.047, -0.209],
        [s * 0.196, -0.07, -0.162],
        [s * 0.201, -0.072, -0.14],
        [s * 0.194, -0.076, -0.103],
        [s * 0.178, -0.082, -0.069],
        [s * 0.129, -0.071, -0.086],
        [s * 0.117, -0.063, -0.081],
        [s * 0.065, -0.04, -0.126],
      ],
      palette[1],
    );
    fin(
      [s * 0.05, -0.036, 0.025],
      [
        [s * 0.067, -0.022, 0.005],
        [s * 0.089, -0.087, 0.099],
        [s * 0.026, -0.068, 0.127],
      ],
      palette[2],
    );
    const eye = (u, v, d) => [
      s * (0.075 + 0.65 * u + 0.32 * v + 0.68 * d),
      0.085 - 0.76 * u + 0.27 * v + 0.58 * d,
      -0.413 + 0.9 * v - 0.45 * d,
    ];
    function iris(radius, depth, color) {
      const rim = Array.from({ length: 11 }, (_, k) => {
        const a = (k * TAU) / 10;
        return eye(radius * Math.cos(a), radius * Math.sin(a), depth);
      });
      fan(eye(0, 0, depth + 0.003), rim, color);
    }
    iris(0.019, 0.003, '#9d8150');
    iris(0.013, 0.007, '#101718');
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildShoals(T, root, layout) {
  const palettes = [
    ['#fff2df', '#ee5413', '#272a2c'],
    ['#e98119', '#ffb12b', '#c96c19'],
    ['#f5ebcd', '#d86222', '#efebdb'],
    ['#a7b1a1', '#999974', '#4a6257'],
  ];
  const scales = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.43,
    metalness: 0.1,
    side: T.DoubleSide,
  });
  const clock = { value: 0 };
  scales.onBeforeCompile = (shader) => {
    shader.uniforms.swimTime = clock;
    shader.vertexShader =
      'uniform float swimTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       float phase = swimTime*5.2 + instanceMatrix[3].x*.61 + instanceMatrix[3].z*.13;
       transformed.x += sin(phase - position.z*6.3) * pow(position.z+.5, 2.15)*.125;`,
      );
  };
  const schools = [];
  let seed = 841;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function group(x, z, size, count) {
    const fish = [];
    for (let n = 0; n < count; n++) {
      const type = Math.floor(rand() * 4);
      fish.push({
        kind: type,
        length: (type === 3 ? 0.21 : 0.44) * (0.7 + rand() * 0.65),
        offset: rand() * 4 - 2,
        phase: rand() * TAU,
        depth: 0.14 + rand() * 0.22,
        radius: size * (0.45 + rand() * 0.55),
        avoidX: 0,
        avoidZ: 0,
      });
    }
    schools.push({ x, z, angle: rand() * TAU, pace: 0.085 + rand() * 0.065, fish });
  }
  for (const dock of layout.docks) {
    const x = dock.boatX + Math.sin(dock.boatYaw) * 5.1,
      z = dock.boatZ - Math.cos(dock.boatYaw) * 5.1;
    group(x, z, 3.5, 9);
  }
  for (let n = 0; n < 92; n++) {
    const a = n * 2.399963,
      r = Math.sqrt(rand());
    const x = 90 * r * Math.sin(a),
      z = 65 * r * Math.cos(a);
    if (layout.shoreDistance(x, z) < -7) group(x, z, 3.8 + rand() * 2, 4 + Math.floor(rand() * 5));
  }
  const meshes = palettes.map((palette) => {
    const m = new T.InstancedMesh(makeFish(T, palette), scales, 120);
    m.name = 'Pond fish';
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    root.add(m);
    return m;
  });
  const dummy = new T.Object3D();
  function animate(time, state, dt, camera) {
    const yaw = camera ? -camera.rotation.y : state.yaw;
    const fx = Math.sin(yaw),
      fz = -Math.cos(yaw);
    const edge = camera ? viewSlope(camera) : -1;
    clock.value = time;
    for (const m of meshes) m.count = 0;
    for (const school of schools) {
      if ((state.x - school.x) ** 2 + (state.z - school.z) ** 2 > 25 ** 2) continue;
      for (const fish of school.fish) {
        const a = school.angle + time * school.pace + fish.phase * 0.51;
        const x = school.x + Math.sin(a) * fish.radius + fish.offset;
        const z = school.z + Math.cos(a) * fish.radius * 0.79 + Math.sin(fish.phase);
        const dx = x - state.boat.x,
          dz = z - state.boat.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        const alarm = Math.max(0, 3.2 - dist);
        const rate = 1 - Math.exp(-dt * (alarm > 0.1 ? 4 : 1.4));
        fish.avoidX += ((dx / dist) * alarm - fish.avoidX) * rate;
        fish.avoidZ += ((dz / dist) * alarm - fish.avoidZ) * rate;
        const px = x + fish.avoidX,
          pz = z + fish.avoidZ;
        // Keep swim and avoidance clocks running for the whole shoal.
        // Only submit fish inside or just outside the camera's cone.
        const rx = px - state.x,
          rz = pz - state.z;
        if (
          rx * fx + rz * fz < Math.sqrt(rx * rx + rz * rz) * edge - 0.8 ||
          layout.shoreDistance(px, pz) > -1.8
        )
          continue;
        const m = meshes[fish.kind];
        if (m.count >= m.instanceMatrix.count) continue;
        dummy.position.set(px, -fish.depth + 0.025 * Math.sin(a * 3 + fish.phase), pz);
        dummy.scale.setScalar(fish.length);
        dummy.rotation.y = -Math.atan2(Math.cos(a) + dx * alarm, 0.79 * Math.sin(a) - dz * alarm);
        dummy.updateMatrix();
        m.setMatrixAt(m.count++, dummy.matrix);
      }
    }
    for (const m of meshes) {
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
  }
  return animate;
}

export function createCraft(THREE, scene, layout) {
  const root = new THREE.Group();
  root.name = 'Garden transport and pond wildlife';
  scene.add(root);
  const materials = makeMaterials(THREE);
  const shop = workshop(THREE, materials);
  const { bike, front, back, pivot, crankset, treads, foot, pointer } = buildBike(THREE, root, shop.batch);
  const farBike = distantBike(root, shop.batch);
  const { boat, oars, farBoat } = buildBoat(THREE, root, shop.batch);
  shop.release();
  // A moving hull casting into an intermittently refreshed shadow map
  // leaves a sliding silhouette across the seats and oars.
  boat.traverse((object) => {
    object.castShadow = false;
  });
  const fish = buildShoals(THREE, root, layout);
  const blade = new THREE.Vector3();
  const impacts = oars.map((oar) => oar.impact);
  let previous = null,
    wheelAngle = 0,
    pedalAngle = 0,
    steering = 0,
    activity = 0,
    gear = 1;
  function detail(model, distant, player, near, far) {
    const squared = (player.x - model.position.x) ** 2 + (player.z - model.position.z) ** 2;
    model.visible = squared < near * near;
    distant.visible = !model.visible && squared < far * far;
    if (distant.visible) {
      distant.position.copy(model.position);
      distant.quaternion.copy(model.quaternion);
    }
  }
  function update(time, state, camera, compression = 0, deflection = 0) {
    const elapsed = previous === null ? 0 : Math.max(0, time - previous);
    const dt = Math.min(0.12, elapsed);
    previous = time;
    const riding = state.mode === 'bike',
      afloat = state.mode === 'boat';
    const parking = state.bike;
    const speed = riding ? state.speed : 0;
    const heading = parking.yaw + deflection;
    const fx = halfWheelbase * Math.sin(heading),
      fz = -halfWheelbase * Math.cos(heading);
    const frontGround = layout.walkingHeight(parking.x + fx, parking.z + fz);
    const backGround = layout.walkingHeight(parking.x - fx, parking.z - fz);
    steering += ((riding ? state.steer * 0.32 : -0.11) - steering) * (1 - Math.exp(-dt * 10));
    bike.position.set(parking.x, (frontGround + backGround) * 0.5 + 0.012, parking.z);
    bike.rotation.set(
      Math.atan2(frontGround - backGround, 2 * halfWheelbase) - 0.019 * compression,
      -heading,
      riding ? -steering * Math.min(0.36, Math.abs(speed) * 0.07) : 0.082,
      'YXZ',
    );
    detail(bike, farBike, state, 23, 74);
    pivot.rotation.y = -steering + (state.impact?.side || 0) * compression * 0.1;
    wheelAngle = (wheelAngle - (speed * dt) / 0.351) % TAU;
    front.rotation.x = back.rotation.x = wheelAngle;
    if (riding && state.pedaling) pedalAngle = (pedalAngle - (speed * dt) / 0.85) % TAU;
    crankset.rotation.x = pedalAngle;
    for (const pedal of treads) pedal.rotation.x = -pedalAngle;
    foot.rotation.x = riding ? -1.49 : 0;
    pointer.rotation.y = (0.5 - Math.min(1, (Math.abs(speed) * 3.6) / 30)) * Math.PI * 1.46;

    const mooring = state.boat;
    const phase = state.stroke || 0;
    const input = afloat ? state.rowing : 0;
    const response = 1 - Math.exp(-dt * 5);
    if (input) gear += (Math.sign(input) - gear) * response;
    activity += (Math.abs(input) - activity) * response;
    // Only a moored boat rocks independently of the visitor's viewpoint.
    boat.position.set(mooring.x, afloat ? 0 : surfaceHeight(mooring.x, mooring.z, time) * 0.55, mooring.z);
    boat.rotation.set(
      afloat ? 0 : 0.005 * Math.cos(time * 1.26),
      -mooring.yaw,
      afloat ? 0 : 0.009 * Math.sin(time * 1.73) + 0.004 * Math.sin(time * 0.81),
      'YXZ',
    );
    detail(boat, farBoat, state, 32, 128);
    for (const oar of oars) {
      const s = oar.side;
      const park = !afloat || besidePier(mooring, s, layout.docks);
      oar.stowed += ((park ? 1 : 0) - oar.stowed) * (1 - Math.exp(-dt * (park ? 10 : 4.5)));
      // A steering stroke while drifting works one oar forward and the other in reverse.
      const turn = afloat ? state.steer * s : 0;
      const effort = (activity * (gear - turn * 0.36) - (1 - activity) * turn) * (1 - oar.stowed);
      const working = Math.min(1, Math.abs(effort));
      const swing = -effort * 0.37 * Math.cos(phase);
      const gather = 0.29 + oar.stowed * 1.23;
      const dip = 0.104 - oar.stowed * 0.086 + working * (0.094 + 0.175 * Math.sin(phase));
      oar.joint.rotation.set(0, -s * (gather * (1 - working) + swing), -s * dip, 'YXZ');
      oar.shaft.rotation.x = s * (1 - Math.max(0, Math.sin(phase)) * working) * 1.19;
      if (afloat && !park) {
        blade
          .set(1.53 * s, 0, 0)
          .applyQuaternion(oar.joint.quaternion)
          .add(oar.joint.position);
        blade.applyQuaternion(boat.quaternion).add(boat.position);
        bladeRipple(
          oar.impact,
          blade.x,
          blade.y - surfaceHeight(blade.x, blade.z, time),
          blade.z,
          time,
          working,
        );
      } else oar.impact.w = 0;
    }
    fish(time, state, dt, camera);
  }
  function dispose() {
    const resources = new Set(Object.values(materials));
    root.traverse((object) => {
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    root.removeFromParent();
    for (const resource of resources) {
      resource.map?.dispose();
      resource.normalMap?.dispose();
      resource.dispose();
    }
  }
  return { update, dispose, bike, boat, impacts };
}
