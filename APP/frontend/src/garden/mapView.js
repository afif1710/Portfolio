import {
  clamp,
  distance,
  entrance,
  library,
  docks,
  gazebos,
  stops,
  trails,
  sights,
  launchField,
  routesFrom,
  destinations,
} from './layout';
import { crossing } from './motion';
import { captions } from './collection';

export const sections = {
  Portfolio: stops,
  Explore: [...trails, ...sights],
  Boats: docks,
  Gazebos: gazebos,
};
export const category = (p) =>
  ({
    work: 'Portfolio',
    trail: 'Explore',
    garden: 'Explore',
    dock: 'Boats',
    gazebo: 'Gazebos',
    landmark: 'Explore',
  })[p.kind];
export function tone(p) {
  if (p === library) return 'library';
  if (p.kind === 'work') return stops.indexOf(p) < 5 ? 'profile' : 'project';
  return p.kind;
}
export const colors = {
  profile: '#185443',
  project: '#b14e2c',
  library: '#665095',
  trail: '#735196',
  garden: '#43733d',
  dock: '#126895',
  gazebo: '#89532d',
  landmark: '#264334',
};
export function description(p) {
  return (
    captions[p.id] ||
    (p === library ? 'Browse the shelves and read by the garden' : p.caption) ||
    {
      gazebo: 'Stop for a rest in the shade',
      dock: 'Board or leave the rowing boat',
      landmark: 'Return to the garden gate',
      garden: 'Explore the garden paths',
    }[p.kind]
  );
}
const normalize = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const keywords = {
  cv: 'resume download curriculum vitae',
  library: 'books reading',
  contact: 'email postcard',
  home: 'entrance gate',
  skills: 'technology',
  experience: 'education career',
  about: 'profile biography',
  craftedweb: 'studio',
  balloon: 'flight hot air',
  falls: 'waterfall',
};
const index = destinations.map((p) => [
  p,
  normalize(
    [
      p.title,
      category(p),
      keywords[p.id],
      tone(p) === 'project' ? 'projects' : tone(p),
      description(p),
      p.kind === 'dock' ? 'pond boats docks landings' : p.kind === 'gazebo' ? 'seats rest pavilions' : '',
    ].join(' '),
  ),
]);
export function searchPlaces(query) {
  const q = normalize(query),
    terms = q.split(' ');
  return index
    .filter(([, s]) => terms.every((t) => s.includes(t)))
    .map(([p]) => p)
    .sort((a, b) => Number(normalize(b.title).startsWith(q)) - Number(normalize(a.title).startsWith(q)));
}

// The map is paused. Compute the advertised distances once per starting position
// using the same paths and landing approaches as the in-world guide.
export function directions(hud) {
  const from = hud.altitude != null ? launchField : hud;
  const afloat = hud.mode === 'boat';
  const to = !afloat && routesFrom(from);
  return new Map(
    destinations.map((p) => {
      const water = afloat && p.kind === 'dock';
      const track = water ? [hud, ...crossing(hud, p)] : afloat ? [] : [from, ...to(p)];
      const here =
        !afloat && hud.altitude == null && (distance(hud, p) < 2 || (hud.near === p && p.kind === 'gazebo'));
      const meters = here
        ? 0
        : track.length
          ? Math.round(track.reduce((sum, v, i) => (i ? sum + distance(track[i - 1], v) : 0), 0))
          : null;
      return [p, { water, here, meters, track: here ? [] : track }];
    }),
  );
}
export function mapFit(w, h, places, all = false) {
  const xs = places.map((t) => t.x),
    zs = places.map((t) => t.z);
  const x0 = Math.min(all ? -351 : -141, ...xs),
    x1 = Math.max(all ? 351 : 141, ...xs);
  const z0 = Math.min(all ? -254 : -109, ...zs),
    z1 = Math.max(all ? 254 : 133, ...zs);
  const k = Math.max(0.12, Math.min((w - 58) / (x1 - x0), (h - 60) / (z1 - z0)));
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, k };
}
// Leave the route's endpoints clear of the map controls even on a small
// phone. A short walk should zoom further in than a tour of the whole pond.
export function routeFit(w, h, places) {
  const xs = places.map((p) => p.x);
  const zs = places.map((p) => p.z);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2;
  const z = (Math.min(...zs) + Math.max(...zs)) / 2;
  const k = Math.min(
    (w - (w < 620 ? 118 : 172)) / Math.max(32, Math.max(...xs) - Math.min(...xs)),
    (h - (h < 435 ? 104 : 156)) / Math.max(32, Math.max(...zs) - Math.min(...zs)),
  );
  return { x, z, k: constrain({ x, z, k }, w, h).k };
}
export function constrain(camera, w, h) {
  const min = mapFit(w, h, [], true).k;
  const scale = clamp(camera.k, min, Math.max(7, min * 6));
  const limitX = Math.max(0, Math.min(350, 405 - w / (2 * scale)));
  const limitZ = Math.max(0, Math.min(255, 308 - h / (2 * scale)));
  return {
    x: clamp(camera.x, -limitX, limitX),
    z: clamp(camera.z, -limitZ, limitZ),
    k: scale,
  };
}
export function magnify(camera, factor, w, h, x = w / 2, y = h / 2) {
  const k = constrain({ ...camera, k: camera.k * factor }, w, h).k;
  return constrain(
    {
      k,
      x: camera.x + (x - w / 2) * (1 / camera.k - 1 / k),
      z: camera.z + (y - h / 2) * (1 / camera.k - 1 / k),
    },
    w,
    h,
  );
}
export function project(camera, w, h, p) {
  return { x: w / 2 + (p.x - camera.x) * camera.k, y: h / 2 + (p.z - camera.z) * camera.k };
}
// Displace nearby pins with small leaders. Lay out text separately so zooming
// cannot make an inactive label obscure a visitor or a higher priority stop.
export function placePins(camera, w, h, visitor, selected, places, extras) {
  const xy = (p) => project(camera, w, h, p);
  const compact = w < 620 || h < 435;
  const person = xy(visitor);
  const pins = [],
    blocked = [
      [person.x - 17, person.y - 17, person.x + 17, person.y + 17],
      [0, 0, compact ? 52 : 151, compact ? 55 : 70],
      [w - 66, 0, w, 79],
      [w - (compact ? 58 : 76), h - (compact ? 179 : 222), w, h],
      [0, h - (compact ? 45 : 65), compact ? 131 : 261, h],
    ];
  const clear = (x, y, a, b) =>
    x - a >= 2 &&
    x + a <= w - 2 &&
    y - b >= 2 &&
    y + b <= h - 2 &&
    !blocked.some(([l, t, r, d]) => x - a < r && x + a > l && y - b < d && y + b > t);
  const visible = new Set(places);
  for (const p of new Set([selected, ...places, ...extras, entrance])) {
    const active = p === selected,
      secondary = !visible.has(p) && !active;
    const pos = xy(p);
    if (pos.x < -12 || pos.y < -12 || pos.x > w + 12 || pos.y > h + 12) continue;
    const r = active ? (compact ? 15 : 18) : secondary ? (compact ? 9 : 12) : compact ? 12 : 16;
    let x = pos.x,
      y = pos.y;
    if (!clear(x, y, r + 1, r + 1)) {
      let ok = false;
      const away = Math.atan2(y - person.y, x - person.x);
      for (const d of [r + 6, r * 2 + 9, r * 3 + 12, r * 4 + 12]) {
        for (let j = 0; j < 16; j++) {
          const angle = away + ((j % 2 ? -1 : 1) * Math.ceil(j / 2) * Math.PI) / 8;
          const u = pos.x + d * Math.cos(angle),
            v = pos.y + d * Math.sin(angle);
          if (clear(u, v, r + 1, r + 1)) {
            x = u;
            y = v;
            ok = true;
            break;
          }
        }
        if (ok || secondary) break;
      }
      if (!ok && !active) continue;
    }
    blocked.push([x - r - 1, y - r - 1, x + r + 1, y + r + 1]);
    pins.push({ p, x, y, r, active, secondary, px: pos.x, py: pos.y });
  }
  for (const pin of pins) {
    const { x, y, r, p, active, secondary } = pin;
    if (!active && ((secondary && p !== entrance && p !== library) || w < 335 || h < 260)) continue;
    const a = (compact ? 3.3 : 3.95) * p.title.length + (active ? 13 : 3),
      b = active ? 15 : 10;
    const side = x < w / 2 ? -1 : 1;
    const dx = (r + a + 5) * side,
      dy = r + b + 6;
    const opts = active
      ? [
          [0, -dy],
          [0, dy],
          [dx, 0],
          [-dx, 0],
          [0, -dy - 19],
          [side * 15, -dy - 16],
          [-side * 15, -dy - 16],
          [0, dy + 19],
        ]
      : [
          [dx, 0],
          [-dx, 0],
          [0, -dy],
          [0, dy],
        ];
    for (const [u, v] of opts) {
      if (clear(x + u, y + v, a, b)) {
        pin.label = { x: x + u, y: y + v };
        blocked.push([x + u - a - 2, y + v - b - 1, x + u + a + 2, y + v + b + 1]);
        break;
      }
    }
  }
  return pins;
}
