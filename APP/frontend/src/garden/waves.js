// Broad wind waves displace the mesh. The shorter, steeper capillary
// ripples live in the surface normal so they cannot alias on the 2 m grid.
// Each row is [amplitude, wave vector x/z, angular frequency, phase].
const swell = [
  [0.016, 0.49, 0.31, 2.32, 0],
  [0.009, -0.32, 0.77, 2.86, 1.7],
  [0.004, 0.8, -0.46, 3.01, 3.4],
];

export function surfaceHeight(x, z, time) {
  let level = 0;
  for (const [h, kx, kz, rate, phase] of swell) level += h * Math.sin(kx * x + kz * z - rate * time + phase);
  return level;
}

// Use identical phases for lily pads, butterflies, ducks and the surface.
export function surfaceGLSL(p, time) {
  return swell
    .map(
      ([h, kx, kz, rate, phase]) =>
        `${h}*sin(dot(${p},vec2(${kx},${kz}))-${rate}*${time}+${phase.toFixed(2)})`,
    )
    .join('+');
}

// A blade pushes water at the catch. Once lifted, its last ripple stays
// in world space and expands while the boat moves away from it.
export function bladeRipple(impact, x, y, z, time, effort) {
  if (y < 0 && effort > 0.05) {
    const previous = time - impact.z < 0.12 ? impact.w : 0;
    impact.set(x, z, time, Math.max(previous, Math.min(1, -y * 12) * effort));
  }
}
