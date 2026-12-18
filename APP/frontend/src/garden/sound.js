import { clamp, layout, onTerrace, shoreDistance } from './layout';
import clips from './soundClips.json';
import { impactBuffer } from './impact';

const between = (min, max) => min + Math.random() * (max - min);
function panTo(s, x, z) {
  const yaw = s.yaw + s.look;
  const dx = x - s.x,
    dz = z - s.z;
  return (0.72 * (dx * Math.cos(yaw) + dz * Math.sin(yaw))) / Math.max(0.5, Math.hypot(dx, dz));
}

// Distances are metres travelled, not elapsed key presses. The same rules
// apply to keyboard, touch, assisted travel and reduced-motion cameras.
export function movementSounds(play, loop) {
  let x,
    z,
    mode,
    lastImpact,
    foot = 1,
    stride = 0,
    brush = 0;
  let nextBrush = 0,
    lastWood = -1,
    lastCall = 0;
  const wet = [false, false];
  return (s, world, night, now) => {
    const bike = s.mode === 'bike',
      boat = s.mode === 'boat';
    const moved = Math.hypot(s.x - x, s.z - z);
    const speed = Math.abs(s.speed);
    if (bike && s.impact && s.impact !== lastImpact) {
      lastImpact = s.impact;
      if (s.time - lastImpact.time < 0.18) {
        const { material, force, side } = lastImpact;
        const pan = 0.55 * side;
        play('hit-' + material, 0.09 + 0.46 * force, pan, between(0.95, 1.04));
        if (force > 0.28) play('stand', 0.12 * force, pan, between(0.81, 0.93));
      }
    }
    const moving = moved > 0.001 && moved < 1.6 && mode === s.mode && !s.seated && !s.focus;
    if (mode && mode !== s.mode && !boat && mode !== 'boat' && moved < 3 && !s.seated) {
      play('stand', 0.095, bike ? 0.22 : -0.22, bike ? 1 : 0.86);
    }
    if (!moving) {
      stride = 0.48;
      brush = 0;
    }
    x = s.x;
    z = s.z;
    mode = s.mode;

    const bank = clamp(1 - shoreDistance(x, z) / 21, 0, 1);
    loop('shore', bank * bank * (boat ? 0.078 + speed * 0.008 : 0.072), 0.93 + (boat ? speed * 0.038 : 0));
    if (now > lastCall) {
      if (night) {
        play('cricket', 0.079, between(-0.65, 0.65), between(0.83, 1.01));
      } else {
        const perch = world.wildlife.nearbyPerch(x, z);
        const pan = perch ? panTo(s, perch.x, perch.z) : between(-0.58, 0.58);
        const volume = perch ? 0.168 - Math.hypot(x - perch.x, z - perch.z) * 0.002 : 0.086;
        play('bird', volume, pan, between(0.91, 1.04));
      }
      lastCall = now + (night ? between(5, 11) : between(4, 9));
    }

    const roll = bike && moving ? Math.sqrt(speed / 6.45) : 0;
    const path = moving && !boat && (layout.pathDistance(x, z, true) <= 0 || onTerrace(x, z));
    loop('tyres', roll * (path ? 0.052 : 0.036), 0.54 + speed * 0.1);
    loop('gears', roll * (s.pedaling ? 0.041 : 0.077), 0.45 + speed * 0.072);

    // A blade can remain under water across many frames. Play just its entry.
    world.craft.impacts.forEach((impact, i) => {
      const touching = boat && impact.w > 0.035 && s.time - impact.z < 0.13;
      if (touching && !wet[i]) {
        const pan = panTo(s, impact.x, impact.y);
        play('oar', 0.063 + 0.033 * impact.w, pan, between(0.86, 1.02));
        if (now - lastWood > 0.9) {
          play('wood', 0.052, pan * 0.42, between(0.84, 1.06));
          lastWood = now;
        }
      }
      wet[i] = touching;
    });

    if (!moving || boat) return;
    if (!bike) {
      stride += moved;
      if (stride >= 0.77) {
        stride %= 0.77;
        foot *= -1;
        play(path ? 'path' : 'grass', 0.095 + 0.019 * speed, 0.135 * foot, between(0.83, 0.99));
      }
    }
    brush -= moved;
    if (brush > 0 || now < nextBrush) return;
    const ahead = bike ? 0.64 : 0.15;
    const stem = world.flowers.brushAt(
      x + ahead * Math.sin(s.yaw),
      z - ahead * Math.cos(s.yaw),
      bike ? 0.62 : 0.46,
    );
    if (stem) {
      play('brush', 0.089 + 0.009 * speed, panTo(s, stem.x, stem.z), between(0.78, 0.92) + 0.028 * speed);
      brush = between(0.85, 1.44);
      nextBrush = now + between(0.44, 0.6);
    }
  };
}

const beds = ['canopy', 'evening', 'shore', 'tyres', 'gears'];

const preference = 'garden.sound';
export function soundEnabled() {
  try {
    return window.localStorage.getItem(preference) !== 'off';
  } catch {
    return true;
  }
}

export function rememberSound(enabled) {
  try {
    window.localStorage.setItem(preference, enabled ? 'on' : 'off');
  } catch {
    // The in-memory switch still works when storage is blocked.
  }
}

export function ambience(game, unavailable) {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  const ctx = new Context();
  const abort = new AbortController();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const layers = {};
  const impacts = {};
  const previous = {};
  const accents = new Set();
  let details,
    quiet = true,
    loading = false,
    suspension,
    nextUpdate = 0;

  function loop(name, volume, rate = 1) {
    const layer = layers[name];
    if (!layer) return;
    const fade = name === 'tyres' || name === 'gears' ? 0.07 : 0.55;
    if (layer.volume !== volume) {
      layer.gain.gain.setTargetAtTime(volume, ctx.currentTime, fade);
      layer.volume = volume;
    }
    if (layer.rate !== rate) {
      layer.source.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.095);
      layer.rate = rate;
    }
  }
  function daylight() {
    loop('canopy', game.night ? 0 : 0.104);
    loop('evening', game.night ? 0.029 : 0);
  }
  async function load(name) {
    const res = await fetch('/garden/sounds/' + name + '.mp3', { signal: abort.signal });
    if (!res.ok) throw new Error('Audio unavailable');
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    if (abort.signal.aborted) return;
    if (name === 'details') {
      details = buffer;
      return;
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    // Files include 200 ms of wrapped audio on either side of each seam.
    source.loopStart = 0.2;
    source.loopEnd = buffer.duration - 0.2;
    source.connect(gain).connect(master);
    layers[name] = { source, gain };
    source.start(0, between(source.loopStart, source.loopEnd));
    daylight();
  }
  // Some browsers start Web Audio suspended. Resume inside a real user
  // gesture, including touch and keyboard entry, without requiring unmute.
  const gestures = ['pointerup', 'keydown', 'click'];
  function stopListening() {
    for (const event of gestures) window.removeEventListener(event, resume, true);
  }
  function startLayers() {
    if (quiet || abort.signal.aborted || ctx.state !== 'running') return;
    stopListening();
    if (loading) return;
    loading = true;
    Promise.allSettled(['details', ...beds].map(load)).then((results) => {
      if (!abort.signal.aborted && results.every((r) => r.status === 'rejected')) unavailable();
    });
  }
  function resume() {
    if (quiet || abort.signal.aborted) return;
    if (ctx.state === 'running') return startLayers();
    for (const event of gestures) window.addEventListener(event, resume, true);
    ctx.resume().then(startLayers, (error) => {
      if (!abort.signal.aborted && error.name !== 'NotAllowedError') unavailable();
    });
  }
  ctx.onstatechange = startLayers;

  function play(name, volume, pan, rate) {
    let buffer = details,
      offset = 0,
      length;
    if (name.startsWith('hit-')) {
      buffer = impacts[name] ||= impactBuffer(ctx, name.slice(4));
      length = buffer.duration;
    } else {
      if (!details) return;
      const bank = clips[name];
      let index = Math.floor(Math.random() * bank.length);
      if (previous[name] === index) index = (index + 1) % bank.length;
      previous[name] = index;
      [offset, length] = bank[index];
    }
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    gain.gain.value = volume * between(0.9, 1.04);
    source.connect(gain);
    if (ctx.createStereoPanner) {
      const position = ctx.createStereoPanner();
      position.pan.value = pan;
      gain.connect(position).connect(master);
    } else gain.connect(master);
    const voice = { name, source, gain };
    accents.add(voice);
    source.onended = () => accents.delete(voice);
    source.start(0, offset, length);
  }

  const score = movementSounds(play, loop);
  return {
    update(world) {
      if (quiet || ctx.currentTime < nextUpdate) return;
      nextUpdate = ctx.currentTime + 0.045;
      score(game.s, world, game.night, ctx.currentTime);
    },
    sync(paused) {
      clearTimeout(suspension);
      quiet = paused;
      daylight();
      // Do not resume a half-played footstep after a map jump or let an
      // individual call linger over the opposite time of day.
      for (const voice of accents) {
        if (paused || voice.name === (game.night ? 'bird' : 'cricket')) {
          voice.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
          voice.source.stop(ctx.currentTime + 0.14);
          accents.delete(voice);
        }
      }
      master.gain.setTargetAtTime(paused ? 0 : 1, ctx.currentTime, paused ? 0.025 : 0.085);
      if (paused) {
        loop('tyres', 0);
        loop('gears', 0);
        suspension = setTimeout(() => ctx.suspend().catch(() => {}), 165);
      } else resume();
    },
    dispose() {
      quiet = true;
      stopListening();
      ctx.onstatechange = null;
      abort.abort();
      clearTimeout(suspension);
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
      setTimeout(() => ctx.close().catch(() => {}), 75);
    },
  };
}
