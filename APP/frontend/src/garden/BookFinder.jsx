import React, { useMemo, useState, useRef } from 'react';
import { X, Search, Footprints, ChevronLeft, ChevronRight, ArrowUpRight, BookOpen } from 'lucide-react';
import { editions } from './library';

const sections = [
  ['All books', () => true],
  ['Children', (b) => b.shelf.index === 0],
  ['Picture books', (b) => b.illustrated],
  ['Shakespeare', (b) => b.topic === 'Shakespeare'],
  ['Engineering', (b) => b.topic === 'Engineering'],
  ['Science', (b) => b.topic === 'Science' || b.topic === 'Astronomy'],
  ['Philosophy', (b) => b.topic === 'Philosophy' || /Plato|Marcus Aurelius/.test(b.author)],
  [
    'Psychology',
    (b) => b.topic === 'Psychology' || /psycholog|habits|mind and its|how we think/i.test(b.title),
  ],
  ['Magic & fantasy', (b) => b.shelf.index === 3 || /fantasy|fairy tales/i.test(b.topic)],
  ['Science fiction', (b) => b.shelf.index === 5],
  ['Mystery', (b) => b.shelf.index === 1],
  ['Adventure & travel', (b) => b.shelf.index === 2],
  ['Nature', (b) => b.shelf.index === 6 && !['Science', 'Engineering', 'Astronomy'].includes(b.topic)],
  ['Literature', (b) => b.shelf.index === 7 && b.topic !== 'Shakespeare'],
  ['Mind & ideas', (b) => b.shelf.index === 4],
];
const normalize = (text) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f’'.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const entries = editions.map((book) => ({
  book,
  terms: normalize(
    [
      book.title,
      book.author,
      book.shelf.topic,
      book.topic,
      book.illustrated ? 'illustrated picture books comics' : '',
      book.shelf.index === 5 ? 'sci fi scifi' : '',
      book.shelf.index === 0 ? 'kids children stories storybooks' : '',
      book.shelf.index === 3 ? 'magic fantasy' : '',
      book.topic === 'Engineering' ? 'engineers inventors inventions' : '',
      ['Science', 'Astronomy'].includes(book.topic) ? 'scientists' : '',
      book.topic === 'Philosophy' ? 'philosophers' : '',
      book.topic === 'Shakespeare' && book.id !== 1041 ? 'drama plays' : '',
    ].join(' '),
  ),
}));
const perPage = 20;
export default function BookFinder({ close, locate }) {
  const [section, choose] = useState(0);
  const [query, type] = useState('');
  const [page, setPage] = useState(0);
  const area = useRef(null);
  const results = useMemo(() => {
    const terms = normalize(query).split(' ');
    return entries
      .filter(
        ({ book, terms: text }) => sections[section][1](book) && terms.every((word) => text.includes(word)),
      )
      .map((e) => e.book);
  }, [section, query]);
  const turn = (n) => {
    setPage(n);
    area.current.scrollTop = 0;
  };
  const jump = (book) => locate(book);
  return (
    <aside className="library-index" aria-label="Book catalogue">
      <div className="lib-index-heading">
        <div>
          <small>Garden library · {editions.length} English books</small>
          <h2>Find a book</h2>
        </div>
        <button aria-label="Close catalogue" onClick={close}>
          <X size={19} />
        </button>
      </div>
      <label className="lib-search">
        <Search size={18} />
        <input
          type="search"
          aria-label="Search the library"
          placeholder="Title, author or subject"
          value={query}
          onChange={(e) => {
            type(e.target.value);
            turn(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && results.length === 1) jump(results[0]);
          }}
        />
      </label>
      <div className="lib-subjects">
        <select
          aria-label="Browse by subject"
          value={section}
          onChange={(e) => {
            choose(Number(e.target.value));
            turn(0);
          }}
        >
          {sections.map(([name], i) => (
            <option key={name} value={i}>
              {name}
            </option>
          ))}
        </select>
        <span aria-live="polite">
          {results.length} {results.length === 1 ? 'book' : 'books'}
        </span>
      </div>
      {!query && !section && (
        <div className="lib-suggestions">
          {[1, 3, 4, 5, 6, 9].map((i) => (
            <button
              key={i}
              onClick={() => {
                choose(i);
                turn(0);
              }}
            >
              {sections[i][0]}
            </button>
          ))}
        </div>
      )}
      <div className="lib-results" ref={area}>
        {results.slice(page * perPage, (page + 1) * perPage).map((b) => (
          <button key={b.id} onClick={() => jump(b)} aria-label={'Walk to ' + b.title + ' by ' + b.author}>
            <span className={'lib-spine case-' + b.shelf.index}>
              <BookOpen size={16} />
            </span>
            <span>
              <strong>{b.title}</strong>
              <small>
                {b.author} · {b.illustrated ? 'Illustrated' : b.topic}
              </small>
            </span>
            <ArrowUpRight size={16} />
          </button>
        ))}
        {!results.length && (
          <div className="lib-empty">
            No matches in this selection.
            <button
              onClick={() => {
                type('');
                choose(0);
                turn(0);
              }}
            >
              Show all books
            </button>
          </div>
        )}
      </div>
      <div className="lib-index-footer">
        <button aria-label="Previous results" disabled={page === 0} onClick={() => turn(page - 1)}>
          <ChevronLeft size={18} />
        </button>
        <span>
          <Footprints size={16} /> Select a title to walk to it
        </span>
        <button
          aria-label="Next results"
          disabled={(page + 1) * perPage >= results.length}
          onClick={() => turn(page + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
    </aside>
  );
}
