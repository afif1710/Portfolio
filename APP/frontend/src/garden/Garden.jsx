import { act, startDemo, demoView } from './demos';
import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import * as Tooltip from '@radix-ui/react-tooltip';
import {
  AlignJustify,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  CircleHelp,
  Compass,
  FileText,
  FolderOpen,
  Footprints,
  Leaf,
  Map as MapIcon,
  Pause,
  Play,
  Sailboat,
  ShipWheel,
  Armchair,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { byId, docks, entrance, heading, chimes,library } from './layout';
import {
  enterLibrary,sitAtDesk,standFromDesk,
  destination,
  balloonRide,
  dragView,
  instrument,
  land,
  launch,
  mount,
  nearby,
  newInputs,
  rest,
  stand,
  setTrip,
  startState,
  stopMotion,note,
  visit,
} from './motion';
import { exhibits } from './collection';
import profile from './data/profile.json';
import portfolioProfile from '../data/profile.json';
import GuideMap, { MiniMap } from './GuideMap';
import Portfolio from './Portfolio';
import { ambience, soundEnabled, rememberSound } from './sound';
import '@fontsource/dm-sans/latin-400.css';
import '@fontsource/dm-sans/latin-600.css';
import '@fontsource/eb-garamond/latin-500.css';
import './garden.css';
import LibraryControls from './LibraryControls';
import BookFinder from './BookFinder';
import { canTake,canSit,displayEdition,findLibraryAction,libraryRoute,shelfStep } from './library';
import './library.css';
import ClimateControls from './ClimateControls';

const Reader = lazy(()=>import(/* webpackChunkName: "garden-reader" */ './Reader'));
const Scene = lazy(() => import(/* webpackChunkName: "garden-scene" */ './Scene'));
const nav = {
  about: 'About',
  projects: 'Projects',
  craftedweb: 'Studio',
  experience: 'Experience',
  contact: 'Contact',
};
const iconFor = { bike: Bike, walk: Footprints, boat: Sailboat };
const pageId = () => {
  const id = window.location.hash.slice(1);
  return nav[id] || exhibits[id] ? id : '';
};
const keys = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'brake',
};
const reset = (game) => {
  Object.assign(game.input, newInputs());
  game.s.dragging = false;
  game.s.panX = game.s.panY = 0;
};
class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.fail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
function Control({ title, onClick, children, ...rest }) {
  return (
    <button type="button" aria-label={title} title={title} className="circle" onClick={onClick} {...rest}>
      {children}
    </button>
  );
}
function ToolHint({ label, description, shortcut, children, ...props }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger aria-label={label} {...props}>
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="garden-tip" side="bottom" sideOffset={8} collisionPadding={12}>
          <strong>
            {label}
            {shortcut && <kbd>{shortcut}</kbd>}
          </strong>
          {description}
          <Tooltip.Arrow width={14} height={7} />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
function Pad({ game }) {
  function hold(key, title, icon) {
    const up = () => {
      game.input[key] = false;
    };
    return (
      <button
        type="button"
        aria-label={title}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          game.input[key] = true;
        }}
        onLostPointerCapture={up}
        onPointerCancel={up}
        onPointerUp={up}
      >
        {icon}
      </button>
    );
  }
  return (
    <div className="pad">
      <div>
        {hold('left', 'Steer left', <ChevronLeft />)}
        {hold('right', 'Steer right', <ChevronRight />)}
      </div>
      <div>
        {hold(
          'back',
          game.s.mode === 'bike' ? 'Slow down' : 'Reverse',
          <ArrowLeft style={{ transform: 'rotate(-90deg)' }} />,
        )}
        {hold('brake', 'Brake', <Pause size={17} />)}
        {hold('forward', 'Move forward', <ChevronsUp />)}
      </div>
    </div>
  );
}
function Instructions({ close }) {
  return (
    <section className="manual paper" aria-label="Garden controls">
      <button className="ink-link" onClick={close}>
        <ArrowLeft /> Back
      </button>
      <h1>Getting around</h1>
      <p>
        Take a bicycle through the gate or walk. Follow a route on the map, or choose a stop and go straight
        there. Choose Explore on the map for the library, waterfall, secret garden, balloon and musical stones.
      </p>
      <dl>
        <dt>W / ↑</dt>
        <dd>Walk, pedal or row forward</dd>
        <dt>S / ↓</dt>
        <dd>Slow the bicycle, walk or row backwards</dd>
        <dt>A D / ← →</dt>
        <dd>Turn left or right</dd>
        <dt>Drag</dt>
        <dd>Look around. Drag sideways to turn on foot.</dd>
        <dt>+ / − or scroll</dt>
        <dd>Adjust cycling or rowing speed</dd>
        <dt>Space</dt>
        <dd>Brake</dd>
        <dt>B</dt>
        <dd>Park or get a bicycle</dd>
        <dt>E</dt>
        <dd>Explore a display, rest or stand up, board or go ashore</dd>
        <dt>[ ]</dt>
        <dd>Browse a shelf. Press E to take a book, carry it and sit at a table. Use ← → or swipe to turn pages.</dd>
        <dt>N</dt>
        <dd>Switch between day and night. Open Weather for all lighting, season and weather options.</dd>
        <dt>M / Esc</dt>
        <dd>Map / pause or return</dd>
      </dl>
      <p>
        On touchscreens, hold the arrows to move and steer. Row up to any of the four timber landings to go
        ashore. Drag to look around during the balloon ride or use the arrow keys. Press E to land early. Walk
        or ride across the brass leaves by the pond with sound on to play the stones.
      </p>
      <button className="pill dark" onClick={close}>
        Got it <ArrowRight />
      </button>
    </section>
  );
}
function newGame() {
  return {
    marker: React.createRef(),
    demoControls: React.createRef(),
    s: startState(),
    input: newInputs(),
    intro: true,
    active: false,
    names: true,
    reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    clear: () => true,
  };
}
export default function Garden() {
  const [game] = useState(newGame),
    s = game.s;
  const [hud, report] = useState(() => instrument(s));
  const [page, showPage] = useState(pageId),
    [panel, showPanel] = useState('');
  const [started, start] = useState(false),
    [pending, queueEntry] = useState(''),
    [ready, setReady] = useState(false),
    [failed, setFailed] = useState(false);
  const [sound, setSound] = useState(soundEnabled),
    [choice, setChoice] = useState({ light: 'day', weather: 'auto', season: 'summer' }),
    [sky, setSky] = useState('clear'),
    [adjusting, adjust] = useState(false),
    [names, showNames] = useState(true);
  const [selection, select] = useState('about');
  const [slide, changeSlide] = useState(0),
    [hidden, hide] = useState(document.hidden);
  const sceneRef = useRef(null),
    trigger = useRef(null),
    pointer = useRef(null);
  const night = choice.light === 'night';
  const toggleNight = () =>
    setChoice((prev) => ({ ...prev, light: prev.light === 'night' ? 'day' : 'night' }));
  const focus = s.focus;
  const stopped = Boolean(page || panel || hidden);
  const walking = hud.mode === 'walk',
    afloat = hud.mode === 'boat';
  const Mode = iconFor[hud.mode];
  const toggleAudio = () => {
    rememberSound(!sound);
    setSound(!sound);
  };
  const perform=(verb,item)=>{
    const info=findLibraryAction(s);
    const at=library.local(s.x,s.z);
    const book=item||info?.book;
    if(verb==='find'){menu('books');return;}
    if(item?.shelf&&!s.volume)displayEdition(s,item);
    if(verb==='browse'&&info?.near)return perform('aim',info.near);
    if(verb==='walk'&&!s.inspect){
      stopMotion(s);
      s.trip=null;
      s.libraryWalk=libraryRoute(s,item,game.clear);
      if(!s.libraryWalk)note(s,'Step into the aisle to follow a route');
    }else if(verb==='stop'){stopMotion(s);}
    else if(verb==='aim'&&book){
      const point=library.world(book.x,book.z);
      stopMotion(s);
      s.yaw=heading(s,point);
      s.pitch=.077+Math.atan2(book.y-1.82,Math.hypot(book.x-at.x,book.z-at.z));
    }else if(verb==='enter')enterLibrary(s);
    else if(verb==='take'&&book&&canTake(at,book)&&!s.volume){
      stopMotion(s);s.trip=null;s.volume=book;s.inspect=true;
    }else if(verb==='stand')standFromDesk(s);
    else if(verb==='return'){standFromDesk(s);s.volume=null;s.inspect=false;}
    else if(verb==='inspect'||verb==='guide'){stopMotion(s);s.inspect=true;}
    else if(verb==='carry')s.inspect=false;
    else if(verb==='sit'&&s.volume){
      const seat=item||info?.seat;
      if(seat&&canSit(at,seat))sitAtDesk(s,seat);
    }else return;
    reset(game);report(instrument(s));sceneRef.current?.focus();
  };
  const interact = () => {
    const lib=findLibraryAction(s);
    if(s.reading)return perform('stand');
    if(s.inspect)return perform('carry');
    if(lib)return perform(lib.action);
    const p = nearby(s);
    if (!p) return;
    if (p.kind === 'trail') {
      balloonRide(s, game.reduced);
      sceneRef.current?.focus();
    } else if (p.kind === 'gazebo') {
      if (s.seated) stand(s);
      else rest(s, p);
      sceneRef.current?.focus();
    } else if (p.kind === 'dock') {
      if (s.mode === 'boat') land(s, p);
      else launch(s, p);
    } else {
      stopMotion(s);
      s.trip = null;
      s.focus = p;
      s.slide = 0;
      changeSlide(0);
      s.yaw = p.yaw;
      s.x = p.x;
      s.z = p.z;
      if (s.mode === 'bike') s.bike = { x: p.x, z: p.z, yaw: p.yaw };
    }
    reset(game);
    report(instrument(s));
  };
  const showDemo = (demo) => {
    s.demo = demo;
    report(instrument(s));
  };
  const demoAction = (index) => showDemo(act(s.demo, index));
  const leave = () => {
    s.demo = null;
    s.focus = null;
    reset(game);
    report(instrument(s));
  };
  const park = () => {
    mount(s, game.clear);
    report(instrument(s));
  };
  const change = (n) => {
    const count = exhibits[s.focus.id]?.images.length || 1;
    s.slide = (s.slide + n + count) % count;
    changeSlide(s.slide);
  };
  const enter = useCallback(
    (mode) => {
      if (!ready) {
        queueEntry(mode);
        return;
      }
      queueEntry('');
      visit(s, entrance, mode);
      start(true);
      report(instrument(s));
      reset(game);
      sceneRef.current?.focus();
    },
    [ready, game, s],
  );
  // The gate is usable while the GPU prepares the scene. A second choice
  // supersedes the first. Never pull a reader out of a page or map.
  useEffect(() => {
    if (!pending) return;
    if (page || panel || failed || started) queueEntry('');
    else if (ready && !hidden) enter(pending);
  }, [pending, page, panel, failed, started, ready, hidden, enter]);
  function menu(id) {
    reset(game);
    showPanel(panel === id ? '' : id);
    if (id === 'map')
      select(
        s.trip?.point.id || (hud.library&&library.id) ||
          (s.mode === 'boat' ? docks.find((d) => d.id !== s.lastDock).id : nearby(s)?.id || 'about'),
      );
  }
  function go(p, action) {
    if (!ready) return;
    if (s.focus) leave();
    if(s.reading)standFromDesk(s);
    s.volume=null;s.inspect=false;
    if (action === 'go') destination(s, p);
    else {
      if (!started) visit(s, entrance, 'bike');
      stopMotion(s);
      setTrip(s, p);
      s.auto = action === 'cross';
      if (s.mode !== 'boat' && s.trip.line.length > 1) {
        const next = s.trip.line.find((t) => Math.hypot(t.x - s.x, t.z - s.z) > 3);
        if (next) s.yaw = heading(s, next);
      }
    }
    start(true);
    showPanel('');
    reset(game);
    report(instrument(s));
    sceneRef.current?.focus();
  }
  Object.assign(game, {
    active: started && !stopped && !adjusting,
    choice,
    onSky: setSky,
    intro: !started,
    names,
    night,
    report,
    ready: () => setReady(true),
    failed: () => setFailed(true),
  });
  const back = () => {
    if (page) {
      if (window.history.state?.garden) window.history.back();
      else window.location.hash = 'home';
    } else if (panel) showPanel('');
    else if(s.reading)perform('stand');
    else if(s.libraryWalk)perform('stop');
    else if(s.inspect)perform('carry');
    else if(s.volume)perform('return');
    else if (s.demo) showDemo(null);
    else if (focus) leave();
    else if (s.seated || s.flight) interact();
    else if (started) menu('pause');
    else if (pending) queueEntry('');
  };
  trigger.current = (e, down) => {
    if (e.defaultPrevented || e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.code === 'Escape' && down && !e.repeat) {
      back();
      return;
    }
    if (page || failed || !ready || adjusting || panel==='books' || e.target.matches?.('input,select')) return;
    if (!e.repeat && down && e.code === 'KeyM') {
      menu('map');
      return;
    }
    if (!e.repeat && down && e.key === '?') {
      menu('help');
      return;
    }
    if (stopped) return;
    if (!e.repeat && down && e.code === 'KeyN') {
      toggleNight();
      return;
    }
    if (!started) {
      if (down && keys[e.code] && e.code !== 'Space') {
        e.preventDefault();
        enter('walk');
        game.input[keys[e.code]] = true;
      }
      return;
    }
    if (focus) {
      if (down && e.code === 'KeyE') leave();
      if (s.demo) {
        if (down && !e.repeat && ['ArrowLeft', 'ArrowRight'].includes(e.code)) {
          e.preventDefault();
          demoAction(e.code === 'ArrowRight' ? 1 : 0);
        }
        return;
      }
      if (down && e.code === 'ArrowRight') change(1);
      if (down && e.code === 'ArrowLeft') change(-1);
      return;
    }
    if(s.reading){
      if(down&&!e.repeat&&e.code==='KeyE')perform('stand');
      return;
    }
    if(s.libraryWalk&&down&&!e.repeat&&e.code==='KeyE')return perform('stop');
    if(s.inspect&&down&&keys[e.code])perform('carry');
    if(down&&!e.repeat&&(e.code==='BracketLeft'||e.code==='BracketRight')){
      const current=findLibraryAction(s)?.book;
      if(current)perform('aim',shelfStep(current,e.code==='BracketLeft'?-1:1));
    }
    if (keys[e.code]) {
      if (
        e.code === 'Space' &&
        e.target.matches('button,a') &&
        e.target.matches(':focus-visible') &&
        !s.speed
      )
        return;
      e.preventDefault();
      game.input[keys[e.code]] = down;
      return;
    }
    if (down) {
      if (['Equal', 'NumpadAdd'].includes(e.code)) game.input.pace++;
      if (['Minus', 'NumpadSubtract'].includes(e.code)) game.input.pace--;
      if (!e.repeat && e.code === 'KeyE') interact();
      if (!e.repeat && e.code === 'KeyB') park();
    }
  };
  useEffect(() => {
    const key = (e) => trigger.current(e, e.type === 'keydown');
    const hash = () => {
      reset(game);
      showPage(pageId());
      showPanel('');
    };
    const blur = () => {
      reset(game);
      pointer.current = null;
      stopMotion(s);
    };
    const visible = () => {
      blur();
      hide(document.hidden);
    };
    window.addEventListener('keydown', key);
    window.addEventListener('keyup', key);
    window.addEventListener('hashchange', hash);
    window.addEventListener('popstate', hash);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('keyup', key);
      window.removeEventListener('hashchange', hash);
      window.removeEventListener('popstate', hash);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [game, s]);
  // An early tap can unlock the audio context. Keep downloads and decoding
  // out of the entrance's loading path until the first frames are ready.
  const audioRequested = sound && (ready || !!pending) && !failed;
  useEffect(() => {
    if (!audioRequested) return;
    const unavailable = () => setSound(false);
    try {
      game.audio = ambience(game, unavailable);
      if (!game.audio) unavailable();
    } catch {
      unavailable();
    }
    return () => {
      game.audio?.dispose();
      game.audio = null;
    };
  }, [game, audioRequested]);
  useEffect(() => {
    if (ready) game.audio?.sync(stopped || failed);
  }, [game, sound, ready, stopped, failed, night]);
  const open = (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const id = a.hash.slice(1);
    if (id === 'home') {
      showPage('');
      showPanel('');
      if (ready) go(entrance, 'go');
    }
    if (a.hash !== window.location.hash) window.history.pushState({ garden: true }, '', a.hash);
    reset(game);
    showPage(pageId());
    showPanel('');
  };
  const down = (e) => {
    if (!ready || stopped || adjusting || pointer.current) return;
    pointer.current = { x: e.clientX, y: e.clientY, id: e.pointerId, travel: 0 };
    e.currentTarget.setPointerCapture(e.pointerId);
    s.dragging = true;
  };
  const drag = (e) => {
    const pos = pointer.current;
    if (!pos || pos.id !== e.pointerId || !s.dragging) return;
    const dx = e.clientX - pos.x,
      dy = e.clientY - pos.y;
    pos.x = e.clientX;
    pos.y = e.clientY;
    pos.travel += Math.abs(dx) + Math.abs(dy);
    if (!started || focus) return;
    dragView(s, dx, dy, game.reduced);
  };
  const release = (e) => {
    if (pointer.current?.id !== e.pointerId) return;
    const click = pointer.current.travel < 7;
    pointer.current = null;
    s.dragging = false;
    if (!click || e.type !== 'pointerup' || stopped) return;
    const hit = game.pick?.(e.clientX, e.clientY);
    if (!started) {
      if (hit === 'bike') enter('bike');
      return;
    }
    if (focus) {
      if (s.demo) {
        if (hit === 0 || hit === 1) demoAction(hit);
        return;
      }
      if (hit === focus.id && exhibits[focus.id]) change(1);
      return;
    }
    if (s.seated || s.flight || s.reading) return;
    if(s.inspect)return perform('carry');
    if(hit?.book)return perform(canTake(library.local(s.x,s.z),hit.book)?'take':'walk',hit.book);
    if(hit?.seat)return perform('sit',hit.seat);
    if (hit === 'bike') {
      park();
      return;
    }
    const near = nearby(s);
    if (near && (hit === near.id || (hit === 'boat' && near.kind === 'dock'))) interact();
  };
  const status = hud.near,
    flying = hud.altitude != null;
  const linkBar = Object.entries(nav).map(([id, name]) => (
    <a key={id} href={'#' + id}>
      {name}
    </a>
  ));
  const panelOpen = !!panel || !!page;
  useEffect(() => {
    if (adjusting) {
      reset(game);
      pointer.current = null;
      if (panelOpen || focus || failed) adjust(false);
    }
  }, [adjusting, game, focus, failed, panelOpen]);
  const work = exhibits[focus?.id];
  const demo = s.demo && demoView(s.demo);
  const startText = walking ? 'Get bicycle' : 'Park bicycle';
  return (
    <main
      className="garden"
      onClick={open}
      style={{ backgroundImage: 'url(/garden/entrance.jpg?v=groves-5)' }}
    >
      {!failed && (
        <div
          className={'world ' + (ready ? 'visible' : '')}
          ref={sceneRef}
          tabIndex={-1}
          role="region"
          aria-label="Explore the garden"
          onPointerDown={down}
          onPointerMove={drag}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
          onWheel={(e) => {
            if (game.active && !focus&&!s.reading) game.input.pace -= Math.sign(e.deltaY);
          }}
        >
          <Boundary fail={game.failed}>
            <Suspense fallback={null}>
              <Scene game={game} paused={ready && stopped} />
            </Suspense>
          </Boundary>
        </div>
      )}
      {!page && !focus && !panel && !failed && !s.reading && (
        <header className={`top${night ? ' night' : ''}${started ? '' : ' at-gate'}`}>
          <a href="#home" className="identity" aria-label="Afif Bin Akram, return to entrance">
            <span className="crest">
              <Leaf size={24} strokeWidth={1.4} />
            </span>
            <span>
              Afif Bin Akram<small>Creative Developer &amp; Digital Designer</small>
            </span>
          </a>
          <nav>{linkBar}</nav>
          <div className="tools">
            <ClimateControls
              choice={choice}
              change={setChoice}
              open={adjusting}
              toggle={adjust}
              ready={ready}
              report={sky}
            />
            <Control
              className="circle sound-toggle"
              title={sound ? 'Mute garden' : 'Unmute garden'}
              onClick={toggleAudio}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </Control>
            <Tooltip.Provider delayDuration={240}>
              <ToolHint
                className="circle"
                label="Controls"
                description="Learn how to walk, ride a bicycle and row the boat."
                shortcut={ready && '?'}
                onClick={() => menu('help')}
              >
                <CircleHelp />
              </ToolHint>
              <ToolHint
                className="map-link"
                label="Map"
                description="Find projects, the library and garden paths."
                shortcut={ready && 'M'}
                onClick={() => menu('map')}
              >
                <MapIcon size={18} /> Map
              </ToolHint>
            </Tooltip.Provider>
            {!started && (
              <a href="/portfolio/" className="pill portfolio-link" aria-label="View portfolio">
                <span>
                  <span className="view-label">View </span>portfolio
                </span>
                <ArrowRight aria-hidden="true" />
              </a>
            )}
            <Control title="Menu" onClick={() => menu('menu')}>
              <AlignJustify />
            </Control>
          </div>
        </header>
      )}
      {!panelOpen && !failed && (
        <>
          {!started ? (
            <div className="arrival">
              <div className="actions">
                <button className="pill cream" onClick={() => enter('bike')} aria-busy={pending === 'bike'}>
                  {pending === 'bike' ? <i className="preparing" /> : <Bike />}
                  Ride a bicycle
                </button>
                <button className="pill veil" onClick={() => enter('walk')} aria-busy={pending === 'walk'}>
                  {pending === 'walk' ? <i className="preparing" /> : <Footprints />}
                  Explore on foot
                </button>
                {pending && (
                  <span className="entry-status" role="status">
                    {pending === 'bike' ? 'Preparing your ride…' : 'Preparing your walk…'}
                  </span>
                )}
              </div>
              <div className="quick-links">
                <a href="#projects">
                  <FolderOpen size={18} aria-hidden="true" />
                  View projects
                </a>
                <a
                  href={portfolioProfile.resume}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="View CV (opens in a new tab)"
                >
                  <FileText size={18} aria-hidden="true" />
                  View CV
                </a>
              </div>
            </div>
          ) : s.reading?(
            <Suspense fallback={<button className="pill veil lib-wait" onClick={()=>perform('stand')}>Stand up</button>}>
              <Reader key={s.volume.id} book={s.volume} stand={()=>perform('stand')} putBack={()=>perform('return')} night={night} audio={game.audio}/>
            </Suspense>
          ) : focus ? (
            <div className="display">
              <button className="leave pill veil" onClick={leave}>
                <ArrowLeft /> Garden
              </button>
              <button className="leave display-map pill veil" onClick={() => menu('map')}>
                <MapIcon size={18} /> Map
              </button>
              <div className={'display-actions' + (work ? ' project-tools' : '')}>
                {demo ? (
                  <>
                    <span className="demo-status" aria-live="polite">
                      {demo.heading} · {demo.detail} {demo.palette}
                    </span>
                    <div className="demo-inputs" ref={game.demoControls}>
                      {demo.actions.map((a, i) => (
                        <button className="pill cream" key={i} onClick={() => demoAction(i)}>
                          {a}
                        </button>
                      ))}
                    </div>
                    <button className="pill veil" onClick={() => showDemo(null)}>
                      Screenshots
                    </button>
                    <a className="pill cream demo-work" href={'#' + focus.id}>
                      Explore {work.title} <ArrowRight />
                    </a>
                  </>
                ) : (
                  <>
                    {work && (
                      <>
                        <button className="pill cream" onClick={() => showDemo(startDemo(focus.id))}>
                          <Play size={17} />
                          Try demo
                        </button>
                        <div className="switcher">
                          <Control title="Previous screenshot" onClick={() => change(-1)}>
                            <ChevronLeft />
                          </Control>
                          {slide + 1} / {work.images.length}
                          <Control title="Next screenshot" onClick={() => change(1)}>
                            <ChevronRight />
                          </Control>
                        </div>
                      </>
                    )}
                    {focus.id === 'cv' ? (
                      <>
                        <a
                          className="pill cream"
                          href={profile.resume}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          View CV <ArrowRight />
                        </a>
                        <a className="pill veil" href={profile.resume} download>
                          Download PDF
                        </a>
                      </>
                    ) : (
                      <a className="pill cream" href={'#' + (focus.id === 'skills' ? 'about' : focus.id)}>
                        {work
                          ? 'Explore ' + work.title
                          : focus.id === 'skills'
                            ? 'More about me'
                            : focus.title}
                        <ArrowRight />
                      </a>
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            <>
              {!hud.library&&hud.plant && (
                <div className="plant" ref={game.marker}>
                  <Leaf size={14} />
                  {hud.plant.name}
                </div>
              )}
              {hud.target && (
                <div className="directions">
                  <ArrowUp style={{ transform: 'rotate(' + (heading(hud, hud.next) - hud.yaw) + 'rad)' }} />
                  <span>
                    {hud.target.title} · {hud.remaining} m
                  </span>
                  <Control
                    title="End route"
                    onClick={() => {
                      s.trip = null;
                      s.auto = false;
                      stopMotion(s);
                      report(instrument(s));
                    }}
                  >
                    <X />
                  </Control>
                </div>
              )}
              {!hud.library&&!hud.seated && !flying && (
                <div className="instruments">
                  <div className="speed">
                    <Mode size={21} />
                    {hud.reverse ? '−' : ''}
                    {hud.speed} <small>km/h</small>
                    <Control title="Pause" onClick={() => menu('pause')}>
                      <Pause />
                    </Control>
                  </div>
                  {!afloat ? (
                    <button className="convert" onClick={park}>
                      {walking ? <Bike /> : <Footprints />}
                      {startText}
                      <kbd>B</kbd>
                    </button>
                  ) : (
                    <button className="convert" onClick={() => menu('map')}>
                      <Compass />
                      Landings<kbd>M</kbd>
                    </button>
                  )}
                </div>
              )}
              {hud.library ? <LibraryControls state={s} info={hud.library} perform={perform}/>:<div className="context">
                {status?.kind === 'trail' ? (
                  <button className="pill cream" onClick={interact}>
                    {flying ? <ArrowLeft /> : <ArrowUp />}
                    {flying ? 'Return to ground · ' + hud.altitude + ' m' : 'Board balloon'}
                    <kbd>E</kbd>
                  </button>
                ) : status?.kind === 'gazebo' ? (
                  <button className="pill cream" onClick={interact}>
                    {hud.seated ? <Footprints /> : <Armchair />}
                    {hud.seated ? 'Stand up' : 'Rest here'}
                    <kbd>E</kbd>
                  </button>
                ) : status ? (
                  <button className="pill cream" onClick={interact}>
                    {status.kind === 'dock' ? <ShipWheel /> : <Leaf />}
                    {status.kind === 'dock'
                      ? (afloat ? 'Go ashore' : walking ? 'Board boat' : 'Park & board') +
                        ' · ' +
                        status.title
                      : 'Explore ' + status.title}
                    <kbd>E</kbd>
                  </button>
                ) : hud.message ? (
                  <div role="status" className="toast">
                    {hud.message === chimes.caption && !sound
                      ? 'Turn on sound to play the stones'
                      : hud.message}
                  </div>
                ) : (
                  <div className="hints">
                    <kbd>W S</kbd>
                    {afloat ? 'Row' : walking ? 'Walk' : 'Speed'} <kbd>A D</kbd> Turn{' '}
                    <span>Drag to look</span>
                  </div>
                )}
              </div>}
              {!hud.library&&<MiniMap hud={hud} open={() => menu('map')} />}
              {!hud.seated && !flying && !s.inspect&& <Pad game={game} />}
            </>
          )}
        </>
      )}
      {panel === 'map' && (
        <GuideMap
          hud={hud}
          selected={selection}
          select={select}
          go={go}
          ready={ready && !failed}
          close={() => menu('map')}
        />
      )}
      {panel==='books'&&<BookFinder close={()=>menu('books')} locate={book=>{showPanel('');perform('walk',book);}}/>}
      {panel === 'help' && <Instructions close={() => menu('help')} />}
      {(panel === 'menu' || panel === 'pause') && (
        <section className="paper manual menu">
          <button className="ink-link" onClick={() => showPanel('')}>
            <Play />
            {started ? 'Resume' : 'Back to the gate'}
          </button>
          <nav>{linkBar}</nav>
          <a href="/portfolio/" className="ink-link">
            View portfolio <ArrowRight />
          </a>
          <button onClick={() => menu('map')}>
            <MapIcon />
            Garden map
          </button>
          <button disabled={!ready} onClick={()=>go(library,'go')}><BookOpen/> Garden library</button>
          <button onClick={() => menu('help')}>
            <CircleHelp />
            Controls
          </button>
          <button onClick={() => showNames(!names)}>
            <Leaf />
            Plant names · {names ? 'On' : 'Off'}
          </button>
          <button onClick={toggleAudio}>
            {sound ? <Volume2 /> : <VolumeX />}
            Garden sounds · {sound ? 'On' : 'Off'}
          </button>
          {afloat && (
            <button onClick={() => go(byId[s.lastDock], 'go')}>
              <Sailboat />
              Return to landing
            </button>
          )}
          <button onClick={() => go(entrance, 'go')}>
            <Compass />
            Return to entrance
          </button>
        </section>
      )}
      {(page || failed) && (
        <Portfolio
          key={page}
          page={page || 'projects'}
          back={back}
          failed={failed}
          slide={focus?.id === page ? slide : 0}
        />
      )}
    </main>
  );
}
