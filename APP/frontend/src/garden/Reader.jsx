import React, { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Footprints, RotateCcw, List } from 'lucide-react';
import { paginate, paginateBook, pageAt } from './pagination';
import { animateTurn, capture } from './pageTurn';

function saved(key) {
  try {
    return Math.max(0, Number(localStorage.getItem(key)) || 0);
  } catch {
    return 0;
  }
}
function remember(key, n) {
  try {
    localStorage.setItem(key, String(n));
  } catch {
    /* Private sessions can read without storage. */
  }
}

async function readEdition(book, signal) {
  const file = book.illustrated
    ? 'pictures/' + book.id + '.json'
    : book.compressed
      ? 'editions/' + book.id + '.bin'
      : book.id + '.txt';
  const response = await fetch('/garden/books/' + file, { signal });
  if (!response.ok) throw Error('Edition unavailable');
  if (book.illustrated) return response.json();
  if (!book.compressed) return response.text();
  if (typeof DecompressionStream === 'function' && response.body) {
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js');
  return new TextDecoder().decode(gunzipSync(new Uint8Array(await response.arrayBuffer())));
}

export default function Reader({ book, stand, putBack, night, audio }) {
  const key = 'garden.read.' + book.id;
  const [offset, setOffset] = useState(() => saved(key));
  const [size, setSize] = useState(
    () => Math.min(25, saved('garden.print')) || (window.innerWidth < 650 ? 17 : 19),
  );
  const [data, setData] = useState(null);
  const [attempt, retry] = useState(0);
  const [box, resize] = useState({ width: 0, height: 0, count: 1 });
  const paper = useRef(null),
    swipe = useRef(null),
    turnLayer = useRef(null),
    pendingTurn = useRef(null);
  useEffect(() => {
    audio?.preparePaper();
  }, [audio]);
  useLayoutEffect(() => {
    function update() {
      const el = paper.current;
      const width = el.clientWidth,
        height = el.clientHeight,
        count = window.matchMedia('(min-width: 730px)').matches ? 2 : 1;
      resize((old) =>
        width === old.width && height === old.height && count === old.count ? old : { width, height, count },
      );
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(paper.current);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
    };
  }, []);
  useEffect(() => {
    let active = true;
    setData(null);
    const controller = new AbortController();
    readEdition(book, controller.signal)
      .then((payload) => {
        if (active) setData(Array.isArray(payload) || payload.length > 100 ? payload : false);
      })
      .catch(() => {
        if (active) setData(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [book, attempt]);
  const { width, height, count } = box;
  const leading = Math.round(size * 1.39);
  const format =
    book.id === 1041 ? 'sonnets' : ['Shakespeare', 'Plays'].includes(book.topic) ? 'play' : 'prose';
  const [{ pages, chapters }, setLayout] = useState({ pages: [], chapters: [] });
  useEffect(() => {
    if (!data || width < 60 || height < leading) return;
    const context = document.createElement('canvas').getContext('2d');
    context.font = size + 'px Georgia, serif';
    context.fontKerning = 'none';
    const columns = width - size * 0.85;
    const rows = Math.max(1, Math.floor(height / leading));
    const measure = (ch) => context.measureText(ch).width;
    if (!Array.isArray(data)) {
      const controller = new AbortController();
      paginateBook(controller.signal, data, columns, rows, measure, format).then((result) => {
        if (result && !controller.signal.aborted) setLayout(result);
      });
      return () => controller.abort();
    }
    // Keep each original plate and its passage together on wide spreads.
    // A compact screen turns the picture and text as individual leaves.
    const leaves = [];
    data.forEach(([image, text], i) => {
      if (count === 2 && leaves.length % 2 && text && !leaves[leaves.length - 1].image)
        leaves.push({ offset: i * 10000 - 1, lines: [] });
      leaves.push({ offset: i * 10000, image });
      for (const page of paginate(text, columns, rows, measure, format).pages)
        leaves.push({ ...page, offset: i * 10000 + 1 + page.offset });
    });
    setLayout({ pages: leaves, chapters: [] });
  }, [count, width, height, data, size, leading, format]);
  const index = pageAt(pages, offset, count);
  const length = pages.length;
  useLayoutEffect(() => {
    const turn = pendingTurn.current;
    pendingTurn.current = null;
    if (!turn || turn.pages !== pages || turn.index !== index) return;
    const surface = turnLayer.current;
    return animateTurn(surface, turn.before, capture(surface.parentElement), turn.direction);
  }, [index, pages]);
  const move = (to, scrub = false) => {
    if (!pages[to]) return;
    const target = to - (to % count);
    if (target === index) return;
    // Slider input can seek hundreds of leaves in a single drag.
    if (!scrub) {
      const direction = Math.sign(target - index);
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        pendingTurn.current = {
          before: capture(turnLayer.current.parentElement),
          direction,
          pages,
          index: target,
        };
      }
      audio?.turnPage(direction);
    }
    const value = pages[to].offset;
    setOffset(value);
    remember(key, value);
  };
  const type = (n) => {
    setSize(n);
    remember('garden.print', n);
  };
  useEffect(() => {
    const press = (e) => {
      if (
        e.defaultPrevented ||
        e.target.matches?.('input,select') ||
        e.metaKey ||
        e.altKey ||
        e.ctrlKey ||
        document.querySelector('[role="dialog"]')
      )
        return;
      if (['ArrowLeft', 'PageUp', 'ArrowRight', 'PageDown', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        move(
          e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? length - 1
              : index + (['ArrowLeft', 'PageUp'].includes(e.key) ? -count : count),
        );
      }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  });
  const label = index + 1 + (count === 2 && length > index + 1 ? '–' + (index + 2) : '') + ' of ' + length;
  return (
    <section aria-label={'Reading ' + book.title} className={'lib-reader' + (night ? ' at-night' : '')}>
      <div className="reader-top">
        <button onClick={stand}>
          <Footprints size={17} />
          Stand up
        </button>
        <div className="type-size">
          <button aria-label="Smaller type" disabled={size <= 15} onClick={() => type(size - 2)}>
            A−
          </button>
          <button aria-label="Larger type" disabled={size >= 25} onClick={() => type(size + 2)}>
            A+
          </button>
        </div>
        <button onClick={putBack}>
          <RotateCcw size={16} />
          Return<span> book</span>
        </button>
      </div>
      <article
        className="lib-open"
        style={{ '--font': size + 'px', '--leading': leading + 'px' }}
        onTouchStart={(e) => {
          swipe.current = e.touches.length === 1 ? e.touches[0].clientX : null;
        }}
        onTouchEnd={(e) => {
          const delta = e.changedTouches[0].clientX - swipe.current;
          if (swipe.current !== null && Math.abs(delta) > 45) move(index + (delta < 0 ? count : -count));
          swipe.current = null;
        }}
        onTouchCancel={() => {
          swipe.current = null;
        }}
      >
        {Array.from({ length: count }, (_, i) => {
          const page = pages[index + i];
          return (
            <div className={i ? 'lib-leaf lib-right' : 'lib-leaf'} key={i}>
              <div className="lib-running">{i === 0 ? book.title : book.author}</div>
              <div className="lib-print" ref={i === 0 ? paper : null}>
                {page?.image ? (
                  <img
                    className="lib-picture"
                    key={page.image}
                    src={'/garden/books/pictures/' + page.image}
                    alt={book.title + ' · illustration ' + (page.offset / 10000 + 1)}
                  />
                ) : page?.lines.length ? (
                  <div key={page.offset} className="lib-ink">
                    {page.lines.map(({ row, first, heading }, line) => (
                      <span
                        key={line}
                        className={(first && format === 'prose' ? 'para ' : '') + (heading ? 'chapter' : '')}
                      >
                        {row}
                      </span>
                    ))}
                  </div>
                ) : (
                  <div className="lib-title">
                    {data === false ? (
                      <button onClick={() => retry((n) => n + 1)}>Couldn’t load this book. Retry</button>
                    ) : length ? (
                      '❦'
                    ) : i ? (
                      book.author
                    ) : (
                      'Opening book…'
                    )}
                  </div>
                )}
              </div>
              <div className="lib-folio">{page && index + i + 1}</div>
            </div>
          );
        })}
        <div className="turn-layer" aria-hidden="true" ref={turnLayer} />
      </article>
      <div className="reader-bottom">
        <button aria-label="Previous page" disabled={!index} onClick={() => move(index - count)}>
          <ChevronLeft size={21} />
        </button>
        {chapters.length > 1 && (
          <label className="lib-chapters" title="Jump to section">
            <List size={18} />
            <select
              aria-label="Jump to section"
              value=""
              onChange={(e) => move(pageAt(pages, Number(e.target.value), 1))}
            >
              <option value="" disabled>
                Jump to section
              </option>
              {chapters.map((c) => (
                <option value={c.offset} key={c.offset}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="lib-position">
          <span aria-live="polite">{length ? label : '…'}</span>
          <input
            aria-label="Reading progress"
            type="range"
            min={0}
            step={1}
            max={Math.max(0, Math.ceil(length / count) - 1)}
            value={index / count}
            aria-valuetext={label}
            onChange={(e) => move(Number(e.target.value) * count, true)}
          />
        </div>
        <a
          href={'https://www.gutenberg.org/ebooks/' + book.id}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="View source edition on Project Gutenberg"
          title="Project Gutenberg edition"
        >
          <ArrowUpRight size={18} />
        </a>
        <button aria-label="Next page" disabled={index + count >= length} onClick={() => move(index + count)}>
          <ChevronRight size={21} />
        </button>
      </div>
    </section>
  );
}
