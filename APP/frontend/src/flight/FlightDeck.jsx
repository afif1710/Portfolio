import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookOpen, Camera, ChevronLeft, ChevronRight, ChevronsDown, ChevronsUp, CircleHelp, Download, Expand, Flag, Gauge, Layers3, MapPin, Navigation, Pause, Radio, Volume2, VolumeX, X } from 'lucide-react';
import { Atlas, distanceLabel, MiniMap } from './Atlas';
import { byId, destinationById, profile } from './catalog';
import { departure } from './region';
import { Directory, Exhibit, RaceResult } from './Exhibits';
import { courseLength, formatTime, idleInput, instruments, leaveRace, newFlight, notify, pilots, raceStart, routeTo } from './simulation';
import './flight.css';

const keys = { w:'up',ArrowUp:'up',s:'down',ArrowDown:'down',a:'left',ArrowLeft:'left',d:'right',ArrowRight:'right',r:'climb',f:'descend' };
const validPages = new Set([...Object.keys(byId),'atlas','portfolio','projects','help','circuit','result','pause']);
function readPage() { const id=window.location.hash.slice(1); return validPages.has(id) && id!=='result' ? id : ''; }
function bestTime() { try { return Number(localStorage.getItem('cloudline.best')) || null; } catch { return null; } }
function Mark() {
  return <svg viewBox="0 0 38 33" className="brand-mark" aria-hidden="true"><path d="M2 26.5 18.4 3.8h5.1L12.3 19.7h6.1l-4.7 6.8z" fill="currentColor"/><path d="m24.8 10.4 11.1 16.1h-16l4.5-6.5h2.3l-4.2-6z" fill="currentColor"/></svg>;
}
function Dialog({ page, eyebrow, title, back, close, children }) {
  const ref=useRef(null);
  useLayoutEffect(()=>{
    const dialog=ref.current;
    const previous=document.activeElement;
    dialog.showModal(); return ()=>{ dialog.close(); previous?.focus?.({preventScroll:true}); };
  },[]);
  useEffect(()=>{ ref.current?.querySelector('.panel-body')?.scrollTo(0,0); },[page]);
  return <dialog ref={ref} className={'deck-panel panel-'+page} aria-labelledby="panel-title" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===ref.current)close();}}>
    <div className="panel-structure"><header className="panel-head"><div>{back && <button className="crumb" onClick={back}><ChevronLeft size={14}/>Portfolio index</button>}
      {eyebrow && <div className="overline">{eyebrow}</div>}<h2 id="panel-title">{title}</h2></div><button className="icon-btn" aria-label="Close panel" onClick={close}><X/></button></header>
      <div className="panel-body">{children}</div></div>
  </dialog>;
}
function HoldButton({ label, control, input, children }) {
  return <button aria-label={label} className="hold-btn" onPointerDown={e=>{ e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);input.current[control]=true; }}
    onPointerUp={()=>{input.current[control]=false;}} onLostPointerCapture={()=>{input.current[control]=false;}} onPointerCancel={()=>{input.current[control]=false;}}>{children}</button>;
}
function TouchControls({ input, racing }) {
  return <div className="touch-controls">
    <div className="touch-pair"><span>{racing?'Lane':'Steer'}</span><HoldButton label="Steer left" control="left" input={input}><ArrowLeft/></HoldButton><HoldButton label="Steer right" control="right" input={input}><ArrowRight/></HoldButton></div>
    {!racing && <div className="touch-pair"><span>Lift</span><HoldButton label="Descend" control="descend" input={input}><ChevronsDown/></HoldButton><HoldButton label="Climb" control="climb" input={input}><ChevronsUp/></HoldButton></div>}
    <div className="touch-pair"><span>Speed</span><HoldButton label="Decrease speed" control="down" input={input}><ArrowDown/></HoldButton><HoldButton label="Increase speed" control="up" input={input}><ArrowUp/></HoldButton></div>
  </div>;
}
function KeyGuide() {
  return <div className="key-guide">{[
    ['W / S','Accelerate / brake'],['A / D','Steer / change racing lane'],['R / F','Climb / descend'],['Drag','Look around during free flight'],['C','Switch cockpit / chase camera'],['M','Open the map'],['E','Enter a nearby exhibit'],['Esc','Pause / resume flight'],
  ].map(([key,action])=><div key={key}><kbd>{key}</kbd><span>{action}</span></div>)}</div>;
}
function createAudio() {
  const Audio=window.AudioContext || window.webkitAudioContext;
  if (!Audio) return null;
  const context=new Audio(), motor=context.createOscillator(), harmonic=context.createOscillator();
  const volume=context.createGain(), tone=context.createBiquadFilter();
  motor.type='sawtooth'; harmonic.type='sine'; tone.type='lowpass'; tone.frequency.value=156;
  motor.frequency.value=39; harmonic.frequency.value=79; volume.gain.value=0.00001;
  motor.connect(tone); harmonic.connect(tone); tone.connect(volume); volume.connect(context.destination);
  motor.start(); harmonic.start(); context.resume().catch(()=>{});
  return { update(speed, audible) { const t=context.currentTime; motor.frequency.setTargetAtTime(36+speed*.55,t,.15);
    harmonic.frequency.setTargetAtTime(75+speed*1.1,t,.18); volume.gain.setTargetAtTime(audible ? .027 : .00001,t,.12); },
    dispose(){motor.stop();harmonic.stop();context.close().catch(()=>{});} };
}
export default function FlightDeck() {
  const sim=useRef(null); if (!sim.current) sim.current=newFlight();
  const controls=useRef(idleInput()), paused=useRef(false), host=useRef(null), audio=useRef(null);
  const [page,setPage]=useState(readPage), [active,setActive]=useState(false), [ready,setReady]=useState(false);
  const [failure,setFailure]=useState(''), [sound,setSound]=useState(false), [selected,setSelected]=useState('algosort');
  const [flight,setFlight]=useState(()=>instruments(sim.current)), [marker,setMarker]=useState(null), [result,setResult]=useState(null);
  const [hint,setHint]=useState(true);
  const [best,setBest]=useState(bestTime);
  const sync=useCallback(()=>setFlight(instruments(sim.current)),[]);
  const show=useCallback((p,replace=false)=>{
    const hash=p ? '#'+p : window.location.pathname+window.location.search;
    if (window.location.hash!==(p ? '#'+p : '')) window.history[replace ? 'replaceState':'pushState']({},'',hash);
    controls.current=idleInput(); paused.current=!!p; setPage(p);
  },[]);
  useLayoutEffect(()=>{paused.current=!!page;controls.current=idleInput();},[page]);
  useEffect(()=>{
    const restore=()=>{
      controls.current=idleInput();
      const next=readPage();
      if (sim.current.race?.done && !next) {leaveRace(sim.current);setResult(null);sync();}
      setPage(next);
    };
    window.addEventListener('hashchange',restore);window.addEventListener('popstate',restore);
    return ()=>{window.removeEventListener('hashchange',restore);window.removeEventListener('popstate',restore);};
  },[sync]);
  useEffect(()=>{
    if (!active) return;
    let cancelled=false, dispose;
    function failed() {
      if (cancelled) return;
      setFailure('The 3D flight deck could not start on this device. Every exhibit is available in the portfolio index.');
      setActive(false);setReady(false);show('portfolio',true);
    }
    import('./renderer').then(({mountWorld})=>{
      if (cancelled) return;
      dispose=mountWorld(host.current,sim,controls,paused,{onReady:()=>{if(!cancelled)setReady(true);},onUpdate:sync,onMarker:setMarker,onFailure:failed,onEvent(event){
        if(event.arrived){
          setSelected(event.arrived);
          if(byId[event.arrived])show(event.arrived);
          else if(event.arrived==='track')show('circuit');
          else notify(sim.current,event.arrived==='launch'?'Back at the starting point':'Arrived at '+destinationById[event.arrived].title.toLowerCase());
        }
        if(event.finished){
          const r=sim.current.race, old=bestTime(), next=old ? Math.min(old,r.elapsed):r.elapsed;
          try {localStorage.setItem('cloudline.best',String(next));} catch {}
          setBest(next);setResult({place:r.position,time:formatTime(r.elapsed)});show('result');
        }
      }});
    }).catch(error=>{ console.error('Portfolio flight renderer',error);failed(); });
    return ()=>{cancelled=true;dispose?.();};
  },[active,show,sync]);
  const board=()=>{ if(failure){show('portfolio');return;} if(!active){setReady(false);setActive(true);}show('');sync(); };
  const navigate=(stop,auto)=>{ setSelected(stop.id);routeTo(sim.current,stop,auto);board(); };
  const returnHome=()=>{Object.assign(sim.current,departure,{speed:0,throttle:0,bank:0,waypoint:null,auto:false,scenicView:null,nearest:null,nearestDistance:Infinity});
    sim.current.resetView=true;setSelected('launch');notify(sim.current,'Back at the starting point');show('');sync();};
  const camera=useCallback(()=>{sim.current.camera=sim.current.camera==='chase' ? 'cockpit':'chase';sync();},[sync]);
  const exitRace=()=>{leaveRace(sim.current);setResult(null);show('',true);sync();};
  const startRace=()=>{ if(sim.current.race)leaveRace(sim.current);raceStart(sim.current);setResult(null);board(); };
  const close=useCallback(()=>{
    if(sim.current.race?.done){leaveRace(sim.current);setResult(null);sync();}
    show('',true);
  },[show,sync]);
  const home=()=>{if(sim.current.race)leaveRace(sim.current);sim.current=newFlight();setActive(false);setReady(false);setMarker(null);close();sync();};
  useEffect(()=>{
    const release=()=>{controls.current=idleInput();};
    const down=e=>{
      if (!active || !ready || paused.current || e.altKey || e.metaKey || e.ctrlKey) return;
      const k=e.key.length===1 ? e.key.toLowerCase():e.key;
      if(keys[k]){e.preventDefault();controls.current[keys[k]]=true;return;}
      if(e.repeat)return;
      if(k==='m')show('atlas');
      if(k==='c')camera();
      if(k==='Escape'){e.preventDefault();show('pause');}
      if(k==='e' && !sim.current.race && sim.current.nearestDistance<82)show(sim.current.nearest.id);
    };
    const up=e=>{const k=e.key.length===1 ? e.key.toLowerCase():e.key;if(keys[k])controls.current[keys[k]]=false;};
    window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',release);document.addEventListener('visibilitychange',release);
    return ()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',release);document.removeEventListener('visibilitychange',release);};
  },[active,ready,show,camera]);
  useEffect(()=>{
    const update=()=>audio.current?.update(sim.current.speed,sound && !document.hidden && (!active || (!page && ready)));
    update();document.addEventListener('visibilitychange',update);return ()=>document.removeEventListener('visibilitychange',update);
  },[sound,active,ready,page,flight.speed]);
  useEffect(()=>()=>audio.current?.dispose(),[]);
  const toggleSound=()=>{if(!audio.current){try{audio.current=createAudio();}catch{}}setSound(v=>!!audio.current && !v);};
  const canFly=!failure;
  const stop=byId[page], target=destinationById[flight.waypoint], racing=!!flight.race;
  const panelTitles={atlas:'Map',portfolio:'Portfolio',projects:'Projects',help:'Flight controls',pause:'Flight paused',circuit:'Race track',result:'Race complete'};
  return <main className={'cloudline '+(active?'in-flight':'on-apron')}>
    <img className="departure-image" src="/cloudline/departure.webp" alt="" fetchpriority="high"/><div className="world-host" ref={host} style={{visibility:ready?'visible':'hidden'}}/><div className="screen-shade"/>
    <header className="top-bar"><button className="brand" onClick={()=>show('portfolio')} aria-label="Portfolio index"><Mark/>Portfolio</button>
      <nav className="top-nav" aria-label="Main navigation"><button onClick={()=>show('projects')}>Projects</button><button onClick={()=>show('about')}>About</button><button onClick={()=>show('atlas')}>Map</button></nav>
      <div className="head-tools"><button className="audio-toggle" aria-pressed={sound} onClick={toggleSound}>{sound?<Volume2 size={16}/>:<VolumeX size={16}/>}<span>Audio {sound?'on':'off'}</span></button><button className="help-toggle" aria-label="Flight manual" onClick={()=>show('help')}><CircleHelp size={20}/></button></div>
    </header>
    {!active && <section className="departure-copy"><div className="overline hero-label"><i/>{profile.headline}</div><h1>{profile.name}</h1>
      <p>Explore my work by flying through the valley, or go straight to my projects.</p>
      <div className="launch-actions"><button className="action primary" onClick={board}><Navigation size={18}/>Explore in 3D</button><button className="action glass" onClick={()=>show('projects')}><Layers3 size={17}/>View my projects</button></div>
    </section>}
    {!active && <div className="departure-footer"><div className="portfolio-links"><a href={profile.resume} download><Download size={16}/>Résumé</a><button onClick={()=>show('contact')}>Contact</button></div>
      <button className="race-link" onClick={()=>show('circuit')}><Flag size={17}/><span>Race track</span><ChevronRight size={15}/></button></div>}
    {active && !ready && <div className="loading-flight" role="status"><span className="spinner"/>Preparing flight deck…</div>}
    {active && ready && <>
      <div className="flight-topline"><div className="flight-mode"><i/>{racing?'Racing':flight.auto?'Autopilot':'Free flight'}</div>
        <div className="flight-tools"><button onClick={()=>show('portfolio')} aria-label="Browse portfolio in flight"><Layers3 size={16}/></button><button onClick={camera} aria-label="Switch camera"><Camera size={16}/><span>{flight.camera==='chase'?'Chase':'Cockpit'}</span></button><button onClick={()=>show('pause')} aria-label="Pause flight"><Pause size={16}/></button></div>
      </div>
      {!racing && marker && !page && <button className="world-marker" style={{left:marker.x+'%',top:marker.y+'%'}} onClick={()=>{setSelected(marker.stop.id);show('atlas');}}><MapPin size={13}/>{marker.stop.title}</button>}
      {!racing && target && <div className="route-hud"><Navigation size={16} style={{transform:'rotate('+(Math.atan2(target.x-flight.x, flight.z-target.z)-flight.yaw-Math.PI/4)+'rad)'}}/><span>{target.title} · {distanceLabel(flight.distance)}</span><button aria-label="Clear route" onClick={()=>{sim.current.auto=false;sim.current.waypoint=null;sim.current.throttle=0;sync();}}><X size={15}/></button></div>}
      {!racing && !target && hint && flight.speed<3 && Math.hypot(flight.x-departure.x,flight.z-departure.z)<35 && <div className="departure-hint"><p>Hold <b className="keyboard-instruction">W</b><b className="touch-instruction">↑</b> to fly, or choose a destination on the map.</p><button onClick={()=>setHint(false)} aria-label="Dismiss departure tip"><X size={14}/></button></div>}
      {!racing && flight.near && !flight.auto && <button className="dock-prompt action primary" onClick={()=>show(flight.near)}><BookOpen size={16}/>View {byId[flight.near].kind==='Profile'?'profile':byId[flight.near].title}<kbd>E</kbd></button>}
      {flight.notice && !page && <div className="notice" role="status">{flight.notice}</div>}
      {racing && <div className="race-hud"><div className="race-hud-heading"><Flag size={16}/>Lap 1 of 1</div><div className="race-telemetry"><b>{flight.race.position}<small>/6</small></b><span>{formatTime(flight.race.elapsed)}</span></div><progress max="100" value={flight.race.progress} aria-label="Course progress"/></div>}
      {racing && flight.race.countdown>0 && <div className="countdown" aria-live="polite"><span>Starting grid</span><b>{flight.race.countdown}</b></div>}
      <div className="instruments"><div><span>Speed</span><strong>{flight.speed}<small> km/h</small></strong></div><div><span>Altitude</span><strong>{flight.altitude}<small> m</small></strong></div><div><span>Heading</span><strong>{String(flight.heading).padStart(3,'0')}°</strong></div></div>
      <div className="flight-shortcuts"><button onClick={()=>show('help')}><kbd>W S</kbd> Speed <kbd>A D</kbd> Steer</button><button onClick={()=>show(racing?'pause':'circuit')}><Flag size={14}/>{racing?'Race menu':'Race track'}</button></div><TouchControls input={controls} racing={racing}/>
    </>}
    {(!active || ready) && <MiniMap flight={flight} open={()=>show('atlas')}/>}
    {page && (page!=='result' || result) && <Dialog page={page} eyebrow={stop?.kind==='Project'?stop.project.categories[0]:undefined} title={stop?.title || panelTitles[page]} back={stop?()=>show('portfolio'):null} close={close}>
      {failure && <div className="fallback-note"><p role="status">{failure}</p><button className="text-action" onClick={()=>{sim.current=newFlight();setFailure('');setReady(false);setActive(true);show('');sync();}}>Retry 3D flight</button></div>}
      {(page==='portfolio' || page==='projects') && <Directory key={page} open={show} projectsOnly={page==='projects'}/>}
      {page==='atlas' && <Atlas flight={flight} selection={selected} setSelection={setSelected} inspect={show} navigate={navigate} active={active} returnHome={returnHome} canFly={canFly && !racing}/>}
      {stop && <Exhibit key={stop.id} stop={stop} navigate={navigate} canFly={canFly && !racing} docked={active && Math.hypot(stop.x-flight.x, stop.z-flight.z)<82} resume={close}/>}
      {(page==='help' || page==='pause') && <div className="manual"><p>{racing?'Use the throttle and change lanes to pass rivals and avoid striped barriers.':'Choose a project or scenic area on the map. Fly there manually, use autopilot, or open a project directly.'} On touchscreens, hold the on-screen controls.</p>
        <KeyGuide/><div className="inline-actions"><button className="action primary" onClick={close}>{active?'Resume flight':'Return to terminal'}</button>
          {document.fullscreenEnabled && <button className="action secondary" onClick={()=>{const op=document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();op?.catch(()=>{});}}><Expand size={15}/>Fullscreen</button>}
          {racing && <button className="action secondary" onClick={exitRace}>Leave race</button>}
          {active && !racing && <button className="action secondary" onClick={()=>show('circuit')}><Flag size={15}/>Race track</button>}
          {active && <button className="text-action" onClick={home}>Return to terminal</button>}</div></div>}
      {(page==='atlas'||page==='help') && <a className="credits-link" href="/cloudline/valley/credits.txt" target="_blank" rel="noreferrer">Environment credits · EOxCloudless / Poly Haven</a>}
      {page==='circuit' && <div className="race-brief"><div className="race-facts"><span><Flag/>1 lap</span><span><Gauge/>{(courseLength/1000).toFixed(2)} km</span><span><Radio/>5 rivals</span></div>
        <p>Race five pilots on a closed track in the western valley. The craft follows the turns. Hold W or ↑ to accelerate, S or ↓ to brake, and steer with A/D or ←/→. Pass beside the striped barriers to keep your speed.</p>
        <div className="pilot-grid">{pilots.map(p=><span key={p.name}><i style={{background:p.color}}/>{p.name}</span>)}</div>{best && <p>Personal best · {formatTime(best)}</p>}
        {canFly && <button className="action primary" onClick={startRace}><Flag size={16}/>Join starting grid</button>}</div>}
      {page==='result' && result && <RaceResult result={result} best={best?formatTime(best):null} retry={startRace} leave={exitRace}/>}
    </Dialog>}
  </main>;
}
