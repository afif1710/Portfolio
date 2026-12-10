import React, { useState } from 'react';
import { ChevronDown, Home, LocateFixed, Map, Maximize2, Navigation } from 'lucide-react';
import { destinations, destinationById, stops } from './catalog';
import { halfExtent, homePoint, raceCenter, racePoint, scenicSites } from './region';

const nearHub = p => Math.abs(p.x)<1150 && Math.abs(p.z)<950;
const isPortfolio = point => !['Home','Race','Scenery'].includes(point.kind);
export function distanceLabel(metres) {
  return metres>=1000 ? (metres/1000).toFixed(1)+' km' : Math.round(metres)+' m';
}
function Chart({ flight, selected, onSelect, large=false, regional=false }) {
  const target=destinationById[selected];
  const focus=large && target ? target:flight;
  const extent=regional ? halfExtent+190 : large ? 1320 : 1100;
  const height=large ? (regional?288:218):142;
  const cx=regional || nearHub(focus)?0:focus.x;
  const cz=regional || nearHub(focus)?0:focus.z;
  const scale=Math.min(318/(extent*2),height/(extent*(regional?2:1.42)));
  const x=value=>160+(value-cx)*scale, y=value=>height/2+(value-cz)*scale;
  const visible=p=>x(p.x)>5 && x(p.x)<315 && y(p.z)>7 && y(p.z)<height-7;
  return <svg viewBox={'0 0 320 '+height} className="chart-drawing" aria-hidden="true" preserveAspectRatio={large?'xMidYMid meet':'xMidYMid slice'}>
    <rect width="320" height={height} fill="#1a272a"/>
    <image href="/cloudline/valley/relief-chart.webp" x={x(-halfExtent)} y={y(-halfExtent)} width={halfExtent*2*scale} height={halfExtent*2*scale}/>
    {regional && <rect x={x(-halfExtent)} y={y(-halfExtent)} width={halfExtent*2*scale} height={halfExtent*2*scale} fill="none" stroke="#afbeb2" strokeWidth=".65" strokeDasharray="3 3"/>}
    <g stroke="#b9d1c8" opacity=".16" strokeWidth=".45">{[40,80,120,160,200,240,280].map(k=><path key={k} d={'M'+k+' 0v'+height}/>)}
      {[32,72,112,152,192].map(k=><path key={k} d={'M0 '+k+'h320'}/>)}</g>
    <ellipse cx={x(raceCenter.x)} cy={y(raceCenter.z)} rx={580*scale} ry={475*scale} fill="none" stroke="#e8b678" strokeWidth="1.2"/>
    {target && <path d={'M'+x(flight.x)+' '+y(flight.z)+'L'+x(target.x)+' '+y(target.z)} stroke="#ffad78" fill="none" strokeWidth="1.1" strokeDasharray="3 3"/>}
    {flight.traffic.filter(visible).map((p,i)=><circle key={i} cx={x(p.x)} cy={y(p.z)} r=".8" fill="#d7e3d7"/>)}
    {flight.race?.rivals.map(p=><circle key={p.name} cx={x(p.x)} cy={y(p.z)} r="2" fill="#ffba78"/>)}
    {destinations.filter(visible).map(p=><g key={p.id} onClick={onSelect?()=>onSelect(p.id):undefined} style={onSelect?{cursor:'pointer'}:undefined} transform={'translate('+x(p.x)+' '+y(p.z)+')'}>
      <title>{p.title}</title><circle r={regional?5:8} fill="transparent"/>
      {p.id==='launch'?<path d="m0 -4 4 3v4h-8v-4z" fill="#ffbf8e" stroke="#1e3335" strokeWidth=".7"/>:
        <circle r={p.id===selected?4:regional?2.1:3.2} fill={isPortfolio(p)?'#e3e8d9':'#e9b57d'} stroke="#1a2c30" strokeWidth="1"/>}
      {p.id===selected && <circle r="6.2" fill="none" stroke="#ffe7c9"/>}
    </g>)}
    <g transform={'translate('+x(flight.x)+' '+y(flight.z)+') rotate('+flight.yaw*180/Math.PI+')'}>
      <circle r="7.8" fill="#ff935d" opacity=".27"/><path d="M0 -5.8 4 3.3 0 1.9 -4 3.3z" fill="#ff9454" stroke="#38271e" strokeWidth=".7"/>
    </g>
  </svg>;
}
export function MiniMap({ flight, open }) {
  return <button className="mini-map" onClick={open} aria-label="Open world atlas">
    <span className="map-bar"><span><Map size={13}/> Map</span><Maximize2 size={13}/></span>
    <span className="mini-chart"><Chart flight={flight} selected={flight.waypoint}/><span className="north-mark">N</span></span>
    <span className="map-foot">Starting point <span>{distanceLabel(Math.hypot(flight.x-homePoint.x,flight.z-homePoint.z))}</span></span>
  </button>;
}
export function Atlas({ flight, selection, setSelection, inspect, navigate, canFly, returnHome, active }) {
  const stop=destinationById[selection] || homePoint;
  const [regional,setRegional]=useState(!nearHub(flight)||!nearHub(stop));
  function select(id) {
    setSelection(id);
    if(!nearHub(destinationById[id]))setRegional(true);
  }
  const groups=[['Navigation',[homePoint,racePoint]],['Portfolio',stops],['Scenic areas',scenicSites]];
  return <div className="atlas-layout">
    <div><div className="filter-strip map-zoom"><button aria-pressed={!regional} onClick={()=>setRegional(false)}>Local area</button><button aria-pressed={regional} onClick={()=>setRegional(true)}>Whole region</button></div>
      <div className={'atlas-canvas'+(regional?' chart-region':'')}><Chart flight={flight} selected={stop.id} onSelect={select} large regional={regional}/>
        <span className="atlas-north">N ↑</span><span className="chart-legend"><i/> You <b/> Portfolio <em/> Scenic area</span></div></div>
    <div className="atlas-route"><label className="overline" htmlFor="station">Destination</label>
      <div className="select-wrap"><select id="station" value={stop.id} onChange={e=>select(e.target.value)}>{groups.map(([label,items])=><optgroup label={label} key={label}>{items.map(s=><option key={s.id} value={s.id}>{s.title}</option>)}</optgroup>)}</select><ChevronDown size={16}/></div>
      {isPortfolio(stop) && <h3>{stop.location}</h3>}
      <p>{stop.project?.short || stop.detail || ({Profile:'Profile, skills and résumé.',Studio:'Website templates designed and built by Afif.',Timeline:'Education and experience.',Contact:'Send Afif a message.',Home:'The berth where your flight begins.',Race:'A dedicated closed course in the western valley.'}[stop.kind])}</p>
      <span className="distance"><LocateFixed size={15}/>{distanceLabel(Math.hypot(stop.x-flight.x,stop.z-flight.z))} away</span>
      {canFly && <><button className="action primary" onClick={()=>navigate(stop,true)}><Navigation size={16}/> Fly on autopilot</button>
        <button className="action secondary" onClick={()=>navigate(stop,false)}>Set manual waypoint</button></>}
      {isPortfolio(stop) && <button className="text-action" onClick={()=>inspect(stop.id)}>{stop.kind==='Project'?'View project':'Open '+stop.kind.toLowerCase()}</button>}
      {stop.kind==='Race' && canFly && <button className="text-action" onClick={()=>inspect('circuit')}>Enter race</button>}
      {active && canFly && <button className="return-link" onClick={returnHome}><Home size={15}/>Return to starting point</button>}
    </div>
  </div>;
}
