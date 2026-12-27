import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowDownWideNarrow,
  Home,
  BookOpen,
  Minus,
  Plus,
  Route,
  Star,
  Search,
  X,
  LocateFixed,
  Scan,
  Focus,
  UserRound,
  FileText,
  Layers3,
  BriefcaseBusiness,
  Mail,
  Palette,
  ChartNoAxesCombined,
  ReceiptText,
  Calculator,
  PanelsTopLeft,
  Code2,
  Armchair,
  Anchor,
  Flower2,
  TreePine,
  Trees,
  Cherry,
  TreePalm,
  Leaf,
  Waves,
  Wind,
  Music2,
  ChevronRight,
  Footprints,
  Bike,
  Sailboat,
  Navigation2,
  MapPin,
  Sprout,
} from 'lucide-react';
import { byId, destinations, distance, docks, entrance, library, stops } from './layout';
import {
  sections,
  category,
  tone,
  colors,
  description,
  searchPlaces,
  directions,
  mapFit,
  routeFit,
  constrain,
  magnify,
  project,
  placePins,
} from './mapView';
import './map.css';

const icons = {
  about: UserRound,
  cv: FileText,
  skills: Layers3,
  experience: BriefcaseBusiness,
  contact: Mail,
  typehue: Palette,
  algosort: ChartNoAxesCombined,
  billdesk: ReceiptText,
  calchub: Calculator,
  'prompt-to-layout': PanelsTopLeft,
  craftedweb: Code2,
  home: Home,
  library: BookOpen,
  falls: Waves,
  court: Sprout,
  balloon: Wind,
  stones: Music2,
  rose: Flower2,
  orchard: Cherry,
  meadow: Flower2,
  birch: Trees,
  wood: Trees,
  glass: Home,
  pine: TreePine,
  lavender: Flower2,
  bamboo: Leaf,
  tropical: TreePalm,
  maple: Trees,
  iris: Flower2,
  dock: Anchor,
  gazebo: Armchair,
};
const iconFor = (p) => icons[p.id] || icons[p.kind] || MapPin;
const styleOf = (p) => ({ '--pin': colors[tone(p)] });
const tabs = { Portfolio: BriefcaseBusiness, Explore: Leaf, Boats: Sailboat, Gazebos: Armchair };
const savedKey = 'garden.savedPlaces';
const points = (ps) => ps.map((p) => p.x.toFixed(2) + ',' + p.z.toFixed(2)).join(' ');
const art = '/garden/garden-map.webp';
const mini = '/garden/garden-mini.webp';
function getSaved() {
  try {
    const ids = JSON.parse(localStorage.getItem(savedKey));
    return Array.isArray(ids) ? ids.filter((id) => destinations.some((p) => p.id === id)) : [];
  } catch {
    return [];
  }
}
function Marker({ hud, size }) {
  return (
    <g
      transform={
        'translate(' + hud.x + ' ' + hud.z + ') rotate(' + (hud.yaw * 180) / Math.PI + ') scale(' + size + ')'
      }
      pointerEvents="none"
    >
      <circle r="18" fill="#246eee" opacity=".18" />
      <circle r="12.4" fill="#2765de" stroke="#fff" strokeWidth="2.3" />
      <path d="M0 -8 L6 6 L0 3.2 L-6 6 Z" fill="#fff" />
    </g>
  );
}
function Parking({ hud, scale }) {
  const bike = hud.mode === 'walk' && distance(hud, hud.bike) > 15;
  const boat = hud.mode !== 'boat';
  return (
    <g pointerEvents="none">
      {[
        [bike, hud.bike, Bike, 'Parked bicycle'],
        [boat, hud.boat, Sailboat, 'Moored boat'],
      ].map(
        ([visible, at, Icon, name]) =>
          visible && (
            <g key={name} transform={'translate(' + at.x + ' ' + at.z + ') scale(' + scale + ')'}>
              <title>{name}</title>
              <circle r="12" fill="#fffdf4" stroke="#294e41" strokeWidth="1.6" />
              <Icon x={-8.5} y={-8.5} width="17" height="17" color="#184939" />
            </g>
          ),
      )}
    </g>
  );
}
// Only the camera, marker and route move between nearby HUD reports.
// Cache the SVG landmarks with a gutter around each 16 m cell.
const NearbyPins = React.memo(function NearbyPins({ x, z, target }) {
  return destinations
    .filter((p) => Math.abs(p.x - x) < 112 && Math.abs(p.z - z) < 96)
    .map((p) => {
      const Icon = iconFor(p),
        big = target === p || p.kind === 'work' || p === library || p.kind === 'dock';
      return (
        <g key={p.id} transform={'translate(' + p.x + ' ' + p.z + ')'}>
          {target === p && <circle r="11" fill="#ffcd6c" />}
          <circle r={big ? 8 : 4.2} strokeWidth="1.4" stroke="white" fill={colors[tone(p)]} />
          {big && <Icon x={-5} y={-5} width="10" height="10" strokeWidth={2.45} color="white" />}
        </g>
      );
    });
});
export function MiniMap({ hud, open }) {
  return (
    <button className="mini" aria-label="Open garden map" onClick={open}>
      <svg viewBox={[hud.x - 92, hud.z - 76, 184, 152].join(' ')} aria-hidden="true">
        <image href={mini} x="-400" y="-300" width="800" height="600" />
        {hud.route && (
          <polyline
            points={points([hud, ...hud.route])}
            stroke="#b14b24"
            fill="none"
            strokeWidth="3.6"
            strokeDasharray="5 2"
          />
        )}
        <NearbyPins x={Math.round(hud.x / 16) * 16} z={Math.round(hud.z / 16) * 16} target={hud.target} />
        <Parking hud={hud} scale={0.68} />
        <Marker hud={hud} size={0.94} />
      </svg>
      <span>N</span>
      <small>
        Map <kbd>M</kbd>
      </small>
    </button>
  );
}
function Compass() {
  return (
    <svg className="map-north" width="54" height="68" viewBox="0 0 54 68" aria-label="North">
      <circle cx="27" cy="40" r="24" fill="#fffdf3" fillOpacity=".92" stroke="#485c40" strokeWidth=".7" />
      <circle cx="27" cy="40" r="20" fill="none" stroke="#ad9461" strokeDasharray="1 3" strokeWidth="2" />
      <path d="M4 40L27 36 50 40 27 44Z" fill="#b9a16c" />
      <path d="M27 16L34 40 27 64 20 40Z" fill="#275243" />
      <path d="M27 16L27 40 34 40ZM27 40V64L20 40Z" fill="#72977a" />
      <circle cx="27" cy="40" r="3.5" fill="#f0ce80" stroke="#395c45" />
      <text
        x="27"
        y="13"
        fontSize="13"
        fontWeight="600"
        textAnchor="middle"
        fill="#173d32"
        stroke="#fffdf3"
        strokeWidth="3"
        paintOrder="stroke"
      >
        N
      </text>
    </svg>
  );
}
function RouteMap({ hud, point, track, places, overview, choose, saved, recenter }) {
  const plan = useRef(null);
  const [[w, h], resize] = useState([850, 600]);
  const [custom, setCamera] = useState(null);
  const [all, showAll] = useState(false);
  const pointer = useRef(new Map()),
    gesture = useRef(null),
    suppress = useRef(false);
  const fit = mapFit(w, h, [hud, point, ...track], overview || all);
  const view = custom || fit;
  const viewRef = useRef(view);
  viewRef.current = view;
  const { x, z, k } = view;
  const worldWidth = w / k,
    worldHeight = h / k;
  const xy = (t) => project(view, w, h, t);
  const pond = xy({ x: 0, z: 0 });
  const whole = mapFit(w, h, [], true);
  const wide = k <= whole.k * 1.02 && Math.abs(x) < 1 && Math.abs(z) < 1;
  const maxZoom = Math.max(7, whole.k * 6);
  const set = (c) => {
    viewRef.current = c;
    setCamera(c);
  };
  const pan = (dx, dy) => {
    const c = viewRef.current;
    set(constrain({ ...c, x: c.x + dx / c.k, z: c.z + dy / c.k }, w, h));
  };
  const zoom = (factor, u, v) => set(magnify(viewRef.current, factor, w, h, u, v));
  const fitAll = () => {
    if (wide) {
      showAll(false);
      setCamera(routeFit(w, h, [hud, point, ...track]));
    } else {
      showAll(true);
      setCamera(null);
    }
  };
  useLayoutEffect(() => {
    const el = plan.current;
    // Enable arrow keys without summoning the keyboard on touch screens.
    el.focus({ preventScroll: true });
    const measure = () => {
      resize([el.clientWidth, el.clientHeight]);
      setCamera(null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    setCamera(null);
    showAll(false);
  }, [point, overview, recenter]);
  useEffect(() => {
    const el = plan.current;
    const wheel = (e) => {
      e.preventDefault();
      const box = el.getBoundingClientRect();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      const next = magnify(
        viewRef.current,
        Math.exp(-Math.max(-300, Math.min(300, delta)) * 0.0019),
        w,
        h,
        e.clientX - box.left,
        e.clientY - box.top,
      );
      viewRef.current = next;
      setCamera(next);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [w, h]);
  const resetGesture = () => {
    const [a, b = a] = pointer.current.values();
    gesture.current = a
      ? {
          u: (a.u + b.u) / 2,
          v: (a.v + b.v) / 2,
          span: Math.hypot(a.u - b.u, a.v - b.v),
          view: viewRef.current,
        }
      : null;
  };
  const local = (e) => {
    const rect = plan.current.getBoundingClientRect();
    return { u: e.clientX - rect.left, v: e.clientY - rect.top };
  };
  const start = (e) => {
    if (e.button !== 0 || e.target.closest('.map-widget')) return;
    if (pointer.current.size === 0) suppress.current = false;
    // Keep the drag alive on the map itself as a pin moves out of view.
    // Capture taps on their original button so native activation still works.
    (e.target.closest('.pin') || plan.current).setPointerCapture(e.pointerId);
    pointer.current.set(e.pointerId, local(e));
    resetGesture();
  };
  const move = (e) => {
    if (!pointer.current.has(e.pointerId)) return;
    pointer.current.set(e.pointerId, local(e));
    const [a, b = a] = pointer.current.values();
    const g = gesture.current;
    const du = (a.u + b.u) / 2 - g.u,
      dv = (a.v + b.v) / 2 - g.v;
    if (!suppress.current && !g.span && Math.hypot(du, dv) < 5) return;
    if (!suppress.current) {
      for (const id of pointer.current.keys()) plan.current.setPointerCapture(id);
      suppress.current = true;
    }
    const cam = g.span ? magnify(g.view, Math.hypot(a.u - b.u, a.v - b.v) / g.span, w, h, g.u, g.v) : g.view;
    set(constrain({ ...cam, x: cam.x - du / cam.k, z: cam.z - dv / cam.k }, w, h));
  };
  const end = (e) => {
    if (pointer.current.delete(e.pointerId)) resetGesture();
  };
  const keys = (e) => {
    const delta = { ArrowLeft: [-55, 0], ArrowRight: [55, 0], ArrowUp: [0, -55], ArrowDown: [0, 55] }[e.key];
    if (delta) pan(...delta);
    else if (['+', '=', '-'].includes(e.key)) zoom(e.key === '-' ? 1 / 1.4 : 1.4);
    else return;
    e.preventDefault();
  };
  const extras = [library, ...(overview ? [] : docks), ...(wide && !overview ? sections.Explore : [])];
  const pins = placePins(view, w, h, hud, point, places, extras);
  const scale =
    [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].filter((n) => n * k <= (w < 600 ? 56 : 82)).pop() || 1;
  const routeColor = hud.mode === 'boat' ? '#173f92' : '#c54b20';
  return (
    <div
      className="atlas-plan"
      aria-label="Interactive garden map"
      role="region"
      tabIndex={0}
      ref={plan}
      onKeyDown={keys}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={(e) => {
        if (!plan.current.hasPointerCapture(e.pointerId)) end(e);
      }}
      onDoubleClick={(e) => {
        if (!e.target.closest('button')) {
          const { u, v } = local(e);
          zoom(1.55, u, v);
        }
      }}
    >
      <picture>
        <source media="(max-width: 1024px), (max-height: 570px)" srcSet="/garden/garden-compact.webp" />
        <img
          draggable="false"
          decoding="async"
          className="map-art"
          alt=""
          src={art}
          style={{
            width: 800 * k,
            height: 600 * k,
            left: pond.x - 400 * k,
            top: pond.y - 300 * k,
            backgroundImage: 'url(' + mini + ')',
          }}
        />
      </picture>
      {k > 1.1 && hud.mode !== 'boat' && (
        <div
          className="map-pond"
          aria-hidden="true"
          style={{ left: pond.x - 6 * k, top: pond.y, fontSize: Math.min(24, k * 8) }}
        >
          <Waves size="1.1em" />
          Garden pond
        </div>
      )}
      <svg
        className="map-trace"
        width={w}
        height={h}
        viewBox={[x - worldWidth / 2, z - worldHeight / 2, worldWidth, worldHeight].join(' ')}
        aria-hidden="true"
      >
        {track.length > 1 && (
          <g fill="none" strokeLinecap="round" strokeLinejoin="round">
            <polyline points={points(track)} stroke="#fff9df" strokeWidth={7 / k} />
            <polyline
              points={points(track)}
              stroke={routeColor}
              strokeWidth={4 / k}
              strokeDasharray={8 / k + ' ' + 6 / k}
            />
          </g>
        )}
        {overview && <Parking hud={hud} scale={0.8 / k} />}
      </svg>
      <svg className="map-trace" width={w} height={h} aria-hidden="true">
        {pins.map((t) =>
          t.x === t.px && t.y === t.py ? null : (
            <g key={t.p.id} stroke={colors[tone(t.p)]}>
              <line x1={t.px} y1={t.py} x2={t.x} y2={t.y} strokeWidth="1.5" />
              <circle cx={t.px} cy={t.py} r="2" fill="white" />
            </g>
          ),
        )}
        {pins.map(
          (t) =>
            t.active &&
            t.label &&
            Math.abs(t.label.y - t.y) > 45 && (
              <line
                key={'label-' + t.p.id}
                x1={t.x}
                y1={t.y}
                x2={t.label.x}
                y2={t.label.y}
                stroke={colors[tone(t.p)]}
                strokeWidth="1.5"
              />
            ),
        )}
        <Marker hud={{ x: xy(hud).x, z: xy(hud).y, yaw: hud.yaw }} size={w < 560 ? 1 : 1.15} />
      </svg>
      {pins.map(({ p, x, y, r, label, active, secondary }) => {
        const Icon = iconFor(p);
        return (
          <button
            key={p.id}
            className={'pin' + (secondary ? ' pin-context' : '')}
            aria-label={p.title}
            aria-pressed={active}
            title={p.title}
            style={{ ...styleOf(p), left: x, top: y, '--d': r * 2 + 'px' }}
            onClick={(e) => {
              if (!suppress.current || e.detail === 0) choose(p);
            }}
          >
            <span>
              <Icon size={Math.round(r * 1.06)} strokeWidth={2.15} />
              {saved.includes(p.id) && <Star className="saved-mark" size={13} />}
            </span>
            {label && (
              <b
                style={{
                  left: 'calc(50% + ' + (label.x - x) + 'px)',
                  top: 'calc(50% + ' + (label.y - y) + 'px)',
                }}
              >
                {p.title}
              </b>
            )}
          </button>
        );
      })}
      <Compass />
      <button
        className="map-widget map-fit"
        onClick={fitAll}
        aria-label={wide ? 'Fit route' : 'Full garden'}
        title={wide ? 'Fit route' : 'Full garden'}
      >
        {wide ? <Focus size={18} /> : <Scan size={18} />}
        <span>{wide ? 'Fit route' : 'Full garden'}</span>
      </button>
      <div className="map-widget mapzoom">
        <button
          title="Center on me"
          aria-label="Center on me"
          onClick={() =>
            set({
              x: hud.x,
              z: hud.z,
              k: Math.min(
                maxZoom,
                Math.max(
                  k,
                  mapFit(w, h, []).k,
                  w / Math.max(12, 800 - 2 * Math.abs(hud.x)),
                  h / Math.max(12, 600 - 2 * Math.abs(hud.z)),
                ),
              ),
            })
          }
        >
          <LocateFixed size={21} />
        </button>
        <button disabled={k >= maxZoom} onClick={() => zoom(1.45)} aria-label="Zoom in" title="Zoom in">
          <Plus size={21} />
        </button>
        <button disabled={k <= whole.k} onClick={() => zoom(1 / 1.45)} aria-label="Zoom out" title="Zoom out">
          <Minus size={21} />
        </button>
      </div>
      <div className="map-key">
        <span>
          <Navigation2 size={14} fill="currentColor" />
        </span>
        You
        {track.length > 1 && (
          <>
            <i style={{ borderColor: routeColor }} />
            Route
          </>
        )}
        <b style={{ width: scale * k }}>{scale} m</b>
      </div>
    </div>
  );
}

function Sprig() {
  return (
    <svg className="map-sprig" width="103" height="55" viewBox="0 0 103 55" aria-hidden="true">
      <g fill="none" stroke="#708458" strokeWidth="1.15" strokeLinecap="round">
        <path d="M3 53Q25 34 83 15M38 32L48 9M64 22L78 31M28 37L49 44M63 22L69 9" />
        <path d="M18 42C31 32 21 20 36 11Q39 34 18 42M40 29Q42 9 59 4Q55 22 40 29" fill="#78966d" />
        <path d="M68 20Q86 3 100 13Q90 21 68 20M44 29Q62 24 74 41Q52 40 44 29" fill="#466d52" />
        <path d="M23 39Q45 36 54 50Q32 49 23 39M54 25Q59 10 70 6Q70 19 54 25" fill="#a9b785" />
        <path
          d="M22 39L32 20M43 24L54 10M58 21L66 11M74 18L93 13M31 42L48 47M54 31L68 38"
          stroke="#d6d6ab"
          strokeWidth=".8"
        />
      </g>
      <g fill="#b97142">
        <circle cx="81" cy="30" r="3.2" />
        <circle cx="76" cy="27" r="2.6" />
        <circle cx="69" cy="7" r="2.5" />
      </g>
    </svg>
  );
}
export default function GuideMap({ hud, selected, select, go, ready, close }) {
  const current = byId[selected] || stops[0];
  const [query, search] = useState('');
  const [recenter, resetView] = useState(0);
  const [saved, save] = useState(getSaved);
  const [favorites, filterSaved] = useState(false);
  const [nearest, sort] = useState(false);
  const list = useRef(null);
  const input = useRef(null);
  const travel = useMemo(() => directions(hud), [hud]);
  const afloat = hud.mode === 'boat',
    flying = hud.altitude != null;
  const tab = category(current);
  const searching = Boolean(query.trim());
  const filtered = searching || favorites;
  const matching = filtered
    ? searchPlaces(query).filter((t) => !favorites || saved.includes(t.id))
    : sections[tab];
  const length = (t) => travel.get(t).meters ?? Infinity;
  const places = nearest ? [...matching].sort((a, b) => length(a) - length(b)) : matching;
  const p = filtered && places.length && (searching || !places.includes(current)) ? places[0] : current;
  const { water, track, here, meters } = travel.get(p);
  const Transport = water ? Sailboat : hud.mode === 'bike' ? Bike : Footprints;
  const pinned = saved.includes(p.id);
  const toggle = () => {
    const ids = pinned ? saved.filter((id) => id !== p.id) : [...saved, p.id];
    save(ids);
    try {
      localStorage.setItem(savedKey, JSON.stringify(ids));
    } catch {
      /* Temporary saves are still available. */
    }
  };
  const choose = (t) => {
    select(t.id);
    resetView((n) => n + 1);
    search('');
    if (!saved.includes(t.id)) filterSaved(false);
  };
  const switchTab = (t) => {
    filterSaved(false);
    choose(t);
  };
  const overview = filtered
    ? matching.some((t) => Math.abs(t.x) > 141 || Math.abs(t.z) > 130)
    : tab === 'Explore' || tab === 'Gazebos';
  const searchShortcut = (e) => {
    if (e.key !== '/' || e.target === input.current || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    input.current.focus();
  };
  useLayoutEffect(() => {
    const el = list.current;
    el.scrollTop = 0;
    if (filtered || nearest) return;
    const item = el.querySelector('[aria-pressed="true"]');
    if (item && item.offsetTop + item.offsetHeight > el.clientHeight)
      el.scrollTop = item.offsetTop - el.clientHeight / 2;
  }, [p, nearest, filtered, query]);
  const option = (Icon, label, onClick, active) => (
    <button aria-label={label} title={label} aria-pressed={active} onClick={onClick}>
      <Icon size={18} />
    </button>
  );
  const saveLabel = pinned ? 'Remove ' + p.title + ' from saved places' : 'Save ' + p.title;
  return (
    <section className="atlas paper" aria-label="Garden map" onKeyDown={searchShortcut}>
      <RouteMap
        point={p}
        places={places}
        choose={choose}
        track={track}
        hud={hud}
        overview={overview}
        saved={saved}
        recenter={recenter}
      />
      <aside>
        <div className="map-panel-top">
          <div className="atlas-head">
            <button onClick={close}>
              <ArrowLeft />
              Back
            </button>
            <button onClick={() => switchTab(library)} aria-pressed={p === library}>
              <BookOpen />
              Library
            </button>
            <button disabled={!ready} onClick={() => go(entrance, 'go')}>
              <Home />
              Return to gate
            </button>
          </div>
          <div className="map-heading">
            <h1>Garden map</h1>
            <Sprig />
          </div>
          <div className="map-filters">
            <div className="map-search">
              <Search size={17} />
              <input
                type="search"
                placeholder="Search the map"
                aria-label="Search places or projects"
                aria-keyshortcuts="/"
                title="Search places or projects (/)"
                ref={input}
                value={query}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && places.length) {
                    e.preventDefault();
                    choose(places[0]);
                    input.current.blur();
                  }
                  if (e.key === 'Escape' && query) {
                    e.preventDefault();
                    search('');
                  }
                }}
              />
              {query && (
                <button
                  aria-label="Clear search"
                  onClick={() => {
                    search('');
                    input.current.focus();
                  }}
                >
                  <X size={16} />
                </button>
              )}
            </div>
            {option(ArrowDownWideNarrow, 'Nearest first', () => sort(!nearest), nearest)}
            {option(Star, 'Saved places', () => filterSaved(!favorites), favorites)}
          </div>
          <div className="map-tabs" role="group" aria-label="Map destinations">
            {Object.entries(tabs).map(([name, Icon]) => (
              <button
                key={name}
                onClick={() => switchTab(sections[name][0])}
                aria-pressed={!filtered && tab === name}
              >
                <Icon size={16} />
                {name}
              </button>
            ))}
          </div>
        </div>
        <div
          className="map-places"
          ref={list}
          aria-label={favorites ? 'Saved places' : searching ? 'Results' : tab}
        >
          {(filtered || nearest) && (
            <div className="map-subheading" aria-live="polite">
              {favorites ? 'Saved places' : searching ? 'Search results' : tab} · {places.length}
              {nearest ? ' · Nearest first' : ''}
            </div>
          )}
          {places.map((t, i) => {
            const Icon = iconFor(t);
            const info = travel.get(t);
            return (
              <React.Fragment key={t.id}>
                {!filtered &&
                  !nearest &&
                  ((tab === 'Portfolio' && (i === 0 || i === 5)) ||
                    (tab === 'Explore' && (i === 0 || i === 5))) && (
                    <div className="map-subheading">
                      {tab === 'Portfolio'
                        ? i
                          ? 'Projects & studio'
                          : 'Profile'
                        : i
                          ? 'Gardens & trails'
                          : 'Things to do'}
                    </div>
                  )}
                <button style={styleOf(t)} aria-pressed={t === p} onClick={() => choose(t)}>
                  <span className="map-icon">
                    <Icon size={17} />
                  </span>
                  <span>{t.title}</span>
                  {saved.includes(t.id) && <Star className="saved-mark" size={13} />}
                  <small>{info.here ? 'Here' : info.meters !== null ? info.meters + ' m' : ''}</small>
                  <ChevronRight size={15} />
                </button>
              </React.Fragment>
            );
          })}
          {!places.length && (
            <div className="map-empty">
              {favorites && !query
                ? 'Use the star beside a destination to save it here.'
                : 'No matching places.'}
              <button onClick={() => switchTab(stops[0])}>Show portfolio</button>
            </div>
          )}
        </div>
        <div className="itinerary">
          <div className="map-place">
            <strong>{p.title}</strong>
            <button aria-label={saveLabel} aria-pressed={pinned} title={saveLabel} onClick={toggle}>
              <Star size={19} />
            </button>
            <span aria-live="polite">
              <Transport size={16} />
              {!ready
                ? 'Preparing…'
                : here
                  ? 'You’re here'
                  : meters === null
                    ? 'Go ashore to follow a path'
                    : meters + ' m ' + (water ? 'by water' : 'by path')}
            </span>
          </div>
          <small>{description(p)}</small>
          <div className="map-travel">
            {(!afloat || water) && (
              <button disabled={!ready} className="pill dark" onClick={() => go(p, 'guide')}>
                <Route size={18} />
                {flying ? 'Land & guide' : 'Guide me'}
              </button>
            )}
            <button className="pill outline" disabled={!ready} onClick={() => go(p, water ? 'cross' : 'go')}>
              {water ? 'Auto row' : afloat || flying ? 'Land & go' : 'Go there'}
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </aside>
    </section>
  );
}
