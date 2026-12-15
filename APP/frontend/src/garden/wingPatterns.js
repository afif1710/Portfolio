import * as T from 'three';

// One shared pigment atlas. Each wing is unwrapped from its root (left)
// to its scalloped outer margin (right). Veins fork into the terminal cells.
export function wingPatterns() {
  const canvas = document.createElement('canvas');
  const tile = 256;
  canvas.width = tile * 4;
  canvas.height = tile * 2;
  const c = canvas.getContext('2d');
  let state = 8972;
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) | 0;
    return (state >>> 0) / 4294967296;
  }
  function stroke(colour, width, points) {
    c.strokeStyle = colour;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(...points[0]);
    for (const p of points.slice(1)) {
      if (p.length === 2) c.lineTo(...p);
      else c.bezierCurveTo(...p);
    }
    c.stroke();
  }
  function spot(colour, x, y, w, h, tilt = 0) {
    c.fillStyle = colour;
    c.beginPath();
    c.ellipse(x, y, w, h, tilt, 0, Math.PI * 2);
    c.fill();
  }
  for (let i = 0; i < 3; i++) {
    const ink = ['#211813', '#161422', '#201f20'][i];
    for (let row = 0; row < 2; row++) {
      c.save();
      c.translate(tile * i, tile * row);
      c.beginPath();
      c.rect(0, 0, tile, tile);
      c.clip();
      const fill = c.createLinearGradient(0, 130, 256, 110);
      const colours = [
        ['#5b2615', '#ce470c', '#ff9821', '#ed6017'],
        ['#172a46', '#074d9d', '#38b9f1', '#1b52ae'],
        ['#94752c', '#ffe088', '#fff0b4', '#ffc248'],
      ][i];
      colours.forEach((colour, k) => fill.addColorStop([0, 0.19, 0.61, 1][k], colour));
      c.fillStyle = fill;
      c.fillRect(0, 0, 256, 256);
      // A short closed cell, then longitudinal veins reaching the fringe.
      const width = i === 1 ? 2.4 : 5;
      c.globalAlpha = i === 1 ? 0.6 : 1;
      stroke(ink, width, [
        [0, 6],
        [62, 15, 120, 8, 145, 54],
        [151, 83, 94, 110, 0, 127],
      ]);
      stroke(ink, width, [
        [0, 245],
        [28, 177, 84, 148, 111, 100],
        [118, 86, 132, 91, 146, 66],
      ]);
      for (let k = 0; k < 10; k++) {
        const y = k * 28.5,
          base = k < 4 ? 122 : k < 6 ? 96 : 8;
        stroke(ink, width * (0.68 + rand() * 0.38), [
          [base, k < 4 ? 39 + 9 * k : k < 6 ? 117 : k * 27 - 12],
          [139, y * 0.92 + 4, 201, y + 5, 258, y],
        ]);
      }
      c.globalAlpha = 1;
      stroke(ink, 12, [
        [0, 3],
        [158, 1],
        [255, 13],
      ]);
      stroke(ink, 13, [
        [0, 249],
        [170, 258],
        [255, 233],
      ]);
      c.fillStyle = ink;
      c.beginPath();
      c.moveTo(256, 0);
      c.lineTo(256, 256);
      for (let k = 9; k >= 0; k--) {
        const y = k * 28.5;
        const x = 204 + 9 * Math.sin(k * 0.61 + i) - (row === 0 && k < 4 ? (4 - k) * 13 : 0);
        c.lineTo(x, y + 10);
        c.bezierCurveTo(x + 14, y + 5, x + 14, y - 5, x, y - 9);
      }
      c.closePath();
      c.fill();
      for (let k = 0; k < 9; k++) {
        const y = k * 28.5 + 14;
        const ivory = i === 2 ? '#ffe985' : '#fff5db';
        if (i !== 1 || k < 3) {
          spot(ivory, 243, y, 4.5, 4.1);
          spot(ivory, 248, y + 11, 2, 2);
          spot(i === 2 && row ? '#379ac2' : ivory, 225, y + 1, 6, 6.8, -0.4);
        }
        if (!row && k < 4) spot(i === 1 ? '#b2d1ed' : ivory, 177 + k * 10, y + 1, 12 - k, 6, -0.25);
      }
      if (i === 2) {
        for (const [x, y, h] of [
          [62, 0, 130],
          [103, 0, 76],
          [145, 0, 56],
          [75, 251, -84],
        ]) {
          c.fillStyle = ink;
          c.beginPath();
          c.moveTo(x - 13, y);
          c.quadraticCurveTo(x, y + h * 0.45, x + 20, y + h);
          c.quadraticCurveTo(x + 10, y + h * 0.48, x + 11, y);
          c.fill();
        }
        if (row) {
          spot(ink, 193, 212, 26, 24);
          spot('#e76317', 194, 211, 22, 20);
          spot(ink, 201, 207, 14, 15);
          spot('#379ac2', 204, 202, 8, 7);
        }
      }
      if (i === 1 && row) {
        for (let k = 1; k < 6; k++) {
          const y = k * 38;
          spot('#0d1934', 224, y, 8, 9);
          spot('#985c2d', 225, y, 6, 6);
          spot('#201a2d', 225, y, 4, 4);
          spot('#fcecca', 225, y - 1, 1.5, 1.5);
        }
      }
      c.restore();
    }
  }
  c.save();
  c.translate(768, 0);
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 256, 512);
  // Fine overlapping barbs and a pale rachis texture for the flight feathers.
  c.fillStyle = '#dcd4cb';
  c.fillRect(0, 0, 256, 256);
  for (let k = -30; k < 170; k++)
    for (const sign of [-1, 1]) {
      const y = k * 1.75;
      stroke(rand() > 0.5 ? '#faf8ed99' : '#402c262d', 0.6 + rand(), [
        [128, y],
        [128 + sign * 46, y + 32, 128 + sign * 95, y + 27, 128 + sign * 132, y + 53],
      ]);
    }
  stroke('#fff8e599', 3, [
    [127, 0],
    [129, 255],
  ]);
  stroke('#665a4b66', 2, [
    [125, 0],
    [127, 255],
  ]);
  c.restore();
  // Scale mottling is baked once and filtered by the texture's mip chain.
  const pixels = c.getImageData(0, 0, canvas.width, canvas.height);
  for (let k = 0; k < pixels.data.length; k += 4) {
    const value = 0.82 + rand() * 0.31;
    for (let j = 0; j < 3; j++) pixels.data[k + j] *= value;
  }
  c.putImageData(pixels, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}
