import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import Garden from './Garden';

let mockGame;
jest.mock('./Scene', () => ({ game }) => {
  mockGame = game;
  return null;
});
jest.mock('./sound', () => ({ soundEnabled: () => false }));
jest.mock('./GuideMap', () => ({ __esModule: true, default: () => null, MiniMap: () => null }));
jest.mock('./Portfolio', () => () => null);

const matchMedia = window.matchMedia;
let root, container;
beforeEach(async () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = () => ({ matches: false });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root.render(<Garden />));
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.history.replaceState(null, '', '/');
  window.matchMedia = matchMedia;
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

test('the entrance accepts a choice before the 3D world is ready and honours the last tap', () => {
  const [bike, walk] = container.querySelectorAll('.arrival .actions button');
  expect(bike.textContent).toBe('Ride a bicycle');
  expect(walk.textContent).toBe('Explore on foot');
  act(() => bike.click());
  expect(bike.getAttribute('aria-busy')).toBe('true');
  expect(mockGame.active).toBe(false);
  act(() => walk.click());
  expect(walk.getAttribute('aria-busy')).toBe('true');
  expect(bike.getAttribute('aria-busy')).toBe('false');
  act(() => mockGame.ready());
  expect(mockGame.active).toBe(true);
  expect(mockGame.s.mode).toBe('walk');
  expect(container.querySelector('.arrival')).toBeNull();
});

test('a portfolio link cancels a pending ride and keeps the reader on their page', () => {
  act(() => container.querySelector('.arrival .actions button').click());
  act(() => container.querySelector('.quick-links a').click());
  act(() => mockGame.ready());
  expect(window.location.hash).toBe('#projects');
  expect(mockGame.intro).toBe(true);
  expect(mockGame.active).toBe(false);
});

test('weather options apply while loading and Escape returns to the same ride', () => {
  expect(container.querySelector('.tools [role="switch"]')).toBeNull();
  const toggle = container.querySelector('.climate-open');
  const pick = (id) => act(() => container.querySelector('[data-option="' + id + '"]').click());
  act(() => toggle.click());
  pick('winter');
  pick('rain');
  expect(container.querySelector('[data-option="rain"]').textContent).toBe('Snow');
  pick('gold');
  expect(mockGame.choice).toEqual({ season: 'winter', weather: 'rain', light: 'gold' });
  act(() => toggle.click());
  act(() => mockGame.ready());
  act(() => container.querySelector('.arrival .actions button').click());
  expect(mockGame.active).toBe(true);
  act(() => toggle.click());
  expect(mockGame.active).toBe(false);
  pick('night');
  expect(mockGame.night).toBe(true);
  act(() =>
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true })),
  );
  expect(document.activeElement).toBe(toggle);
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyN', key: 'n', bubbles: true })));
  expect(mockGame.choice).toEqual({ season: 'winter', weather: 'rain', light: 'day' });
  expect(mockGame.active).toBe(true);
  expect(mockGame.s.mode).toBe('bike');
});
