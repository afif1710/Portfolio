// Keep bookmarks in source coordinates so a resize, larger type or switching
// between a single leaf and a spread never loses the passage being read.
function* layoutText(text, width, capacity, measure, format = 'prose') {
  const pages = [],
    chapters = [];
  const glyphs = new Map();
  const advance = (ch) => {
    if (!glyphs.has(ch)) glyphs.set(ch, measure(ch));
    return glyphs.get(ch);
  };
  const space = advance(' ');
  let row = '',
    lineWidth = 0,
    offset = 0,
    first = true,
    heading = false;
  function flush() {
    if (!row) return;
    if (!pages.length || pages[pages.length - 1].lines.length === capacity) pages.push({ offset, lines: [] });
    pages[pages.length - 1].lines.push({ first, heading, row });
    first = false;
    row = '';
    lineWidth = 0;
  }
  let end = 0, words = 0;
  for (const word of text.matchAll(/\S+/gu)) {
    if (++words % 512 === 0) yield;
    const i = word.index;
    if (i === 0 || text.slice(end, i).includes('\n')) {
      flush();
      first = true;
      const line = text
        .slice(i, i + 112)
        .split('\n')[0]
        .trim();
      // A character cue in a play is not a chapter. Keep the jump list
      // short enough to browse and let each verse retain its own line.
      heading =
        format === 'play'
          ? /^(?:(?:ACT|SCENE)\s+(?:[IVXLCDM]+|\d+)\b|DRAMATIS PERSON|(?:PROLOGUE|EPILOGUE)$)/i.test(line)
          : format === 'sonnets'
            ? /^[IVXLCDM]+\.?$/.test(line)
            : line.length < 110 &&
              (/^(?:chapter|book|part|act|stave|letter|section|adventure|preface|introduction|contents|prologue|epilogue|[IVXLCDM]+\.)(?:\s|$)/i.test(
                line,
              ) ||
                (/^[A-Z]/.test(line) && line === line.toUpperCase() && line.length <= 72));
      if (heading && chapters.length < 500) chapters.push({ name: line, offset: i });
    }
    const token = word[0];
    let len = 0;
    for (const ch of token) len += advance(ch);
    if (row && lineWidth + len + space > width) flush();
    if (!row) offset = i;
    if (len > width) {
      for (const ch of token) {
        if (row && lineWidth + advance(ch) > width) {
          const next = offset + row.length;
          flush();
          offset = next;
        }
        row += ch;
        lineWidth += advance(ch);
      }
    } else {
      if (row) {
        row += ' ';
        lineWidth += space;
      }
      row += token;
      lineWidth += len;
    }
    end = i + token.length;
  }
  flush();
  return { pages, chapters };
}

// A plate caption can be laid out in one pass. For a whole novel, give
// input, rendering and book-close events a turn after a few milliseconds.
export function paginate(...args) {
  const job = layoutText(...args);
  let step;
  do step = job.next(); while (!step.done);
  return step.value;
}

export async function paginateBook(signal, ...args) {
  const job = layoutText(...args);
  while (!signal.aborted) {
    const until = performance.now() + 4;
    do {
      const step = job.next();
      if (step.done) return step.value;
    } while (performance.now() < until);
    await (window.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0)));
  }
  return null;
}

export function pageAt(pages, offset, count) {
  let n = 0, end = pages.length;
  while (n + 1 < end) {
    const mid = (n + end) >>> 1;
    if (pages[mid].offset <= offset) n = mid;
    else end = mid;
  }
  return n - (n % count);
}
