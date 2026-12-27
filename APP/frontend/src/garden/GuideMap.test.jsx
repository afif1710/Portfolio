import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import GuideMap from './GuideMap';
import { docks, library } from './layout';
import { instrument, startState } from './motion';

const observer = global.ResizeObserver;
let container, root, go;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  global.ResizeObserver = class {
    observe() {}
    disconnect() {}
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  go = jest.fn();
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  global.ResizeObserver = observer;
  localStorage.removeItem('garden.savedPlaces');
  delete global.IS_REACT_ACT_ENVIRONMENT;
});
function Preview({ afloat = false }) {
  const [selected, select] = useState(afloat ? docks[1].id : 'about');
  const [hud] = useState(() => {
    const state = startState();
    if (afloat) Object.assign(state, { mode: 'boat', x: 2, z: -3 });
    return instrument(state);
  });
  return <GuideMap hud={hud} selected={selected} select={select} go={go} ready close={() => {}} />;
}
const get = (selector) => container.querySelector(selector);
const click = (selector) => act(() => get(selector).click());

test('search updates both route actions, including before a destination row is clicked', () => {
  act(() => root.render(<Preview />));
  expect(get('.map-place strong').textContent).toBe('About me');
  const input = get('input[type="search"]');
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'books');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(get('.map-place strong').textContent).toBe(library.title);
  click('.itinerary .dark');
  click('.itinerary .outline');
  expect(go.mock.calls).toEqual([[library, 'guide'], [library, 'go']]);
  click('.map-place button');
  click('[aria-label="Clear search"]');
  click('[aria-label="Saved places"]');
  expect(get('.map-place strong').textContent).toBe(library.title);
  expect(container.querySelectorAll('.map-places button')).toHaveLength(1);
});

test('a visitor on the pond can auto row or go ashore to the library', () => {
  act(() => root.render(<Preview afloat />));
  click('.itinerary .outline');
  expect(go).toHaveBeenCalledWith(docks[1], 'cross');
  click('.atlas-head button:nth-child(2)');
  expect(get('.itinerary .dark')).toBeNull();
  click('.itinerary .outline');
  expect(go).toHaveBeenCalledWith(library, 'go');
});
