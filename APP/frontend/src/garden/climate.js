import * as T from 'three';
import { morning, evening } from './sunlight';
import { snowPrints } from './snow';

const seasons = ['spring', 'summer', 'autumn', 'winter'];
const cycle = ['clear', 'mist', 'rain', 'break'];
const ease = (v) => v * v * (3 - 2 * v);
export const defaultChoice = { light: 'day', weather: 'auto', season: 'summer' };

// The four components are rain, haze, surface moisture and the bow after a shower.
function skyTarget(kind, winter) {
  switch (kind) {
    case 'rain':
      return winter ? [0, 0.33, 0.2, 0] : [1, 0.23, 1, 0];
    case 'mist':
      return [0, 1, 0.26, 0];
    case 'break':
      return [0, 0.08, 0.92, winter ? 0 : 1];
    default:
      return [0, 0, 0, 0];
  }
}
export function createClimate(random = Math.random) {
  const duration = () => 300 + 180 * random();
  let until = duration(),
    step = 0,
    previous,
    previousSky,
    elapsed = 0,
    span = 0,
    seconds = 0;
  const seasonsNow = new T.Vector4(0, 1, 0, 0);
  const weather = new T.Vector4(0, 0, 0, 0);
  // Golden sunlight, snowfall, cloud cover, animation time.
  const sky = new T.Vector4(0, 0, 0, 0);
  const sun = morning.clone().normalize();
  const track = new T.Vector4(),
    response = new T.Vector4(0, 0, 0, 0);
  const bath = new T.Vector4(0, 0, 0, 0);
  const tint = new T.Vector3(1, 1, 1),
    air = new T.Vector3(),
    glow = new T.Vector3();
  const shadowWeight = { value: 1 };
  let prints;
  function releasePrints() {
    prints?.texture.dispose();
    prints = null;
    uniforms.printsMap.value = null;
  }
  const uniforms = {
    printsMap: { value: null },
    printsCentre: { value: new T.Vector2() },
    skyTint: { value: tint },
    airTone: { value: air },
    glowTone: { value: glow },
    shadowWeight,
    bath: { value: bath },
    seasons: { value: seasonsNow },
    weather: { value: weather },
    skyState: { value: sky },
    gardenSun: { value: sun },
    track: { value: track },
    response: { value: response },
  };
  const from = [new T.Vector4(), new T.Vector4(), new T.Vector4()];
  const target = from.map((v) => v.clone());
  const heated = evening.clone().normalize();
  const daylight = morning.clone().normalize();
  const values = [seasonsNow, weather, sky];
  let px = Infinity,
    pz = Infinity;
  return {
    uniforms,
    bath,
    seasons: seasonsNow,
    weather,
    sky,
    sun,
    track,
    response,
    get current() {
      return previousSky;
    },
    get remaining() {
      return until;
    },
    update(choice = defaultChoice, dt, reduced, onChange) {
      const auto = choice.weather === 'auto';
      if (auto && previous && previous.weather !== 'auto') {
        step = 0;
        until = duration();
      }
      if (auto) until -= dt;
      let scheduled = false,
        advance = dt;
      if (auto && until <= 0) {
        advance = -until;
        step = (step + 1) % cycle.length;
        until += duration();
        scheduled = true;
      }
      const kind = auto ? cycle[step] : choice.weather;
      if (
        !previous ||
        previous.season !== choice.season ||
        previous.light !== choice.light ||
        previous.weather !== choice.weather ||
        previousSky !== kind
      ) {
        const winter = choice.season === 'winter';
        target[0].set(0, 0, 0, 0).setComponent(seasons.indexOf(choice.season), 1);
        target[1].fromArray(skyTarget(kind, winter));
        target[2].set(
          choice.light === 'gold' ? 1 : 0,
          winter && kind === 'rain' ? 1 : 0,
          kind === 'rain' ? 0.87 : kind === 'mist' ? 0.61 : kind === 'break' ? 0.16 : 0,
          0,
        );
        values.forEach((v, i) => from[i].copy(v));
        span = !previous || reduced ? 0 : scheduled ? 42 : choice.season !== previous.season ? 2.2 : 1.55;
        elapsed = 0;
        if (kind !== previousSky) onChange?.(kind);
        previous = choice;
        previousSky = kind;
      }
      if (!reduced) seconds += dt;
      const changing = elapsed <= span;
      if (changing) {
        elapsed += advance;
        const u = span === 0 || reduced ? 1 : ease(Math.min(1, elapsed / span));
        values.forEach((v, i) => v.lerpVectors(from[i], target[i], u));
        if (u === 1) elapsed = Infinity;
        sun.lerpVectors(daylight, heated, sky.x).normalize();
        // These values are shared by all pixels and only vary during transitions.
        const low = sky.x,
          cover = sky.z;
        tint.set(
          1 + 0.29 * low - 0.13 * cover,
          1 - 0.093 * low - 0.071 * cover,
          1 - 0.23 * low + 0.04 * cover,
        );
        air.set(0.094 + 0.176 * low, 0.137 - 0.012 * low, 0.161 - 0.063 * low);
        glow.set(0.61 + 0.77 * low, 0.44 + 0.09 * low, 0.24 - 0.05 * low).multiplyScalar(1 - 0.74 * cover);
        shadowWeight.value = T.MathUtils.smoothstep(Math.abs(low - 0.5), 0, 0.42) * (1 - 0.88 * cover);
      }
      sky.w = seconds;
      return changing;
    },
    dispose: releasePrints,
    follow(s, dt, reduced) {
      if (seasonsNow.w > 0.01) {
        if (!prints) {
          prints = snowPrints();
          uniforms.printsMap.value = prints.texture;
          uniforms.printsCentre.value = prints.centre;
        }
        prints.update(s, sky.y);
      } else if (prints) releasePrints();
      const dx = s.x - px,
        dz = s.z - pz;
      const d = Math.sqrt(dx * dx + dz * dz);
      px = s.x;
      pz = s.z;
      if (reduced || s.flight || s.mode === 'boat' || s.seated || d > 2.5) {
        response.set(0, 0, 0, 0);
        track.set(px, pz, px, pz);
        return;
      }
      if (d > 0.0001) {
        const bike = s.mode === 'bike',
          front = bike ? 0.65 : 0.17;
        const ux = dx / d,
          uz = dz / d;
        const speed = Math.min(1, d / Math.max(0.001, dt * 5));
        const len = Math.min(
          (bike ? 1.38 : 0.48) + 1.12 * speed,
          Math.hypot(px - track.z, pz - track.w) + front,
        );
        track.set(px + ux * front, pz + uz * front, px - ux * (len - front), pz - uz * (len - front));
        response.set(ux, uz, bike ? 0.53 : 0.4, Math.min(1, response.w + dt * 10));
      } else response.w = Math.max(0, response.w - 1.45 * dt);
    },
  };
}

export const weatherUniforms =
  'uniform vec4 weather, skyState, seasons; uniform vec3 gardenSun,skyTint,airTone,glowTone; uniform float shadowWeight;\n';
export const contactGLSL = `
  uniform vec4 track, response;
  vec2 brushOffset(vec2 root) {
    vec2 sweep=track.zw-track.xy;
    float t=clamp(dot(root-track.xy,sweep)/max(.001,dot(sweep,sweep)),0.,1.);
    vec2 delta=root-track.xy-sweep*t;
    float width=length(delta);
    vec2 away=delta/max(width,.065);
    return (away+.72*response.xy)*(1.-smoothstep(.04,response.z,width))*response.w*(1.-.83*t*t);
  }
`;
