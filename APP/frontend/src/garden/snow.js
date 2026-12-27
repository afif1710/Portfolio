import * as T from 'three';

// A rolling square of snow with four-centimetre texels, allocated only
// in winter. The same texture is sampled by the grass and both path types.
const size = 512,
  scale = 25,
  span = size / scale;
export function snowPrints() {
  const pixels = new Uint8Array(size * size);
  const texture = new T.DataTexture(pixels, size, size, T.RedFormat);
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const centre = new T.Vector2();
  let previous = null,
    mode = null,
    step = 0,
    foot = 1,
    age = 0,
    last = 0;
  function recenter(x, z, reset) {
    const dx = Math.round((x - centre.x) * scale),
      dz = Math.round((z - centre.y) * scale);
    if (reset || Math.max(Math.abs(dx), Math.abs(dz)) >= size) {
      pixels.fill(0);
      centre.set(x, z);
    } else {
      // Move retained rows before clearing the new border. No temporary
      // image or GPU readback is needed when crossing a tile boundary.
      if (dz) {
        pixels.copyWithin(Math.max(0, -dz) * size, Math.max(0, dz) * size);
        pixels.fill(0, dz > 0 ? (size - dz) * size : 0, dz > 0 ? size * size : -dz * size);
      }
      if (dx)
        for (let i = 0; i < size * size; i += size) {
          pixels.copyWithin(i + Math.max(0, -dx), i + Math.max(0, dx), i + size);
          pixels.fill(0, i + (dx > 0 ? size - dx : 0), i + (dx > 0 ? size : -dx));
        }
      centre.x += dx / scale;
      centre.y += dz / scale;
    }
    texture.needsUpdate = true;
  }
  function press(x, z, rx, rz, cos, sin, weight) {
    const u = (x - centre.x) * scale + size / 2 - 0.5,
      v = (z - centre.y) * scale + size / 2 - 0.5;
    const r = Math.ceil(Math.max(rx, rz) * scale);
    for (let i = Math.floor(u) - r; i <= u + r; i++)
      for (let j = Math.floor(v) - r; j <= v + r; j++) {
        const a = ((i - u) * cos - (j - v) * sin) / (scale * rx);
        const b = ((i - u) * sin + (j - v) * cos) / (scale * rz);
        const lift = 1 - a * a - b * b;
        if (lift > 0 && i >= 0 && j >= 0 && i < size && j < size) {
          const index = j * size + i;
          pixels[index] = Math.max(pixels[index], Math.min(1, lift * 1.7) * weight);
        }
      }
  }
  function update(s, snowfall) {
    const moving = s.mode !== 'boat' && !s.flight && !s.focus && !s.seated;
    const dirX = Math.sin(s.yaw),
      dirZ = -Math.cos(s.yaw),
      bike = s.mode === 'bike';
    const x = s.x - (bike ? 0.553 * dirX : 0),
      z = s.z - (bike ? 0.553 * dirZ : 0);
    const dt = Math.min(0.12, Math.max(0, s.time - last));
    last = s.time;
    if (!moving) {
      previous = null;
      return;
    }
    const offset = Math.max(Math.abs(x - centre.x), Math.abs(z - centre.y));
    if (offset > span * 0.23) recenter(x, z, offset >= span * 0.7);
    age += dt * (0.17 + snowfall);
    if (age > 0.85) {
      for (let i = 0; i < pixels.length; i++) if (pixels[i]) pixels[i] = Math.max(0, pixels[i] - 7);
      age = 0;
      texture.needsUpdate = true;
    }
    const dx = x - (previous?.x ?? x),
      dz = z - (previous?.z ?? z);
    const length = Math.hypot(dx, dz);
    const changed = mode !== s.mode;
    mode = s.mode;
    if (!previous || changed || length > 1.5 || Math.abs(s.speed) < 0.04) {
      previous = { x, z };
      step = 0;
      return;
    }
    if (length < 0.023) return;
    const spacing = bike ? 0.027 : 0.63;
    const cos = -dz / length,
      sin = -dx / length;
    let stamped = false;
    while (step <= length) {
      const shift = bike ? 0 : 0.106 * foot;
      const px = x - dx * (1 - step / length) + shift * cos,
        pz = z - dz * (1 - step / length) - shift * sin;
      if (bike) press(px, pz, 0.061, 0.042, cos, sin, foot > 0 ? 221 : 178);
      else {
        press(px, pz, 0.074, 0.108, cos, sin, 206);
        press(px - (dx * 0.144) / length, pz - (dz * 0.144) / length, 0.058, 0.059, cos, sin, 223);
      }
      foot = -foot;
      step += spacing;
      stamped = true;
    }
    step -= length;
    previous.x = x;
    previous.z = z;
    if (stamped) texture.needsUpdate = true;
  }
  return { texture, centre, update };
}

export const snowGLSL = `
uniform sampler2D printsMap;
uniform vec2 printsCentre;
float imprint(vec2 point){
  vec2 uv=(point-printsCentre)/${span.toFixed(2)}+.5;
  float edge=max(abs(uv.x-.5),abs(uv.y-.5));
  return texture2D(printsMap,uv).r*(1.-smoothstep(.40,.49,edge));
}
`;
