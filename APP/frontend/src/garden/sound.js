// Optional wind and water, mixed quietly and generated locally.
export function ambience(s) {
  if (!window.AudioContext) return;
  const ctx = new AudioContext(),
    out = ctx.createGain();
  out.gain.value = 0.08;
  out.connect(ctx.destination);
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const wind = ctx.createBufferSource(),
    breeze = ctx.createBiquadFilter();
  wind.buffer = buffer;
  wind.loop = true;
  breeze.type = 'lowpass';
  breeze.frequency.value = 510;
  wind.connect(breeze);
  breeze.connect(out);
  wind.start();
  const beat = setInterval(() => {
    const water = s.mode === 'boat',
      now = ctx.currentTime;
    const flow = water ? (1 + Math.sin(s.stroke)) * 0.5 : Math.abs(s.speed) * 0.16;
    breeze.frequency.setTargetAtTime(380 + Math.sin(s.time * 0.92) * 80 + flow * 840, now, 0.26);
    out.gain.setTargetAtTime(0.057 + 0.032 * flow, now, 0.18);
  }, 120);
  return () => {
    clearInterval(beat);
    ctx.close();
  };
}
