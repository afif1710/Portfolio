import { gunzipSync } from 'zlib';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import * as T from 'three';
import { makeLandmarks } from './landmarks';
import { library, heading } from './layout';
import {
  books,
  collections,
  editions,
  displayEdition,
  desks,
  findLibraryAction,
  libraryObstacles,
  libraryRoute,
  shelves,
  shelfStep,
} from './library';
import { createCollision } from './collision';
import { enterLibrary, newInputs, sitAtDesk, standFromDesk, startState, step, visit, mount } from './motion';
import { pageAt, paginate, paginateBook } from './pagination';

test('chunked book layout preserves wrapping, headings and spread bookmarks', async () => {
  const text = 'CHAPTER ONE\n' + 'A book under the trees. '.repeat(220) + '\nCHAPTER TWO\nThe end.';
  const controller = new AbortController();
  const args = [text, 27, 7, () => 1];
  const result = await paginateBook(controller.signal, ...args);
  expect(result).toEqual(paginate(...args));
  const { pages } = result;
  for (let i = 0; i < pages.length; i++) {
    expect(pageAt(pages, pages[i].offset + 1, 1)).toBe(i);
    expect(pageAt(pages, pages[i].offset + 1, 2)).toBe(i - (i % 2));
  }
  controller.abort();
  expect(await paginateBook(controller.signal, ...args)).toBeNull();
});

const { clear, move } = createCollision(libraryObstacles());
const at = (x, z) => library.world(x, z);
const walk = (x, z) => {
  const s = startState();
  visit(s, { ...at(x, z), yaw: library.yaw });
  return s;
};
test('every stand and catalogue entry has a distinct, local English reading edition', () => {
  expect(editions.length).toBeGreaterThanOrEqual(800);
  expect(new Set(editions.map((b) => b.id)).size).toBe(editions.length);
  for (const section of collections) expect(section.length % 10).toBe(0);
  const dir = resolve(process.cwd(), 'public/garden/books');
  for (const b of editions) {
    if (b.illustrated) {
      const spreads = JSON.parse(readFileSync(resolve(dir, 'pictures/' + b.id + '.json'), 'utf8'));
      expect(spreads.length).toBeGreaterThan(20);
      for (const [src] of spreads)
        expect(readFileSync(resolve(dir, 'pictures/' + src)).readUInt16BE(0)).toBe(0xffd8);
      continue;
    }
    const text = b.compressed
      ? gunzipSync(readFileSync(resolve(dir, 'editions/' + b.id + '.bin'))).toString()
      : readFileSync(resolve(dir, b.id + '.txt'), 'utf8');
    if (text.length < 1200 || /<!DOCTYPE|END OF (?:THIS|THE) PROJECT GUTENBERG|�/i.test(text))
      throw Error('Invalid edition ' + b.id);
  }
  for (const author of [
    'Shakespeare',
    'Einstein',
    'Newton',
    'Tesla',
    'Plato',
    'Curie',
    'Kant',
    'Babbage',
    'Darwin',
    'Faraday',
  ])
    expect(editions.some((b) => b.author.includes(author))).toBe(true);
});
test('the path, aisle and gaps between all eight cases are walkable', () => {
  const accessible = (x, z) => {
    const p = at(x, z);
    return clear(p.x, p.z);
  };
  for (let z = 18; z > -10; z -= 0.25) expect(accessible(0, z)).toBe(true);
  for (const shelf of shelves) {
    for (let i = 0; i <= 5.5; i += 0.25) expect(accessible(Math.sign(shelf.x) * i, shelf.z + 1.8)).toBe(true);
    expect(accessible(shelf.x, shelf.z)).toBe(false);
  }
  const s = startState();
  visit(s, library, 'bike');
  const input = { ...newInputs(), forward: true };
  for (let j = 0; j < 180; j++) step(s, input, 1 / 60, move);
  expect(s.mode).toBe('walk');
  expect(findLibraryAction(s).area).toBe('inside');
  mount(s);
  expect(s.mode).toBe('walk');
});
test('each title can be focused and selected from its bay', () => {
  for (const b of editions) {
    const s = walk(b.shelf.x, b.shelf.z + 2.3);
    displayEdition(s, b);
    const dest = at(b.x, b.z);
    s.yaw = heading(s, dest);
    s.pitch = 0.077 + Math.atan2(b.y - 1.82, Math.hypot(s.x - dest.x, s.z - dest.z));
    expect(findLibraryAction(s)?.book?.id).toBe(b.id);
    expect(shelfStep(shelfStep(b, 1), -1)).toBe(b);
  }
});
test('reading suspends movement and standing preserves the book and restores the aisle position', () => {
  for (const seat of desks) {
    const s = walk(seat.x - Math.sin(seat.angle) * 1.1, seat.z + Math.cos(seat.angle) * 1.1);
    const origin = { x: s.x, z: s.z, yaw: s.yaw };
    s.volume = books[12];
    expect(findLibraryAction(s)?.seat).toBe(seat);
    sitAtDesk(s, seat);
    step(s, { ...newInputs(), forward: true }, 1 / 60, move);
    expect(s.x).toBeCloseTo(at(seat.x, seat.z).x);
    standFromDesk(s);
    expect(s).toMatchObject({ ...origin, volume: books[12], reading: null });
    enterLibrary(s);
    expect(s.volume).toBeNull();
  }
});
test('reflow keeps every word and bookmarks remain on the visible spread', () => {
  const text =
    'CHAPTER I\r\n\r\nA world of wonderful stories, in a verylongunbrokenword.\n\nCHAPTER II\n\nNow we can read again.';
  for (const width of [5, 11, 30]) {
    const { pages, chapters } = paginate(text, width, 2, () => 1);
    const rows = pages.flatMap((p) => p.lines.map((l) => l.row));
    expect(rows.every((row) => row.length <= width)).toBe(true);
    expect(rows.join('').replace(/\s/g, '')).toBe(text.replace(/\s/g, ''));
    expect(chapters.length).toBe(2);
    for (const [i, page] of pages.entries()) {
      expect(pageAt(pages, page.offset, 2)).toBe(i - (i % 2));
      expect(text.slice(page.offset).startsWith(page.lines[0].row)).toBe(true);
    }
  }
});
test('assisted walks clear the furnishings, face every selected book, and lead to reading seats', () => {
  const s = walk(0, 10.25);
  const input = newInputs();
  function travel(book) {
    s.libraryWalk = libraryRoute(s, book, clear);
    expect(s.libraryWalk).toBeTruthy();
    let safe = true;
    for (let i = 0; i < 1200 && s.libraryWalk; i++) {
      step(s, input, 1 / 60, move);
      if (!clear(s.x, s.z)) safe = false;
    }
    expect(safe).toBe(true);
    expect(s.libraryWalk).toBeNull();
  }
  for (const shelf of shelves) {
    const b = books[shelf.index * 10 + 2];
    travel(b);
    expect(findLibraryAction(s)?.book).toBe(b);
    s.volume = b;
    travel();
    expect(findLibraryAction(s).action).toBe('sit');
    s.volume = null;
  }
  s.libraryWalk = libraryRoute(s, books[1], clear);
  step(s, { ...input, left: true }, 1 / 60, move);
  expect(s.libraryWalk).toBeNull();
});

test('the 3D picking ray hits the correct cover, removes it and restores the same slot', () => {
  const scene = new T.Scene();
  const mat = new T.MeshStandardMaterial();
  const { hall } = makeLandmarks(
    scene,
    { maps: { lawn: null, gravel: null }, wood: mat, sand: mat, rock: mat, stone: mat },
    { dusk: { value: 0 } },
    { colliders: [], lanterns: [] },
  );
  const camera = new T.PerspectiveCamera();
  const update = (s) => {
    hall.update(s, camera, 1 / 60, true, 0);
    scene.updateMatrixWorld(true);
  };
  for (const b of editions) {
    const s = walk(b.shelf.x, b.shelf.z + 2.3);
    displayEdition(s, b);
    const target = at(b.x, b.z);
    const origin = new T.Vector3(s.x, library.base + 1.82, s.z);
    const vector = new T.Vector3(target.x, library.base + b.y, target.z).sub(origin).normalize();
    const ray = new T.Raycaster(origin, vector, 0, 3);
    update(s);
    expect(hall.pick(ray, s)?.book).toBe(b);
    s.volume = b;
    update(s);
    s.volume = null;
    expect(hall.pick(ray, s)).toBeNull();
    update(s);
    expect(hall.pick(ray, s)?.book).toBe(b);
  }
  hall.dispose();
});

// The artwork is covered by browser checks. Geometry and raycasts use real Three objects.
jest.mock('./bindings', () => {
  const texture = () => new (require('three').Texture)({});
  return { canvasMap: texture, shelfMap: texture, signMap: texture };
});
test('verse preserves line breaks and only the structural headings go in the jump list', () => {
  const drama = paginate(
    'ACT I\nScene I. Elsinore.\nHAMLET.\nFirst line\nSecond line\nHORATIO.\nA reply.',
    80,
    12,
    () => 1,
    'play',
  );
  expect(drama.chapters.map((c) => c.name)).toEqual(['ACT I', 'Scene I. Elsinore.']);
  expect(drama.pages[0].lines).toHaveLength(7);
  const verse = paginate('THE SONNETS\nI\nFirst line\nII\nNext line', 80, 12, () => 1, 'sonnets');
  expect(verse.chapters.map((c) => c.name)).toEqual(['I', 'II']);
});
