import React from 'react';
import {
  Armchair,
  ArrowUp,
  BookOpen,
  Library,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  CornerDownLeft,
  Footprints,
  RotateCcw,
} from 'lucide-react';
import { shelfStep, shelves, displayed, collections, editions } from './library';

export default function LibraryControls({ state, info, perform }) {
  const { action, book, near } = info;
  const { volume, inspect } = state;
  const button = (text, Icon, verb = action) => (
    <button type="button" className="lib-primary" onClick={() => perform(verb)}>
      <Icon size={18} />
      {text}
      <kbd>E</kbd>
    </button>
  );
  const directory = (
    <label className="lib-directory">
      <Library size={17} />
      Find a shelf
      <select
        aria-label="Walk to a shelf"
        value=""
        onChange={(e) => perform('walk', displayed(state, shelves[Number(e.target.value)], 2))}
      >
        <option disabled value="">
          Walk to a shelf
        </option>
        {shelves.map((sh) => (
          <option key={sh.topic} value={sh.index}>
            {sh.topic}
          </option>
        ))}
      </select>
    </label>
  );
  const finder = (
    <button type="button" className="lib-browse" onClick={() => perform('find')}>
      <Search size={16} />
      Search {editions.length} books
    </button>
  );
  if (action === 'stop')
    return (
      <div className="library-tools">
        <span className="lib-hint">{info.destination}</span>
        {button('Stop walking', X)}
      </div>
    );
  if (action === 'enter')
    return (
      <div className="library-tools">
        {button(state.mode === 'bike' ? 'Park & enter library' : 'Enter library', BookOpen)}
      </div>
    );
  if (action === 'return') return <div className="library-tools">{button('Return book', RotateCcw)}</div>;
  if (action === 'browse')
    return (
      <div className="library-tools">
        <div className="lib-strip aisle">
          {directory}
          {finder}
          {near && button('Look at shelf', BookOpen)}
        </div>
      </div>
    );
  const b = volume || book;
  if (!b) return null;
  return (
    <div className={'library-tools ' + (volume ? 'carrying' : 'browsing') + (inspect ? ' inspecting' : '')}>
      {!volume && (
        <div className="lib-browse-row">
          {finder}
          <button
            aria-label="Show next ten books on shelf"
            onClick={() => perform('aim', shelfStep(book, 10))}
          >
            Next 10 <ChevronRight size={15} />
          </button>
        </div>
      )}
      {volume && !inspect && action === 'guide' && (
        <button className="lib-hint lib-way" onClick={() => perform('walk')}>
          <ArrowUp style={{ transform: 'rotate(' + info.turn + 'rad)' }} size={18} />
          Walk to a reading table
        </button>
      )}
      <div className="lib-strip">
        {!volume && (
          <button aria-label="Previous book" onClick={() => perform('aim', shelfStep(book, -1))}>
            <ChevronLeft size={19} />
          </button>
        )}
        <div className="lib-caption" aria-live="polite">
          <small>
            {volume
              ? 'In hand'
              : b.shelf.topic + ' · ' + (b.number + 1) + ' / ' + collections[b.shelf.index].length}
          </small>
          <strong>{b.title}</strong>
          <span>{b.author}</span>
        </div>
        {!volume && (
          <button aria-label="Next book" onClick={() => perform('aim', shelfStep(book, 1))}>
            <ChevronRight size={19} />
          </button>
        )}
        <div className="lib-actions">
          {volume ? (
            <>
              {inspect
                ? button('Carry book', Footprints, 'carry')
                : action === 'sit'
                  ? button('Sit & read', Armchair)
                  : button('Inspect', BookOpen, 'inspect')}
              <button className="lib-return" onClick={() => perform('return')}>
                <RotateCcw size={16} />
                Return
              </button>
            </>
          ) : (
            button('Take book', CornerDownLeft)
          )}
        </div>
      </div>
    </div>
  );
}
