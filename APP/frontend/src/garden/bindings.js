import * as T from 'three';
import { collections } from './library';

const cloth = [
  '#1f5c54',
  '#663545',
  '#243d60',
  '#88482c',
  '#533567',
  '#295265',
  '#943939',
  '#435238',
  '#305379',
  '#693f31',
];
const gold = '#f2cd83';
function type(ctx, label, x, y, font, width, ink = gold) {
  ctx.font = font;
  ctx.fillStyle = ink;
  ctx.fillText(label, x, y, width);
}
function line(ctx, points) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}
// Engraved motifs for each collection, in the same proportions on the
// shelf, the carried volume and the title leaf.
function ornament(c, index) {
  c.strokeStyle = gold;
  c.lineWidth = 2.8;
  const circle = (x, y, r) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.stroke();
  };
  circle(0, 0, 50);
  c.lineWidth = 1.3;
  circle(0, 0, 44);
  c.lineWidth = 2.7;
  for (let i = 0; i < 12; i++) {
    c.rotate(Math.PI / 6);
    line(c, [
      [0, -50],
      [0, -56],
    ]);
  }
  const genre = Math.floor(index / 10);
  if (genre === 1) {
    circle(-6, -6, 17);
    circle(-6, -6, 14);
    line(c, [
      [6, 6],
      [24, 24],
      [21, 27],
      [3, 9],
    ]);
  } else if (genre === 2) {
    line(c, [
      [-28, 10],
      [25, 10],
      [15, 21],
      [-15, 21],
      [-28, 10],
    ]);
    line(c, [
      [0, 10],
      [0, -30],
      [-22, 2],
      [0, 2],
    ]);
    line(c, [
      [6, 3],
      [6, -22],
      [21, 3],
      [6, 3],
    ]);
  } else if (genre === 3) {
    c.beginPath();
    c.arc(0, 0, 26, 0.9, 4.82);
    c.quadraticCurveTo(-13, 7, 16, 21);
    c.stroke();
    line(c, [
      [20, -20],
      [20, -6],
      [20, -20],
      [20, -13],
      [13, -13],
      [27, -13],
    ]);
  } else if (genre === 4 || genre === 5) {
    circle(0, 0, 8);
    for (let i = 0; i < 3; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.ellipse(0, 0, 34, 13, 0, 0, Math.PI * 2);
      c.stroke();
    }
  } else if (genre === 6 || genre === 7) {
    line(c, [
      [0, 32],
      [0, -26],
    ]);
    for (let j = 0; j < 3; j++)
      for (const side of [-1, 1]) {
        c.beginPath();
        c.ellipse(side * 10, 16 - j * 16, 12, 4, -side * 0.67, 0, Math.PI * 2);
        c.stroke();
      }
  } else {
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      line(c, [
        [0, -3],
        [-5, -12],
        [0, i % 2 ? -34 : -24],
        [5, -12],
        [0, -3],
      ]);
    }
  }
}
export function canvasMap(w, h, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const c = canvas.getContext('2d');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  paint(c);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
function cover(c, b) {
  c.fillStyle = cloth[(b.index * 3 + b.shelf.index + b.page * 7) % cloth.length];
  c.fillRect(0, 0, 320, 460);
  const shade = c.createLinearGradient(0, 0, 320, 0);
  for (const [stop, color] of [
    [0, '#03080688'],
    [0.029, '#ffffff28'],
    [0.05, '#17070488'],
    [0.063, '#fff3c717'],
    [0.54, '#ffffff09'],
    [1, '#200e0655'],
  ])
    shade.addColorStop(stop, color);
  c.fillStyle = shade;
  c.fillRect(0, 0, 320, 460);
  c.lineWidth = 2.6;
  c.strokeStyle = gold;
  c.strokeRect(24, 17, 281, 426);
  c.lineWidth = 1.1;
  c.strokeRect(30, 23, 269, 414);
  for (let x of [31, 297])
    for (let y of [24, 435]) {
      c.fillStyle = gold;
      c.fillRect(x - 4, y - 4, 9, 9);
    }
  type(c, String(b.number + 1).padStart(2, '0'), 164, 58, 'bold 18px Georgia', 100);
  let size = 39,
    lines;
  do {
    lines = [''];
    c.font = 'bold ' + size + 'px Georgia';
    for (const w of b.title.split(' ')) {
      const full = (lines[lines.length - 1] + ' ' + w).trim();
      if (c.measureText(full).width > 250 && lines[lines.length - 1]) lines.push(w);
      else lines[lines.length - 1] = full;
    }
    if (lines.length * size <= 151) break;
    size -= 2;
  } while (size > 22);
  lines.forEach((t, i) =>
    type(
      c,
      t,
      164,
      166 + (i - (lines.length - 1) / 2) * size * 1.08,
      'bold ' + size + 'px Georgia',
      248,
      '#fff4d8',
    ),
  );
  c.save();
  c.translate(164, 307);
  ornament(c, b.index);
  c.restore();
  type(c, b.author, 164, 395, 'bold 23px Georgia', 251);
}
export function shelfMap(shelf, page) {
  return canvasMap(1600, 920, (c) => {
    for (let i = 0; i < 10; i++) {
      c.save();
      c.translate((i % 5) * 320, Math.floor(i / 5) * 460);
      cover(c, collections[shelf.index][page * 10 + i]);
      c.restore();
    }
  });
}
export function signMap(title, subtitle) {
  return canvasMap(1024, 192, (c) => {
    c.fillStyle = title === 'Children’s library' ? '#1e455d' : '#10352f';
    c.fillRect(0, 0, 1024, 192);
    c.strokeStyle = gold;
    c.lineWidth = 3;
    c.strokeRect(9, 9, 1006, 174);
    c.lineWidth = 1;
    c.strokeRect(17, 17, 990, 158);
    type(c, title, 512, subtitle ? 80 : 100, 'bold 85px Georgia', 896, '#fff0cd');
    if (subtitle) type(c, subtitle.toUpperCase().split('').join(' '), 512, 146, 'bold 25px Georgia', 833);
    for (let x of [49, 975]) {
      c.save();
      c.translate(x, 96);
      c.rotate(Math.PI / 4);
      c.fillStyle = gold;
      c.fillRect(-7, -7, 14, 14);
      c.restore();
    }
  });
}
