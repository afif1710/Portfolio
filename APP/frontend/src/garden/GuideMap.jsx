import React, { memo, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Home, MapPin, Minus, Plus, Route } from 'lucide-react';
import {
  byId,
  destinations,
  distance,
  docks,
  entrance,
  layout,
  route,
  shoreline,
  sights,
  stops,
} from './layout';
import { crossing } from './motion';

const points = (ps) => ps.map((p) => p.x.toFixed(2) + ',' + p.z.toFixed(2)).join(' ');
const ink = { work: '#a34c2c', dock: '#136778', garden: '#48673c', landmark: '#283f32' };
const groups = { Portfolio: stops, 'Boat landings': docks, Gardens: sights };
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
          <circle
            key={p.id}
            cx={p.x}
            cy={p.z}
            r={hud.target === p ? 7 : 4.9}
            strokeWidth="1.5"
            stroke="white"
            fill={ink[p.kind]}
          />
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
  const [zoom, setZoom] = useState(1);
  const [tab, change] = useState(() => Object.keys(groups).find((k) => groups[k].includes(p)) || 'Portfolio');
  const boat = afloat && p.kind === 'dock';
  const track = useMemo(
    () => (boat ? [hud, ...crossing(hud, p)] : afloat ? [] : [hud, ...route(hud, p)]),
    [hud, p, boat, afloat],
  );
  const length = track.reduce((total, t, i) => (i ? total + distance(track[i - 1], t) : total), 0);
  const choose = (t) => {
    select(t.id);
    const group = Object.keys(groups).find((k) => groups[k].includes(t));
    if (group) change(group);
  };
  const scale = 1 / zoom;
  return (
    <section className="atlas paper" aria-label="Garden map">
      <div className="atlas-plan">
        <svg
          viewBox={[
            p.x * (1 - scale) - 384 * scale,
            p.z * (1 - scale) - 278 * scale,
            768 * scale,
            556 * scale,
          ].join(' ')}
        >
          <Ground />
          {track.length > 1 && (
            <polyline
              points={points(track)}
              fill="none"
              stroke="#ac481e"
              strokeWidth="4"
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
          )}
          {destinations.map((t, i) => {
            const active = t === p,
              highlight = active || groups[tab].includes(t);
            return (
              <g
                key={t.id}
                transform={'translate(' + t.x + ' ' + t.z + ') scale(' + Math.max(0.7, scale) + ')'}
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
                <circle
                  r={active ? 19 : highlight ? 13 : 8}
                  fill={ink[t.kind]}
                  stroke="#fffbe7"
                  strokeWidth={active ? 4 : 2}
                />
                {highlight && (
                  <text y="5" fontSize="14" fill="white" textAnchor="middle">
                    {i ? groups[Object.keys(groups).find((k) => groups[k].includes(t))].indexOf(t) + 1 : '⌂'}
                  </text>
                )}
              </g>
            );
          })}
          <Parking hud={hud} scale={0.83 * scale} />
          <Marker hud={hud} size={1.45 * scale} />
        </svg>
        <div className="mapzoom">
          <button onClick={() => setZoom(Math.max(1, zoom - 1))} aria-label="Zoom out">
            <Minus />
          </button>
          <button onClick={() => setZoom(Math.min(4, zoom + 1))} aria-label="Zoom in">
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
        <div className="tabs">
          {Object.keys(groups).map((k) => (
            <button key={k} aria-pressed={k === tab} onClick={() => choose(groups[k][0])}>
              {k}
            </button>
          ))}
        </div>
        <div className="list">
          {groups[tab].map((place, i) => (
            <button key={place.id} aria-pressed={place === p} onClick={() => choose(place)}>
              <span style={{ background: ink[place.kind] }}>{i + 1}</span>
              {place.title}
              <ArrowRight size={16} />
            </button>
          ))}
        </div>
        <div className="itinerary">
          <strong>
            <MapPin size={19} />
            {p.title}
          </strong>
          <small>
            {!ready
              ? 'Preparing the garden…'
              : track.length
                ? Math.round(length) + ' m' + (boat ? ' by water' : ' by path')
                : 'Go ashore to follow a path'}
          </small>
          <div>
            {(!afloat || boat) && (
              <button disabled={!ready} className="pill dark" onClick={() => go(p, 'guide')}>
                <Route size={17} />
                Guide me
              </button>
            )}
            <button disabled={!ready} className="pill outline" onClick={() => go(p, boat ? 'cross' : 'go')}>
              {boat ? 'Auto row' : afloat ? 'Land & go' : 'Go there'} <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </aside>
    </section>
  );
}
