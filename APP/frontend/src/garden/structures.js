import { drawDemo } from './demos';
import * as T from 'three';
import { groundSampler } from './meadow';
import { createGazebos } from './gazebos';
import { docks, height, layout, sights, stops } from './layout';
import { captions, exhibits, portrait, skills } from './collection';
import profile from './data/profile.json';
import experience from './data/experiences.json';

// Render the same portfolio facts onto the timber displays visitors pass on the loop.
function letterpress(c, id) {
  c.fillStyle = '#f6efd9';
  c.fillRect(0, 0, 1280, 720);
  c.strokeStyle = '#b79960';
  c.lineWidth = 3;
  c.strokeRect(26, 26, 1228, 668);
  c.textAlign = 'left';
  function line(text, x, y, size, accent = false) {
    c.fillStyle = accent ? '#935339' : '#15392f';
    c.font = accent ? '600 ' + size + 'px "DM Sans",sans-serif' : '500 ' + size + 'px "EB Garamond",Georgia';
    c.fillText(text, x, y, 1195 - x);
  }
  if (id === 'cv') {
    line('CURRICULUM VITAE', 88, 127, 34, true);
    line(profile.name, 84, 260, 100);
    line(profile.headline, 88, 338, 51);
    c.fillStyle = '#b79960';
    c.fillRect(88, 405, 1100, 2);
    line(experience[0].description, 88, 508, 47);
    line(experience[0].company + '    ·    ' + experience[0].period, 88, 588, 38, true);
  } else if (id === 'skills') {
    line('DESIGN & DEVELOPMENT', 88, 127, 34, true);
    skills.forEach((skill, i) => line(skill, i < 5 ? 88 : 530, 238 + (i % 5) * 89, 50));
  } else if (id === 'experience') {
    [experience[1], experience[0], experience[2]].forEach((e, i) => {
      line(e.period + '     ' + e.role, 84, 120 + i * 193, 37, true);
      if (e.company) line(e.company, 84, 203 + i * 193, 63);
    });
  } else if (id === 'contact') {
    line('A POSTCARD FOR', 83, 155, 35, true);
    line(profile.name, 83, 326, 112);
    line(profile.email, 83, 435, 60);
    line('Write a message at this desk', 83, 605, 36, true);
    c.strokeRect(1010, 86, 160, 192);
    line('A', 1046, 223, 105);
  } else if (id === 'about') {
    line('YOUR HOST', 518, 197, 35, true);
    line(profile.name, 518, 338, 98);
    line('Creative Developer', 518, 448, 57);
    line('& Digital Designer', 518, 520, 57);
  } else {
    c.textAlign = 'center';
    c.fillStyle = '#20473a';
    c.font = '500 102px "EB Garamond", Georgia';
    c.fillText(captions[id], 640, 368, 1170);
  }
}

function inscription(width, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = h;
  const c = canvas.getContext('2d');
  c.fillStyle = '#15392f';
  c.fillRect(0, 0, width, h);
  c.strokeStyle = '#dbb574';
  c.fillStyle = '#fff1ce';
  c.lineWidth = 5;
  c.strokeRect(14, 14, width - 28, h - 28);
  c.lineWidth = 2;
  c.strokeRect(25, 25, width - 50, h - 50);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  paint(c, width, h);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshStandardMaterial({ map, roughness: 0.55, emissiveMap: map, emissive: 0x888888 });
}

export function makeStructures(scene, mat, field) {
  const brass = new T.MeshStandardMaterial({ color: 0xc79a54, metalness: 0.71, roughness: 0.32 });
  const iron = new T.MeshStandardMaterial({ color: 0x17352c, metalness: 0.5, roughness: 0.47 });
  const light = new T.MeshStandardMaterial({ color: 0xffeec0, emissive: 0xffd695, emissiveIntensity: 1.35 });
  const lanterns = [];
  light.userData.lantern = true;
  const glass = new T.MeshStandardMaterial({
    color: 0xbcdad6,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    side: T.DoubleSide,
    roughness: 0.12,
  });
  glass.userData.exposed = iron.userData.exposed = true;
  const box = new T.BoxGeometry(),
    post = new T.CylinderGeometry(1, 1, 1, 14);
  const tip = new T.ConeGeometry(1, 1, 10),
    round = new T.SphereGeometry(1, 14, 10);
  const ring = new T.TorusGeometry(1, 0.073, 6, 20);
  const places = [],
    colliders = [],
    displays = [],
    mats = [];
  const { stone, sand, wood } = mat;
  // One draw per shape/material within a structure. Entire structures are culled as the visitor moves.
  function building(x, y, z, angle = 0, range = 100) {
    const root = new T.Group(),
      batches = new Map();
    root.position.set(x, y, z);
    root.rotation.y = -angle;
    scene.add(root);
    places.push({ root, range });
    function shape(geo, m, a, b, c, w, h, d, rz = 0, rx = 0, ry = 0) {
      const id = geo.id + '_' + m.id;
      const batch = batches.get(id) || { geo, m, list: [] };
      const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
      batch.list.push(new T.Matrix4().compose(new T.Vector3(a, b, c), q, new T.Vector3(w, h, d)));
      batches.set(id, batch);
    }
    function sign(material, a, b, c, w, h) {
      const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material);
      mats.push(material);
      mesh.position.set(a, b, c);
      root.add(mesh);
      return mesh;
    }
    function solid(a, c, r, material = 'stone') {
      colliders.push({
        x: x + a * Math.cos(angle) - c * Math.sin(angle),
        z: z + c * Math.cos(angle) + a * Math.sin(angle),
        r,
        material,
      });
    }
    // Local fixture coordinates also place the pool of light and glass glow.
    function lantern(a, b, c, size, reach) {
      lanterns.push({
        x: x + a * Math.cos(angle) - c * Math.sin(angle),
        y: y + b,
        z: z + c * Math.cos(angle) + a * Math.sin(angle),
        size,
        reach,
        range,
      });
    }
    function finish(reflect = false) {
      for (const { geo, m, list } of batches.values()) {
        const mesh = new T.InstancedMesh(geo, m, list.length);
        list.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
        if (reflect) mesh.layers.enable(1);
        mesh.castShadow = m !== glass;
        mesh.receiveShadow = true;
        root.add(mesh);
      }
    }
    return { shape, sign, solid, lantern, finish };
  }
  function gate() {
    const { shape, sign, solid, lantern, finish } = building(0, height(0, 116), 116, 0, 125);
    for (const dir of [-1, 1]) {
      const x = dir * 3.65;
      solid(x, 0, 0.73);
      shape(box, stone, x, 1.97, 0, 1.02, 4.4, 1.04);
      for (const [h, w, depth] of [
        [0.11, 1.31, 0.46],
        [0.41, 1.2, 0.18],
        [0.56, 1.12, 0.1],
        [3.8, 1.1, 0.13],
        [4.1, 1.22, 0.19],
        [4.27, 1.38, 0.14],
      ]) {
        shape(box, sand, x, h, 0, w, depth, w);
      }
      shape(box, iron, x, 4.47, 0, 0.62, 0.26, 0.62);
      lantern(x, 4.89, 0, 0.54, 10);
      lantern(x, 2.8, 0.96, 0.32, 9);
      shape(box, light, x, 4.89, 0, 0.47, 0.61, 0.47);
      for (const i of [-1, 1])
        for (const j of [-1, 1]) shape(box, iron, x + i * 0.25, 4.89, j * 0.25, 0.045, 0.67, 0.045);
      shape(box, iron, x, 5.2, 0, 0.68, 0.075, 0.68);
      shape(tip, iron, x, 5.38, 0, 0.49, 0.34, 0.49);
      shape(round, brass, x, 5.62, 0, 0.077, 0.115, 0.077);
      // Pier-mounted sconces with scrolling brackets.
      shape(box, iron, x, 2.59, 0.58, 0.23, 0.7, 0.13);
      shape(box, brass, x, 2.65, 0.76, 0.057, 0.052, 0.45);
      shape(post, iron, x, 2.56, 0.96, 0.17, 0.065, 0.17);
      shape(post, light, x, 2.8, 0.96, 0.14, 0.43, 0.14);
      for (const side of [-1, 1]) shape(post, iron, x + side * 0.14, 2.78, 1, 0.014, 0.48, 0.014);
      shape(tip, iron, x, 3.1, 0.96, 0.24, 0.21, 0.24);
      // Hinged wrought iron leaves standing open, splayed towards the path.
      for (let i = 0; i <= 16; i++) {
        const t = i / 16,
          u = dir * (3.03 - 0.34 * t),
          v = -t * 3;
        const h = 3.22 - 0.76 * Math.sin(t * Math.PI * 0.75);
        shape(post, iron, u, h / 2 + 0.12, v, 0.025, h, 0.025);
        shape(tip, brass, u, h + 0.18, v, 0.06, 0.2, 0.06);
        if (i % 2 === 1) shape(ring, iron, u, 0.59, v, 0.18, 0.18, 0.18, 0, 0, Math.PI / 2);
        if (i % 4 === 0) solid(u, v, 0.11, 'metal');
      }
      for (const h of [0.24, 0.87, 2.35])
        shape(box, iron, dir * 2.86, h, -1.5, 0.086, 0.085, 3, 0, 0, dir * 0.113);
      for (let i = 0; i < 6; i++) {
        const a = dir * (5.6 + 3 * i);
        shape(box, stone, a, 0.4, 0, 3, 0.99, 0.63);
        shape(box, sand, a, 0.94, 0, 3, 0.14, 0.77);
        shape(box, iron, a, 2.07, 0, 3, 0.05, 0.06);
        for (let j = -1.4; j < 1.5; j += 0.2) {
          shape(post, iron, a + j, 1.64, 0, 0.019, 1.3, 0.019);
          shape(tip, brass, a + j, 2.35, 0, 0.042, 0.15, 0.042);
        }
        for (const j of [-1, 0, 1]) solid(a + j, 0, 0.54);
      }
    }
    for (let i = -24; i <= 24; i++) {
      const x = i * 0.134,
        h = 3.52 + 1.64 * (1 - (x / 3.5) ** 2);
      const a = Math.atan((-3.28 * x) / 12.25);
      shape(box, iron, x, h, 0, 0.2, 0.16, 0.27, a);
      shape(box, brass, x, h + 0.113, 0, 0.208, 0.042, 0.29, a);
      shape(box, iron, x, h - 0.49, 0, 0.19, 0.085, 0.19, a);
      if (i % 3 === 0) shape(ring, iron, x, h - 0.235, 0, 0.19, 0.19, 0.153, a);
      if (i % 3 === 0) shape(tip, brass, x, h + 0.255, 0, 0.041, 0.26, 0.041);
    }
    for (const x of [-1.82, 1.82]) shape(post, brass, x, 4.43, 0, 0.035, 0.61, 0.035);
    shape(box, iron, 0, 3.97, 0.02, 4.93, 1.4, 0.265);
    sign(
      inscription(2048, 576, (c, w) => {
        c.font = '600 63px "DM Sans",sans-serif';
        c.fillStyle = '#f1ce8f';
        c.fillText('W E L C O M E   T O', w / 2, 137);
        for (const side of [-1, 1]) {
          c.fillRect(w / 2 + side * 515 - 115, 136, 230, 4);
        }
        c.fillStyle = '#fff6df';
        c.font = '500 291px "EB Garamond",Georgia,serif';
        c.fillText('Afif’s Garden', w / 2, 358, 1850);
      }),
      0,
      3.97,
      0.157,
      4.9,
      1.377,
    );
    finish();
  }
  gate();
  docks.forEach((d) => {
    const { shape, sign, lantern, finish, solid } = building(d.shoreX, 0, d.shoreZ, d.yaw, 145);
    for (let i = 0; i < 52; i++) {
      const z = -7.9 + i * 0.25;
      shape(box, wood, 0, 0.397 + Math.max(0, z) * 0.089, z, 2.86, 0.135, 0.242, 0, z > 0 ? -0.089 : 0);
    }
    for (const side of [-1, 1]) {
      shape(box, wood, side, 0.25, -2.8, 0.21, 0.24, 10.4);
      for (const z of [-7.68, -4.6, -1.6, 1.4, 4.4]) {
        if (z > 0) solid(1.33 * side, z, 0.13, 'wood');
        const top = 1.02 + Math.max(0, z) * 0.089;
        shape(post, wood, 1.33 * side, top - 2, z, 0.115, 4, 0.115);
        shape(post, iron, 1.33 * side, top, z, 0.13, 0.085, 0.13);
        if (z === -7.68 || (side === 1 && z === 1.4)) {
          const x = 1.33 * side;
          shape(post, light, x, top + 0.18, z, 0.103, 0.28, 0.103);
          for (const dir of [-1, 1]) shape(post, iron, x + dir * 0.101, top + 0.18, z, 0.012, 0.3, 0.012);
          shape(post, iron, x, top + 0.33, z, 0.144, 0.038, 0.144);
          shape(tip, iron, x, top + 0.415, z, 0.144, 0.142, 0.144);
          shape(round, brass, x, top + 0.493, z, 0.023, 0.042, 0.023);
          lantern(x, top + 0.18, z, 0.23, 6.8);
        }
        for (let i = 0; i < 4; i++)
          shape(post, brass, side * 1.33, top - 0.18 - 0.024 * i, z, 0.125, 0.021, 0.125);
      }
    }
    shape(box, iron, -1.39, 1.58, 1.25, 0.1, 1.98, 0.1);
    sign(
      inscription(960, 210, (c) => {
        c.font = '500 112px "EB Garamond",Georgia';
        c.fillText(d.title, 480, 112, 852);
      }),
      -1.39,
      2.36,
      1.31,
      1.72,
      0.376,
    );
    finish(true);
  });
  stops.forEach((p) => {
    const { shape, sign, solid, lantern, finish } = building(
      p.deskX,
      height(p.deskX, p.deskZ),
      p.deskZ,
      p.yaw,
      98,
    );
    const images = exhibits[p.id]?.images || (p.id === 'about' ? [portrait] : []);
    // Open timber gallery with a pitched glass canopy, brass joints and oak worktop.
    shape(box, stone, 0, -0.17, 0, 4.56, 0.54, 2.82);
    for (const side of [-1, 1]) {
      for (const z of [-1.18, 1.18]) {
        solid(2 * side, z, 0.18, 'wood');
        shape(box, wood, 2 * side, 1.54, z, 0.154, 2.98, 0.154);
        shape(box, iron, 2 * side, 0.22, z, 0.24, 0.42, 0.24);
        shape(box, brass, 2 * side, 2.64, z, 0.19, 0.125, 0.19);
        shape(box, wood, 1.67 * side, 2.63, z, 0.106, 0.97, 0.112, -side * 0.78);
      }
      // Small pendant lanterns hang from the front of the timber canopy.
      shape(post, brass, side * 2, 2.8, 1.51, 0.017, 0.3, 0.017);
      shape(tip, iron, side * 2, 2.58, 1.51, 0.17, 0.15, 0.17);
      shape(post, light, side * 2, 2.36, 1.51, 0.11, 0.3, 0.11);
      shape(post, iron, side * 2, 2.2, 1.51, 0.134, 0.04, 0.134);
      lantern(side * 2, 2.36, 1.51, 0.25, 8.1);
      shape(box, wood, 2 * side, 3, 0, 0.18, 0.184, 3.46);
      shape(box, glass, 1.13 * side, 3.29, 0, 2.38, 0.04, 3.42, -side * 0.282);
      for (let i = -3; i <= 3; i++)
        shape(box, iron, 1.13 * side, 3.31, i * 0.55, 2.4, 0.08, 0.078, -side * 0.282);
      shape(box, wood, 1.1 * side, 1.28, -0.12, 0.12, 2.31, 0.12);
    }
    for (const x of [-1.2, -0.6, 0, 0.6, 1.2]) solid(x, 0.18, 0.48, 'wood');
    shape(box, wood, 0, 0.892, 0.2, 3.17, 0.135, 1);
    shape(box, iron, 0, 1.71, 0, 2.58, 1.48, 0.13);
    shape(box, brass, 0, 1.71, 0.067, 2.52, 1.417, 0.009);
    shape(box, iron, 0, 2.68, 0.016, 3.24, 0.41, 0.14);
    sign(
      inscription(1600, 200, (c) => {
        c.font = '500 141px "EB Garamond",Georgia';
        c.fillText(p.title, 800, 112, 1440);
      }),
      0,
      2.68,
      0.09,
      3.19,
      0.399,
    );
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const c = canvas.getContext('2d');
    const map = new T.CanvasTexture(canvas);
    map.anisotropy = 4;
    map.colorSpace = T.SRGBColorSpace;
    const screen = sign(new T.MeshBasicMaterial({ map, toneMapped: false }), 0, 1.71, 0.076, 2.47, 1.39);
    // Avoid uploading a blank high-resolution canvas on the first turn
    // toward each distant desk. Its frame is already visible from the pond.
    screen.visible = false;
    const panel = {
      p,
      images,
      screen,
      index: -1,
      paint(index, demo) {
        panel.demo = demo;
        panel.index = index;
        screen.visible = true;
        if (demo) {
          drawDemo(c, demo);
          map.needsUpdate = true;
          return;
        }
        letterpress(c, p.id);
        map.needsUpdate = true;
        if (!images.length) return;
        const img = new Image();
        img.onload = () => {
          if (index !== panel.index || panel.demo) return;
          const about = p.id === 'about';
          const scale = about
            ? Math.min(379 / img.width, 603 / img.height)
            : Math.min(1280 / img.width, 720 / img.height);
          const w = img.width * scale,
            h = img.height * scale;
          if (!about) {
            c.fillStyle = '#f7f0da';
            c.fillRect(0, 0, 1280, 720);
          }
          c.drawImage(img, about ? 85 : (1280 - w) / 2, (720 - h) / 2, w, h);
          map.needsUpdate = true;
        };
        img.src = images[index];
      },
    };
    displays.push(panel);
    finish();
  });
  for (const s of sights) {
    const a = s.yaw,
      x = s.x + Math.cos(a) * 5,
      z = s.z + Math.sin(a) * 5;
    const { shape, solid, lantern, finish } = building(x, height(x, z), z, a + Math.PI / 2);
    for (const i of [-1, 1]) {
      shape(box, iron, i * 0.81, 0.26, 0, 0.085, 0.59, 0.56);
      shape(box, iron, i * 0.81, 0.54, -0.25, 0.064, 1.08, 0.073);
      solid(i * 0.81, 0, 0.32, 'metal');
    }
    solid(0, 0, 0.38, 'wood');
    for (let i = 0; i < 4; i++) {
      shape(box, wood, 0, 0.5, i * 0.133 - 0.16, 2.13, 0.056, 0.119);
      shape(box, wood, 0, 0.63 + i * 0.121, -0.216, 2.13, 0.101, 0.052);
    }
    if (s.id === 'glass') {
      for (const z of [-4.3, -7, -9.7]) {
        shape(post, iron, 0, 5.13, z, 0.02, 1.65, 0.02);
        shape(tip, iron, 0, 4.16, z, 0.38, 0.36, 0.38);
        shape(round, light, 0, 3.92, z, 0.185, 0.2, 0.185);
        lantern(0, 3.92, z, 0.42, 10);
      }
      for (const side of [-1, 1]) {
        shape(box, glass, side * 5, 2, -7, 0.025, 4, 9);
        shape(box, glass, side * 2.5, 5, -7, 5.47, 0.03, 9, -side * 0.38);
        for (let j = 0; j <= 10; j++) {
          shape(box, iron, side * 5, 2, -2.5 - j * 0.9, 0.084, 4, 0.084);
          shape(box, iron, side * 2.5, 5, -2.5 - j * 0.9, 5.47, 0.086, 0.086, -side * 0.38);
          solid(side * 5, -2.5 - j * 0.9, 0.19, 'metal');
        }
        shape(box, stone, side * 5, 0.22, -7, 0.28, 0.88, 9);
        shape(box, iron, side * 5, 4, -7, 0.14, 0.165, 9);
      }
    }
    finish();
  }
  // Low seed trays at the verge bring a few birds within viewing
  // distance. The rim is also the physical perch used by their routes.
  const feeders = [];
  function seedTray(x, z, angle) {
    if (!layout.isClear(x, z, 0.24)) return;
    const y = height(x, z);
    const { shape, solid, finish } = building(x, y, z, angle, 45);
    solid(0, 0, 0.095, 'wood');
    shape(post, wood, 0, 0.73, 0, 0.039, 1.56, 0.039);
    shape(post, iron, 0, 0.095, 0, 0.064, 0.23, 0.064);
    shape(post, iron, 0, 1.476, 0, 0.067, 0.107, 0.067);
    shape(post, wood, 0, 1.546, 0, 0.172, 0.047, 0.172);
    shape(ring, brass, 0, 1.572, 0, 0.165, 0.165, 0.165, 0, Math.PI / 2);
    shape(post, sand, 0, 1.572, 0, 0.152, 0.008, 0.152);
    for (let i = 0; i < 56; i++) {
      const a = i * 2.39996,
        r = 0.142 * Math.sqrt(i / 56);
      shape(
        round,
        i % 3 === 0 ? wood : sand,
        r * Math.cos(a),
        1.576,
        r * Math.sin(a),
        0.004,
        0.003,
        0.007,
        0,
        0,
        a,
      );
    }
    finish();
    feeders.push({
      x: x - 0.165 * Math.cos(angle),
      y: y + 1.584,
      z: z - 0.165 * Math.sin(angle),
      feeder: true,
      facing: -Math.PI / 2 - angle,
    });
  }
  seedTray(-2.83, 120.55, 0);
  seedTray(2.9, 99.5, Math.PI);
  for (const site of sights.filter((_, i) => i % 2 === 0)) {
    seedTray(site.x - Math.cos(site.yaw) * 2.42, site.z - Math.sin(site.yaw) * 2.42, site.yaw);
  }
  const shelters = createGazebos(scene, mat.maps, colliders, lanterns, groundSampler(field));
  return {
    colliders,
    feeders,
    lanterns,
    displays,
    prepareSigns(gl) {
      const panels = new Set(displays.map(({ screen }) => screen.material));
      for (const material of mats) {
        if (!panels.has(material)) gl.initTexture(material.map);
      }
    },
    update(s) {
      shelters.update(s);
      for (const { root, range } of places)
        root.visible = Math.hypot(root.position.x - s.x, root.position.z - s.z) < range;
      for (const entry of displays) {
        if (Math.hypot(entry.p.deskX - s.x, entry.p.deskZ - s.z) < 40) {
          const idx = s.focus?.id === entry.p.id ? s.slide : 0;
          const demo = s.focus?.id === entry.p.id ? s.demo : null;
          if (entry.index !== idx || entry.demo !== demo) entry.paint(idx, demo);
        }
      }
    },
    dispose() {
      shelters.dispose();
      mats.forEach((m) => m.map.dispose());
    },
  };
}
