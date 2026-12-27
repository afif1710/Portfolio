import { animateTurn, capture, fold } from './pageTurn';

test('the spread stays bound, curls up from the free edge and lands flat', () => {
  for (const t of [0, 1]) {
    const page = fold(t, false);
    page.forEach(({ x, height }, i) => {
      expect(height).toBeCloseTo(0);
      expect(x).toBeCloseTo(((t ? -1 : 1) * i) / (page.length - 1));
    });
  }
  const arch = fold(0.5, false);
  expect(arch[0]).toEqual({ x: 0, height: 0 });
  expect(arch[arch.length - 1].height).toBeGreaterThan(0.85);
  expect(arch.some((edge, i) => i && edge.x < arch[i - 1].x)).toBe(true);
});

function leaf(text) {
  const el = document.createElement('div');
  el.className = 'lib-leaf';
  el.style.width = '340px';
  el.textContent = text;
  return el;
}

test.each([1, -1])('a spread turns the correct leaf and cleans up on interruption (%i)', (dir) => {
  const book = document.createElement('article');
  const layer = document.createElement('div');
  book.append(leaf('new left'), leaf('new right'), layer);
  const stop = animateTurn(layer, [leaf('old left'), leaf('old right')], capture(book), dir);
  try {
    expect(layer.querySelector('.turn-strip').textContent).toBe(dir > 0 ? 'old right' : 'old left');
    expect(capture(book).map((el) => el.textContent)).toEqual(['new left', 'new right']);
  } finally {
    stop();
  }
  expect(layer.childElementCount).toBe(0);
});

test('a single page clears the binding on a narrow screen', () => {
  const page = fold(1, true);
  expect(page.slice(1).every(({ x }) => x < 0)).toBe(true);
});
