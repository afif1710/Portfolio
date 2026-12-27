import React, { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Home, MapPin, Minus, Plus, Route } from 'lucide-react';
import {
  byId,
  destinations,
  distance,
  docks,
  entrance,
  gazebos,
  layout,
  route,
  shoreline,
  sights,
  trails,
  launchField,
  stops,
} from './layout';
import { crossing } from './motion';
import { captions, exhibits } from './collection';

const points = (ps) => ps.map((p) => p.x.toFixed(2) + ',' + p.z.toFixed(2)).join(' ');
const ink = {
  trail: '#38627a',
  work: '#a34c2c',
  dock: '#136778',
  garden: '#48673c',
  gazebo: '#855528',
  landmark: '#283f32',
};
const groups = {
  Portfolio: stops,
  'Boat landings': docks,
  Explore: [...trails, ...sights],
  Gazebos: gazebos,
};
const groupOf = (p) => Object.keys(groups).find((k) => groups[k].includes(p));
const numberOf = (p) => (p === entrance ? '⌂' : groups[groupOf(p)].indexOf(p) + 1);

// Fit the active loop, visitor and route together. Size text and targets in
// screen pixels so controls stay usable on small screens and while zooming.
function mapFrame(width, height, tab, hud, point, track, zoom) {
  const overview = zoom < 0 || tab === 'Explore' || tab === 'Gazebos';
  const rx = overview ? 363 : 136,
    rz = overview ? 266 : 134;
  const places = [hud, point, ...track];
  const xs = places.map((p) => p.x),
    zs = places.map((p) => p.z);
  const x0 = Math.min(-rx, ...xs),
    x1 = Math.max(rx, ...xs);
  const z0 = Math.min(-rz, ...zs),
    z1 = Math.max(rz, ...zs);
  const span = Math.max((x1 - x0) / Math.max(100, width - 78), (z1 - z0) / Math.max(100, height - 58));
  const magnify = Math.pow(1.65, Math.max(0, zoom));
  const scale = span / magnify;
  const left = point.x + ((x1 + x0) / 2 - point.x) / magnify - (scale * width) / 2;
  const top = point.z + ((z1 + z0) / 2 - point.z) / magnify - (scale * height) / 2;
  const screen = (p) => [(p.x - left) / scale, (p.z - top) / scale];
  const inside = (p) => {
    const [x, y] = screen(p);
    return x >= 0 && x <= width && y >= 0 && y <= height;
  };
  const compact = Math.min(width, height) < 470;
  const radius = overview && tab === 'Portfolio' && scale > 1.5 ? 6 : compact ? (height < 275 ? 9 : 11) : 13;
  // The gate has a dedicated return button. Give landings and gazebos
  // room for a nearby visitor marker on small maps.
  const waterOrRest = tab === 'Gazebos' || tab === 'Boat landings';
  const pins = (waterOrRest ? groups[tab] : [...groups[tab], entrance]).filter(inside);
  const offsets = new Map();
  if (waterOrRest) {
    // Leave the visitor and the route at their exact coordinates. If a
    // numbered pin would cover the visitor, attach it with a short leader.
    const [mx, my] = screen(hud);
    const gap = radius + 16;
    for (const pin of pins) {
      const [px, py] = screen(pin);
      if (Math.hypot(px - mx, py - my) >= gap) continue;
      const angle = Math.atan2(py - my, px - mx);
      for (const turn of [0, 1, -1, 2, -2, Math.PI]) {
        const x = mx + gap * Math.cos(angle + turn),
          y = my + gap * Math.sin(angle + turn);
        if (x < radius || x > width - radius || y < radius || y > height - radius) continue;
        if (compact && y > height - 55 && (x < 155 || x > width - 104)) continue;
        if (
          pins.some((q) => {
            const [u, v] = screen(q);
            return q !== pin && Math.hypot(x - u, y - v) < 2 * radius + 5;
          })
        )
          continue;
        offsets.set(pin, { dx: x - px, dy: y - py });
        break;
      }
    }
  }
  const location = (p) => {
    const [x, y] = screen(p),
      offset = offsets.get(p);
    return offset ? [x + offset.dx, y + offset.dy] : [x, y];
  };
  const labels = new Map();
  const blocked = [
    [width - 124, height - 82, width, height],
    [width - 105, 0, width, 70],
    [0, height - 58, compact ? 165 : 195, height],
    ...[...pins, hud].map((p) => {
      const [x, y] = location(p);
      return [x - radius - 4, y - radius - 4, x + radius + 4, y + radius + 4];
    }),
  ];
  // Try both sides, then above/below. Give the current stop first choice.
  for (const p of [point, ...pins.filter((t) => t !== point)]) {
    if (!inside(p) || ((width < 460 || radius < 9) && p !== point)) continue;
    const [x, y] = location(p);
    const half = 7 + p.title.length * 3.85,
      gap = half + radius + 8;
    const side = p.x < 0 ? -1 : 1;
    for (const [dx, dy] of [
      [gap * side, 0],
      [-gap * side, 0],
      [0, -32],
      [0, 32],
      [24 * side, -34],
      [-24 * side, -34],
      [0, -51],
    ]) {
      const a = x + dx - half,
        b = y + dy - 12,
        c = x + dx + half,
        d = y + dy + 12;
      if (
        a < 4 ||
        b < 4 ||
        c > width - 4 ||
        d > height - 4 ||
        blocked.some(([l, t, r, bottom]) => a < r && c > l && b < bottom && d > t)
      )
        continue;
      labels.set(p, { dx, dy });
      blocked.push([a, b, c, d]);
      break;
    }
  }
  return {
    viewBox: [left, top, scale * width, scale * height].join(' '),
    scale,
    pins,
    radius,
    labels,
    offsets,
  };
}

const Ground = memo(function Ground() {
  return (
    <g>
      <rect x="-750" y="-600" width="1500" height="1200" fill="#b3c4a2" />
      {Array.from({ length: 7 }, (_, i) => (
        <ellipse key={i} rx={433 - i * 12} ry={336 - i * 12} fill="#e8e5c8" stroke="#c5c8a2" />
      ))}
      {layout.groves.map((g, i) => (
        <g key={i} transform={'translate(' + g.x + ' ' + g.z + ')'} opacity=".7">
          {Array.from({ length: 7 }, (_, k) => (
            <circle
              key={k}
              cx={g.r * 0.66 * Math.sin(5.05 * k)}
              cy={g.r * 0.66 * Math.cos(5.05 * k)}
              r={g.r * (0.35 + 0.11 * Math.sin(k))}
              fill={['#b2c69a', '#92b282', '#7c9b72'][k % 3]}
              stroke="#6a855a"
              strokeWidth=".38"
            />
          ))}
        </g>
      ))}
      {layout.beds.map((g, i) => (
        <ellipse
          key={i}
          cx={g.x}
          cy={g.z}
          rx={g.r * 1.3}
          ry={g.r}
          fill={['#b6ba88', '#d7b18f', '#cebe9d'][i % 3]}
        />
      ))}
      {gazebos.map(({ id, x, z, center }) => (
        <g key={id}>
          <line x1={x} y1={z} x2={center.x} y2={center.z} stroke="#bd9560" strokeWidth="2.4" />
          <circle cx={center.x} cy={center.z} r="4.7" fill="#a47447" stroke="#fff1d8" strokeWidth=".95" />
        </g>
      ))}
      <polygon points={points(shoreline)} fill="#80b6b2" stroke="#4c938f" strokeWidth="2" />
      {[0.92, 0.81, 0.72].map((k) => (
        <polygon
          key={k}
          transform={'scale(' + k + ')'}
          points={points(shoreline)}
          fill="none"
          stroke="#accebf"
          strokeWidth=".7"
        />
      ))}
      {[true, false].map((edge) => (
        <g key={String(edge)} fill="none" stroke={edge ? '#baa476' : '#fffae5'} strokeLinejoin="round">
          {layout.paths.map(({ line, width }, i) => (
            <polyline key={i} points={points(line)} strokeWidth={width + (edge ? 2 : 0)} />
          ))}
        </g>
      ))}
      {trails.map((p) => (
        <polyline
          key={p.id}
          points={points([p.anchor, p.center])}
          fill="none"
          stroke="#fff9df"
          strokeWidth="2.6"
        />
      ))}
      {docks.map((p) => (
        <line key={p.id} x1={p.x} y1={p.z} x2={p.boatX} y2={p.boatZ} stroke="#825940" strokeWidth="3" />
      ))}
    </g>
  );
});
function Marker({ hud, size }) {
  return (
    <g
      transform={
        'translate(' + hud.x + ' ' + hud.z + ') rotate(' + (hud.yaw * 180) / Math.PI + ') scale(' + size + ')'
      }
      pointerEvents="none"
    >
      <circle r="9" fill="#fffce8" stroke="#365a4b" strokeWidth=".9" />
      <path d="M0 -8 L5.5 5 L0 3 L-5.5 5 Z" fill="#143e31" />
    </g>
  );
}
function Parking({ hud, scale }) {
  return (
    <g pointerEvents="none" strokeWidth="1.7" strokeLinecap="round">
      {hud.mode === 'walk' && distance(hud, hud.bike) > 15 && (
        <g
          transform={'translate(' + hud.bike.x + ' ' + hud.bike.z + ') scale(' + scale + ')'}
          stroke="#244632"
          fill="none"
        >
          <title>Parked bicycle</title>
          <circle r="12" fill="#fffbec" />
          <circle cx="-5" cy="2" r="3.6" />
          <circle cx="5" cy="2" r="3.6" />
          <path d="M -5 2 L -2 -3 L 2 2 L 5 -5 M -4 -4 L -1 -4 M 3 -5 L 6 -5" />
        </g>
      )}
      {hud.mode !== 'boat' && (
        <g
          transform={'translate(' + hud.boat.x + ' ' + hud.boat.z + ') scale(' + scale + ')'}
          stroke="#20596c"
        >
          <title>Moored boat</title>
          <circle r="11" fill="#fffbec" />
          <path d="M-7 0H7L4 4H-3Z M0 -6V0 M-4 -3H0" fill="none" />
        </g>
      )}
    </g>
  );
}
export function MiniMap({ hud, open }) {
  return (
    <button className="mini" aria-label="Open garden map" onClick={open}>
      <svg viewBox={[hud.x - 92, hud.z - 76, 184, 152].join(' ')}>
        <Ground />
        {hud.route && (
          <polyline
            points={points([hud, ...hud.route])}
            stroke="#c55121"
            fill="none"
            strokeWidth="3.6"
            strokeDasharray="5 2"
          />
        )}
        {destinations.map((p) => (
          <g key={p.id} transform={'translate(' + p.x + ' ' + p.z + ')'}>
            <circle
              r={hud.target === p ? 10 : p.kind === 'work' ? 8 : 5}
              strokeWidth="1.5"
              stroke="white"
              fill={ink[p.kind]}
            />
            {p.kind === 'work' && (
              <text y="3.4" fontSize="10" fontWeight="600" textAnchor="middle" fill="white">
                {numberOf(p)}
              </text>
            )}
          </g>
        ))}
        <Parking hud={hud} scale={0.74} />
        <Marker hud={hud} size={0.95} />
      </svg>
      <span>N</span>
      <small>
        Map <kbd>M</kbd>
      </small>
    </button>
  );
}
export default function GuideMap({ hud, selected, select, go, ready, close }) {
  const p = byId[selected],
    afloat = hud.mode === 'boat';
  const [zoom, setZoom] = useState(0);
  const tab = groupOf(p) || 'Portfolio';
  const plan = useRef(null),
    list = useRef(null);
  const [size, resize] = useState([800, 600]);
  useLayoutEffect(() => {
    const element = plan.current;
    const measure = () => resize([element.clientWidth, element.clientHeight]);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const item = list.current.querySelector('[aria-pressed="true"]');
    item?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  const boat = afloat && p.kind === 'dock';
  const start = hud.altitude != null ? launchField : hud;
  const track = useMemo(
    () => (boat ? [hud, ...crossing(hud, p)] : afloat ? [] : [start, ...route(start, p)]),
    [hud, p, boat, afloat, start],
  );
  const length = track.reduce((total, t, i) => (i ? total + distance(track[i - 1], t) : total), 0);
  const choose = (t) => {
    select(t.id);
    if (groupOf(t) !== tab) setZoom(0);
  };
  const { viewBox, scale, pins, radius, labels, offsets } = mapFrame(...size, tab, hud, p, track, zoom);
  const atStop = !afloat && (distance(hud, p) < 2 || (hud.near === p && p.kind === 'gazebo'));
  return (
    <section className="atlas paper" aria-label="Garden map">
      <div className="atlas-plan" ref={plan}>
        <svg viewBox={viewBox} aria-label="Select a destination">
          <Ground />
          {track.length > 1 && (
            <polyline
              points={points(track)}
              fill="none"
              stroke="#ac481e"
              strokeWidth={3.5 * scale}
              strokeDasharray={7 * scale + ' ' + 4 * scale}
              strokeLinecap="round"
            />
          )}
          {pins.map((t) => {
            const active = t === p;
            const label = labels.get(t);
            const offset = offsets.get(t);
            return (
              <g
                key={t.id}
                transform={`translate(${t.x} ${t.z}) scale(${scale}) translate(${offset?.dx || 0} ${offset?.dy || 0})`}
                aria-pressed={active}
                onClick={() => choose(t)}
                className="pin"
                role="button"
                aria-label={t.title}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (['Enter', ' '].includes(e.key)) {
                    e.preventDefault();
                    choose(t);
                  }
                }}
              >
                <title>{t.title}</title>
                {offset && <line x2={-offset.dx} y2={-offset.dy} stroke={ink[t.kind]} strokeWidth="1.6" />}
                {label?.dy < -32 && (
                  <line x2={label.dx} y2={label.dy} stroke={ink[t.kind]} strokeWidth="1.5" />
                )}
                <circle r={Math.min(19, radius + 6)} fill="transparent" stroke="none" />
                {active && <circle r={radius + 4} stroke={ink[t.kind]} strokeWidth="2" fill="white" />}
                <circle r={radius} fill={ink[t.kind]} stroke="#fffbe7" strokeWidth={active ? 0 : 1.7} />
                <text
                  y={radius < 9 ? 2.8 : 4}
                  fontSize={radius < 9 ? 8 : 12}
                  fill="white"
                  textAnchor="middle"
                >
                  {numberOf(t)}
                </text>
                {label && (
                  <text x={label.dx} y={label.dy + 4.5} className="pin-label" textAnchor="middle">
                    {t.title}
                  </text>
                )}
              </g>
            );
          })}
          {tab === 'Explore' && <Parking hud={hud} scale={0.85 * scale} />}
          <Marker hud={hud} size={1.18 * scale} />
        </svg>
        <div className="map-key">
          <span>➤</span> You{' '}
          {track.length > 1 && (
            <>
              <i />
              Route
            </>
          )}
        </div>
        <div className="mapzoom">
          <button
            disabled={zoom <= (tab === 'Explore' || tab === 'Gazebos' ? 0 : -1)}
            onClick={() => setZoom(zoom - 1)}
            aria-label="Zoom out"
          >
            <Minus />
          </button>
          <button disabled={zoom >= 3} onClick={() => setZoom(zoom + 1)} aria-label="Zoom in">
            <Plus />
          </button>
        </div>
        <span className="north">
          <Compass /> N
        </span>
      </div>
      <aside>
        <div className="atlas-head">
          <button className="ink-link" onClick={close}>
            <ArrowLeft /> Back
          </button>
          <button className="ink-link" disabled={!ready} onClick={() => go(entrance, 'go')}>
            <Home />
            Return to gate
          </button>
        </div>
        <h1>Garden map</h1>
        <div className="tabs" role="group" aria-label="Map destinations">
          {Object.keys(groups).map((k) => (
            <button key={k} aria-pressed={k === tab} onClick={() => choose(groups[k][0])}>
              {k}
            </button>
          ))}
        </div>
        <div className="list" ref={list} aria-label={tab}>
          {groups[tab].map((place, i) => (
            <button key={place.id} aria-pressed={place === p} onClick={() => choose(place)}>
              <span style={{ background: ink[place.kind] }}>{i + 1}</span>
              {place.title}
              {exhibits[place.id] && <small>{place.id === 'craftedweb' ? 'Studio' : 'Project'}</small>}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
        <div className="itinerary">
          <strong>
            <MapPin size={19} />
            {p.title}
          </strong>
          <small aria-live="polite">
            {(p.caption || captions[p.id]) && (p.caption || captions[p.id]) + ' · '}
            {atStop
              ? 'You’re here'
              : !ready
                ? 'Preparing the garden…'
                : track.length
                  ? Math.round(length) + ' m' + (boat ? ' by water' : ' by path')
                  : 'Go ashore to follow a path'}
          </small>
          <div>
            {(!afloat || boat) && (
              <button disabled={!ready} className="pill dark" onClick={() => go(p, 'guide')}>
                <Route size={17} />
                {hud.altitude != null ? 'Land & guide' : 'Guide me'}
              </button>
            )}
            <button disabled={!ready} className="pill outline" onClick={() => go(p, boat ? 'cross' : 'go')}>
              {boat ? 'Auto row' : afloat || hud.altitude != null ? 'Land & go' : 'Go there'}{' '}
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </aside>
    </section>
  );
}
