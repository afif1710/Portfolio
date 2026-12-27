import { destinations, docks, entrance, library, launchField, route, stops } from './layout';
import { crossing, startState, instrument } from './motion';
import { directions, mapFit, placePins, project, magnify, searchPlaces, sections } from './mapView';

test('all destinations are searchable by name, subject and common aliases', () => {
  for (const t of destinations) expect(searchPlaces(t.title)).toContain(t);
  expect(searchPlaces('books')).toContain(library);
  expect(searchPlaces('RÉSUMÉ')[0].id).toBe('cv');
  expect(searchPlaces('Projects')).toEqual(stops.slice(5));
  expect(searchPlaces('dock')).toEqual(docks);
  expect(searchPlaces('xyzzy')).toEqual([]);
});

test('distance sorting follows the same paths as guidance, including after a flight', () => {
  const visitor = instrument(startState());
  for (const hud of [visitor, { ...visitor, x: 127, z: -109, mode: 'bike' }, { ...visitor, altitude: 15 }]) {
    const routes = directions(hud);
    const start = hud.altitude != null ? launchField : hud;
    for (const p of destinations) {
      const { track, here, meters } = routes.get(p);
      if (!here)
        expect(track.map((q) => [q.x, q.z])).toEqual([start, ...route(start, p)].map((q) => [q.x, q.z]));
      expect(meters).toBeGreaterThanOrEqual(0);
    }
  }
});
test('boat guidance is available only to the four landings', () => {
  const hud = { ...instrument(startState()), mode: 'boat', x: 5, z: -7 };
  const routes = directions(hud);
  for (const p of destinations) {
    const { meters, track } = routes.get(p);
    if (docks.includes(p)) {
      expect(meters).toBeGreaterThan(0);
      expect(track).toEqual([hud, ...crossing(hud, p)]);
    } else {
      expect(track).toEqual([]);
      expect(meters).toBeNull();
    }
  }
});
test('zoom keeps its anchor in place and the highlighted destination clears the visitor', () => {
  const point = stops[0];
  for (const [w, h] of [
    [320, 231],
    [390, 372],
    [826, 602],
    [1320, 850],
  ]) {
    const camera = mapFit(w, h, [entrance, point]);
    const pos = project(camera, w, h, point);
    const zoomed = magnify(camera, 1.25, w, h, pos.x, pos.y);
    expect(project(zoomed, w, h, point).x).toBeCloseTo(pos.x);
    expect(project(zoomed, w, h, point).y).toBeCloseTo(pos.y);
    const pins = placePins(camera, w, h, point, point, sections.Portfolio, docks);
    expect(pins[0].p).toBe(point);
    expect(Math.hypot(pins[0].x - pos.x, pins[0].y - pos.y)).toBeGreaterThan(26);
  }
});
