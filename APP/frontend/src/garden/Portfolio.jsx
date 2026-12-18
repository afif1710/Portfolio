import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Leaf,
  RotateCcw,
  Send,
} from 'lucide-react';
import profile from './data/profile.json';
import experience from './data/experiences.json';
import { exhibits, works, skills, portrait } from './collection';

const palette = { 'Wild rose': '#8c3b4b', Iris: '#534779', Fern: '#315a45', Marigold: '#9c551c' };
let savedInk = 'Fern';
const tabs = {
  about: 'About',
  projects: 'Projects',
  craftedweb: 'Studio',
  experience: 'Experience',
  contact: 'Contact',
};
function Type() {
  const [name, pick] = useState(savedInk),
    [serif, switchType] = useState(true);
  const [kept, save] = useState(false);
  return (
    <>
      <h2>Print a plant label</h2>
      <div
        className="specimen"
        style={{
          background: palette[name],
          fontFamily: serif ? '"EB Garamond",serif' : '"DM Sans",sans-serif',
        }}
      >
        <Leaf />
        {name}
        <small>{palette[name].toUpperCase()}</small>
      </div>
      <div className="swatches">
        {Object.keys(palette).map((key) => (
          <button
            key={key}
            style={{ background: palette[key] }}
            aria-label={key}
            aria-pressed={key === name}
            onClick={() => {
              pick(key);
              save(false);
            }}
          >
            {key === name && <Check />}
          </button>
        ))}
        <button className="ink-link" onClick={() => switchType(!serif)}>
          {serif ? 'Try sans serif' : 'Try serif'}
        </button>
      </div>
      <button
        className="ink-link"
        onClick={() => {
          savedInk = name;
          save(true);
        }}
      >
        {kept ? 'Saved for your postcard' : 'Use this ink on your postcard'}
        <ArrowRight />
      </button>
    </>
  );
}
const unsorted = [17, 52, 57, 50, 94, 74, 53, 109];
function Sort() {
  const [rack, sort] = useState(unsorted),
    [index, mark] = useState(0),
    [play, run] = useState(false);
  const sorted = rack.every((x, i) => !i || x >= rack[i - 1]);
  function step() {
    const copy = [...rack];
    if (copy[index] > copy[index + 1]) [copy[index], copy[index + 1]] = [copy[index + 1], copy[index]];
    sort(copy);
    mark((index + 1) % (copy.length - 1));
  }
  useEffect(() => {
    if (!play || sorted) return;
    const timer = setTimeout(step, 340);
    return () => clearTimeout(timer);
  });
  return (
    <>
      <h2>Sort the seedlings</h2>
      <div className="stems">
        {rack.map((v, i) => (
          <div key={v} className={!sorted && (index === i || index + 1 === i) ? 'compare' : ''}>
            <Leaf size={20} />
            <span style={{ height: v }} />
            {v}
          </div>
        ))}
      </div>
      <p>
        {sorted
          ? 'Sorted by height.'
          : 'Bubble sort compares two heights at a time and moves the taller one to the right.'}
      </p>
      <div className="actions">
        <button disabled={sorted} className="pill dark" onClick={() => run(!play)}>
          {play && !sorted ? 'Pause' : 'Run'}
        </button>
        <button className="ink-link" onClick={step} disabled={play || sorted}>
          Step
        </button>
        <button
          className="ink-link"
          onClick={() => {
            sort(unsorted);
            mark(0);
            run(false);
          }}
        >
          <RotateCcw />
          Reset
        </button>
      </div>
    </>
  );
}
function Bill() {
  const [m, set] = useState(90),
    [invoice, make] = useState(false);
  return (
    <>
      <h2>{invoice ? 'Sample invoice' : 'Log a design session'}</h2>
      <div className="ledger">
        <span>Design time</span>
        <strong>
          {Math.floor(m / 60)}h {m % 60}m
        </strong>
        <span>Hourly rate</span>
        <strong>$30.00</strong>
        <span>Total</span>
        <strong>${(m * 0.5).toFixed(2)}</strong>
      </div>
      {!invoice && (
        <input
          type="range"
          aria-label="Minutes worked"
          min="15"
          max="300"
          step="15"
          value={m}
          onChange={(e) => set(Number(e.target.value))}
        />
      )}
      <button className="pill dark" onClick={() => make(!invoice)}>
        {invoice ? 'Edit time' : 'Make a sample invoice'}
        <ArrowRight />
      </button>
    </>
  );
}
function Calc() {
  const [meters, set] = useState(180);
  return (
    <>
      <h2>Measure a garden path</h2>
      <div className="ledger">
        <span>Distance</span>
        <strong>{meters} m</strong>
        <span>In feet</span>
        <strong>{(meters / 0.3048).toFixed(1)} ft</strong>
        <span>Walking at 1.5 m/s</span>
        <strong>{Math.round(meters / 1.5)} s</strong>
        <span>Cycling at 5 m/s</span>
        <strong>{Math.round(meters / 5)} s</strong>
      </div>
      <input
        type="range"
        aria-label="Path length in metres"
        min="15"
        max="800"
        step="5"
        value={meters}
        onChange={(e) => set(e.target.value)}
      />
    </>
  );
}
function Prompt() {
  const [brief, choose] = useState('Plant catalogue');
  return (
    <>
      <h2>Choose a brief</h2>
      <div className="tabs">
        {['Plant catalogue', 'Visit planner'].map((b) => (
          <button key={b} aria-pressed={b === brief} onClick={() => choose(b)}>
            {b}
          </button>
        ))}
      </div>
      <div key={brief} className="mockup">
        {brief === 'Plant catalogue' ? (
          ['Iris', 'Rose', 'Lily'].map((n) => (
            <div key={n}>
              <Leaf />
              {n}
            </div>
          ))
        ) : (
          <section>
            <h3>Plan a visit</h3>
            <p>Day &nbsp; ▾</p>
            <p>Number of visitors &nbsp; ▾</p>
          </section>
        )}
      </div>
      <code>{brief === 'Plant catalogue' ? 'Grid → Plant × 3' : 'Form → Date + Guests'}</code>
    </>
  );
}
const demos = { typehue: Type, algosort: Sort, billdesk: Bill, calchub: Calc, 'prompt-to-layout': Prompt };

function Collection() {
  return (
    <>
      <p className="eyebrow">Afif Bin Akram</p>
      <h1>Projects</h1>
      <div className="worklist">
        {works.map((work, i) => (
          <a key={work.id} href={'#' + work.id}>
            <div className="work-picture">
              <img loading={i ? 'lazy' : 'eager'} src={work.images[0]} alt={work.title + ' interface'} />
            </div>
            <section>
              <small>
                {work.year} &nbsp; / &nbsp; {work.categories.join(' · ')}
              </small>
              <h2>
                {work.title}
                <ArrowUpRight />
              </h2>
              <p>{work.short}</p>
            </section>
          </a>
        ))}
      </div>
    </>
  );
}
function Case({ work, slide }) {
  const [index, set] = useState(slide),
    count = work.images.length,
    Demo = demos[work.id];
  useEffect(() => {
    const key = (e) => {
      if (e.target.matches('input,select,textarea')) return;
      if (e.key === 'ArrowRight') set((i) => (i + 1) % count);
      if (e.key === 'ArrowLeft') set((i) => (i + count - 1) % count);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [count]);
  return (
    <>
      <a href="#projects" className="ink-link">
        <ArrowLeft /> All projects
      </a>
      <div className="case-head">
        <h1>{work.title}</h1>
        <p>{work.short}</p>
      </div>
      <div className="case-grid">
        <section className="screens">
          <a
            href={work.images[index]}
            target="_blank"
            rel="noreferrer"
            aria-label="Open full-size screenshot"
          >
            <img src={work.images[index]} alt={work.title + ' screenshot ' + (index + 1)} />
          </a>
          <div className="gallery-controls">
            <button aria-label="Previous screenshot" onClick={() => set((index + count - 1) % count)}>
              <ChevronLeft />
            </button>
            {work.images.map((img, i) => (
              <button
                aria-pressed={index === i}
                key={img}
                aria-label={'Screenshot ' + (i + 1)}
                onClick={() => set(i)}
              >
                {i + 1}
              </button>
            ))}
            <button aria-label="Next screenshot" onClick={() => set((index + 1) % count)}>
              <ChevronRight />
            </button>
          </div>
        </section>
        {Demo ? (
          <aside className="demo">
            <small>Interactive example</small>
            <Demo />
          </aside>
        ) : (
          <aside className="demo">
            <small>{work.badge}</small>
            <h2>Inside the studio</h2>
            {work.highlights.map((h) => (
              <p key={h}>{h}</p>
            ))}
          </aside>
        )}
      </div>
      <section className="reading">
        <small>{work.categories.join(' · ')}</small>
        <p>{work.long}</p>
        <div className="actions">
          <a className="pill dark" target="_blank" rel="noreferrer" href={work.url}>
            Visit {work.title}
            <ArrowUpRight />
          </a>
          {work.github && (
            <a className="ink-link" target="_blank" rel="noreferrer" href={work.github}>
              Source code <ArrowUpRight />
            </a>
          )}
        </div>
      </section>
    </>
  );
}
function About() {
  return (
    <div className="about">
      <img src={portrait} alt="Afif Bin Akram" />
      <article>
        <small>About me</small>
        <h1>Afif Bin Akram</h1>
        <h3>{profile.headline}</h3>
        <p>{profile.bio}</p>
        <div className="skills">
          {skills.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
        <a className="pill dark" href={profile.resume} download>
          <Download />
          Download résumé
        </a>
      </article>
    </div>
  );
}
function History() {
  return (
    <>
      <small>Afif Bin Akram</small>
      <h1>Experience</h1>
      <ol className="history">
        {[experience[1], experience[0], experience[2]].map((e) => (
          <li key={e.id}>
            <small>
              {e.period} &nbsp; {e.company && e.role}
            </small>
            <h2>{e.company || e.role}</h2>
            {e.description && <p>{e.description}</p>}
          </li>
        ))}
      </ol>
      <a className="pill dark" href={profile.resume} download>
        <Download />
        Download résumé
      </a>
    </>
  );
}
function Contact() {
  const [status, set] = useState('');
  async function send(event) {
    event.preventDefault();
    const form = event.currentTarget;
    set('Sending…');
    try {
      const response = await fetch('https://formspree.io/f/xwvbjwja', {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
      });
      if (!response.ok) throw new Error();
      form.reset();
      set('Thanks, your message was sent.');
    } catch {
      set('Couldn’t send. Please retry or email me directly.');
    }
  }
  return (
    <>
      <h1>Get in touch</h1>
      <div className="postcard" style={{ '--ink': palette[savedInk] }}>
        <form onSubmit={send}>
          <label>
            Your name
            <input required name="name" autoComplete="name" />
          </label>
          <label>
            Your email
            <input type="email" required name="email" autoComplete="email" />
          </label>
          <label>
            Message
            <textarea rows="4" name="message" required />
          </label>
          <button className="pill dark" disabled={status === 'Sending…'}>
            Send postcard <Send size={18} />
          </button>
          <p role="status">{status}</p>
        </form>
        <aside>
          <span className="stamp">
            <Leaf size={43} strokeWidth={1.1} />
          </span>
          <h2>Afif Bin Akram</h2>
          <a className="ink-link" href={'mailto:' + profile.email}>
            {profile.email}
          </a>
          <div className="socials">
            {Object.entries(profile.socials).map(([k, url]) => (
              <a href={url} key={k} target="_blank" rel="noreferrer">
                {{ github: 'GitHub', linkedin: 'LinkedIn', twitter: 'X' }[k]} <ArrowUpRight size={15} />
              </a>
            ))}
          </div>
        </aside>
      </div>
    </>
  );
}
export default function Portfolio({ page, failed, back, slide }) {
  const sheet = useRef(null);
  useEffect(() => {
    sheet.current.focus();
  }, []);
  return (
    <div className="paper book" ref={sheet} tabIndex={-1}>
      <div className="booknav">
        {failed ? (
          <strong>Afif Bin Akram</strong>
        ) : (
          <button className="ink-link" onClick={back}>
            <ArrowLeft /> Back
          </button>
        )}
        <nav>
          {Object.entries(tabs).map(([key, title]) => (
            <a key={key} aria-current={key === page ? 'page' : undefined} href={'#' + key}>
              {title}
            </a>
          ))}
        </nav>
        {failed ? (
          <a href="/portfolio/" className="ink-link">
            View portfolio <ArrowRight />
          </a>
        ) : (
          <a href="#home" className="ink-link">
            <Leaf />
            Garden
          </a>
        )}
      </div>
      <article className="folio">
        {failed && <p>The 3D garden is unavailable here. You can still browse the complete portfolio.</p>}
        {page === 'projects' ? (
          <Collection />
        ) : page === 'about' ? (
          <About />
        ) : page === 'contact' ? (
          <Contact />
        ) : page === 'experience' ? (
          <History />
        ) : (
          <Case work={exhibits[page]} slide={slide} />
        )}
      </article>
    </div>
  );
}
