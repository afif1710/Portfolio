// Short, damped resonances excited by the same tyre and fork strike.
// Frequency (Hz), amplitude and decay time (seconds). Metal rings longer.
const modes = {
  wood: [
    [137, 0.31, 0.041],
    [308, 0.22, 0.028],
    [517, 0.16, 0.022],
    [997, 0.09, 0.015],
  ],
  metal: [
    [248, 0.16, 0.073],
    [672, 0.18, 0.109],
    [1119, 0.1, 0.074],
    [1943, 0.065, 0.057],
  ],
  stone: [
    [108, 0.32, 0.025],
    [207, 0.23, 0.02],
    [413, 0.1, 0.019],
    [1390, 0.06, 0.012],
  ],
};

// Render a mono one-shot the first time a surface is struck. No network
// requests or per-frame oscillators, including on a first, early impact.
export function impactBuffer(ctx, material) {
  const rate = 24000;
  const buffer = ctx.createBuffer(1, 0.58 * rate, rate);
  const samples = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const noise = Math.random() * 2 - 1;
    low += (noise - low) * 0.27;
    const thud = 0.4 * Math.sin(2 * Math.PI * (112 - 330 * t) * t) * Math.exp(-36 * t);
    const tread = low * 0.65 * Math.exp(-40 * t) + noise * 0.19 * Math.exp(-128 * t);
    samples[i] = (thud + tread) * Math.min(1, i / 23);
  }
  function ring(hz, level, decay, delay = 0) {
    const start = Math.floor(delay * rate);
    const angle = (2 * Math.PI * hz) / rate;
    const damping = Math.exp(-1 / (decay * rate));
    const a = 2 * damping * Math.cos(angle),
      b = damping * damping;
    let previous = 0,
      value = level * Math.sin(angle);
    for (let i = start; i < samples.length; i++) {
      samples[i] += value;
      const next = a * value - b * previous;
      previous = value;
      value = next;
    }
  }
  for (const mode of modes[material]) ring(...mode);
  // Loose chain and spokes settle just after the main strike.
  for (const delay of [0.021, 0.047, 0.084]) {
    const level = 0.16 * Math.exp(-16 * delay);
    ring(1024, level, 0.009, delay);
    ring(2691, level * 0.62, 0.017, delay);
  }
  return buffer;
}
