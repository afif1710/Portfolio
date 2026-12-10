import React, { useState } from 'react';
import { Aperture, ArrowUpRight, Check, ChevronLeft, ChevronRight, Code2, Download, ExternalLink, Mail, MapPin, Navigation, Radio, RotateCcw, Send } from 'lucide-react';
import { experience, profile, skills, stops, studio, studioImages } from './catalog';

export function Directory({ open, projectsOnly }) {
  const [filter, setFilter] = useState(projectsOnly ? 'Projects' : 'All stops');
  const options = ['All stops', 'Projects', 'Studio', 'About'];
  const filtered = stops.filter(s => filter === 'All stops' || (filter === 'Projects' ? s.kind === 'Project' : filter === 'Studio' ? s.kind === 'Studio' : ['Profile','Contact','Timeline'].includes(s.kind)));
  return <div className="directory">
    <div className="filter-strip" aria-label="Filter portfolio">{options.map(f=><button key={f} aria-pressed={f===filter} onClick={()=>setFilter(f)}>{f}</button>)}</div>
    <div className="station-list">{filtered.map(s=><button key={s.id} onClick={()=>open(s.id)} className="station-row">
      <span className={'station-thumb '+(s.id==='about' ? 'portrait-thumb' : '')}>{s.image ? <img src={s.image} alt="" loading="lazy"/> : s.kind==='Contact' ? <Radio/> : <Aperture/>}</span>
      <span className="station-name"><span className="overline">{s.project?[s.project.year,s.project.categories[0]].join(' · '):s.kind}</span><strong>{s.title}</strong></span><ChevronRight size={18}/>
    </button>)}</div>
  </div>;
}
function Gallery({ images, title }) {
  const [index, setIndex] = useState(0);
  const next = delta => setIndex(i => (i + delta + images.length) % images.length);
  return <div className="gallery" tabIndex="0" aria-label={title+' screenshot gallery'} onKeyDown={e=>{
    if (['ArrowRight','ArrowLeft'].includes(e.key)) { e.preventDefault(); next(e.key==='ArrowRight' ? 1 : -1); }
  }}>
    <div className="gallery-frame"><a href={images[index]} target="_blank" rel="noreferrer" aria-label={'Open full-size '+title+' screenshot '+(index+1)}><img src={images[index]} alt={title+' interface, view '+(index+1)}/></a></div>
    <div className="gallery-controls"><span className="overline">Screenshot {String(index+1).padStart(2,'0')} / {String(images.length).padStart(2,'0')}</span>
      <div><button className="icon-btn" aria-label="Previous screenshot" onClick={()=>next(-1)}><ChevronLeft/></button><button className="icon-btn" aria-label="Next screenshot" onClick={()=>next(1)}><ChevronRight/></button></div>
    </div>
  </div>;
}
function ProjectBench({ id }) {
  const [step,setStep]=useState(0), [choice,setChoice]=useState(0), [amount,setAmount]=useState(3);
  if (id==='algosort') {
    const frames=[[7,3,5,2],[3,7,5,2],[3,5,7,2],[3,5,2,7],[3,2,5,7],[2,3,5,7]];
    return <div className="bench"><span className="overline">Freight sorter · bubble sort</span>
      <div className="sort-track">{frames[step].map(n=><span key={n} style={{height:19+n*4}}>{n}</span>)}</div>
      <button className="text-action" onClick={()=>setStep((step+1)%frames.length)}>{step===5 ? 'Reset freight' : 'Run next swap'}</button></div>;
  }
  if (id==='typehue') {
    const proofs=[['#edb973','#182324','Georgia, serif'],['#b4c1cf','#263141','Arial, sans-serif'],['#d4adab','#3e2a30','monospace']];
    const p=proofs[choice];
    return <div className="bench"><span className="overline">Print proof · type and ink</span><div className="type-proof" style={{background:p[0],color:p[1],fontFamily:p[2]}}>Atelier <i>Aa</i></div>
      <button className="text-action" onClick={()=>setChoice((choice+1)%3)}>Try next pairing</button></div>;
  }
  if (id==='billdesk' || id==='calchub') {
    const bill = id==='billdesk';
    return <div className="bench"><label className="overline" htmlFor="bench-range">{bill ? 'Trade desk · sample invoice' : 'Survey desk · unit converter'}</label>
      <div className="bench-readout">{bill ? amount+' h × $45' : amount+' km'} <strong>{bill ? '$'+(amount*45) : (amount*0.621371).toFixed(2)+' mi'}</strong></div>
      <input id="bench-range" aria-label={bill ? 'Billable hours' : 'Distance in kilometres'} type="range" min="1" max={bill ? '12' : '30'} value={amount} onChange={e=>setAmount(Number(e.target.value))}/></div>;
  }
  return <div className="bench"><span className="overline">Foundry · layout study</span>
    <div className={'layout-proof layout-'+choice} aria-label={['Editorial layout','Gallery layout','Dashboard layout'][choice]}><i/><i/><i/><i/></div>
    <button className="text-action" onClick={()=>setChoice((choice+1)%3)}>Try {['gallery','dashboard','editorial'][choice]} layout</button></div>;
}
function Contact() {
  const [status,setStatus]=useState('');
  async function submit(event) {
    event.preventDefault(); if (status==='sending') return;
    const form=event.currentTarget, data=Object.fromEntries(new FormData(form));
    setStatus('sending');
    try {
      const res=await fetch('https://formspree.io/f/xwvbjwja',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(data)});
      if (!res.ok) throw new Error('Message delivery failed');
      form.reset(); setStatus('sent');
    } catch { setStatus('error'); }
  }
  return <div className="contact-layout"><div><a className="inline-link" href={'mailto:'+profile.email}>{profile.email}</a><Socials/></div>
    <form onSubmit={submit} className="contact-form"><label>Your name<input autoComplete="name" name="name" required/></label><label>Email address<input autoComplete="email" type="email" name="email" required/></label><label>Message<textarea name="message" rows="4" required/></label>
      <button className="action primary" disabled={status==='sending'}><Send size={16}/>{status==='sending' ? 'Sending…' : 'Send message'}</button>
      <p role="status">{status==='sent' ? 'Message delivered. Thank you!' : status==='error' ? 'Delivery failed. Try again or use the email link.' : ''}</p></form></div>;
}
function Socials() {
  return <div className="social-links">{Object.entries(profile.socials).map(([name,url])=><a href={url} key={name} target="_blank" rel="noreferrer">{{github:'GitHub',linkedin:'LinkedIn',twitter:'X'}[name]}<ArrowUpRight size={13}/></a>)}</div>;
}
export function Exhibit({ stop, navigate, canFly, docked, resume }) {
  let body;
  if (stop.project || stop.id==='craftedweb') {
    const project=stop.project;
    body=<div className="work-exhibit"><Gallery images={project?.images || studioImages} title={stop.title}/>
      <div className="work-notes"><div className="tags">{(project ? [project.year,...project.categories] : studio.stats).map(t=><span key={t}>{t}</span>)}</div>
        <h3>{project ? 'Project notes' : studio.badge}</h3><p>{project?.long || studio.description}</p>
        {!project && <><p>{studio.caption}</p><ul className="studio-points">{studio.highlights.map(t=><li key={t}>{t}</li>)}</ul></>}
        <div className="inline-actions"><a className="action primary" href={project?.url || studio.url} target="_blank" rel="noreferrer"><ExternalLink size={15}/>{project ? 'Visit project' : 'Visit marketplace'}</a>
          {project?.github && <a className="action secondary" href={project.github} target="_blank" rel="noreferrer"><Code2 size={16}/>Source</a>}</div>
        {project && <ProjectBench id={stop.id}/>}
      </div></div>;
  } else if (stop.id==='about') {
    body=<div className="bio-layout"><img className="profile-photo" src="/assets/profile.jpg" alt={profile.name}/><div><h3>{profile.headline}</h3><p>{profile.bio}</p><p className="subtle"><MapPin size={15}/>{profile.location}</p>
      <div className="tags">{skills.map(s=><span key={s}>{s}</span>)}</div><div className="inline-actions"><a className="action primary" href={profile.resume} download><Download size={16}/>Download CV</a><a className="action secondary" href={'mailto:'+profile.email}><Mail size={16}/>Email Afif</a></div><Socials/></div></div>;
  } else if (stop.id==='experience') {
    body=<ol className="timeline">{[...experience].sort((a,b)=>a.period.localeCompare(b.period)).map(item=><li key={item.id}><span className="overline">{item.period}</span><h3>{item.company || item.role}</h3>{item.company && <strong>{item.role}</strong>}{item.description && <p>{item.description}</p>}{item.highlights.filter(Boolean).map(h=><p key={h}>{h}</p>)}</li>)}</ol>;
  } else body=<Contact/>;
  return <>{body}{canFly && <div className="exhibit-route"><Navigation size={15}/><span>{stop.location}</span><button className="text-action" onClick={docked ? resume : ()=>navigate(stop,true)}>{docked?'Return to flight':'Fly to this station'}</button></div>}</>;
}
export function RaceResult({ result, best, retry, leave }) {
  return <div className="race-result"><Check/><div className="result-numbers"><div><span>Finish position</span><strong>{result.place} / 6</strong></div><div><span>Race time</span><strong>{result.time}</strong></div></div>
    {best && <p>Personal best · {best}</p>}<div className="inline-actions"><button className="action primary" onClick={retry}><RotateCcw size={16}/>Race again</button><button className="action secondary" onClick={leave}>Return to exploration</button></div></div>;
}
