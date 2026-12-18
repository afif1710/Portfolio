import React, { useEffect, useRef } from 'react';
import * as T from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { createEvening } from './night';
import { linePaths } from './lanterns';
import { woodedHills } from './hills';
import { createDucks } from './ducks';
import { createWildlife } from './wildlife';
import { createTrees } from './trees';
import { createBotany } from './botany';
import { createMeadow } from './meadow';
import { createCraft } from './craft';
import { createCollision } from './collision';
import { makeGrounds, surfaceMaterials } from './grounds';
import { makeStructures } from './structures';
import { clamp, height, layout, walkingHeight } from './layout';
import { damp, impactMotion, instrument, step } from './motion';

function closestLabel(trees, flowers, s, camera, vec, previous) {
  let best = Infinity,
    plant;
  camera.updateMatrixWorld();
  for (const labels of [trees.labels, flowers.nearbyLabels(s.x, s.z)])
    for (const item of labels) {
      const dx = s.x - item.x,
        dz = s.z - item.z,
        d = dx * dx + dz * dz;
      if (d > 67 || d < 0.36) continue;
      vec.set(item.x, item.y, item.z).project(camera);
      if (vec.z > 1 || vec.z < 0 || Math.abs(vec.x) > 0.7 || vec.y < -0.42 || vec.y > 0.57) continue;
      const cost =
        d * 0.07 + vec.x * vec.x + 0.6 * (vec.y + 0.04) ** 2 - (item === previous?.anchor ? 0.14 : 0);
      if (cost < best) {
        plant = { name: item.name, anchor: item };
        best = cost;
      }
    }
  return plant;
}

function World({ game }) {
  const { scene, gl, camera, setDpr } = useThree();
  const world = useRef(null);
  useEffect(() => {
    const compact = window.matchMedia('(pointer: coarse), (max-width: 780px)').matches;
    gl.toneMapping = T.ACESFilmicToneMapping;
    // TextureLoader returns stable handles immediately. Configure them before
    // their first GPU upload and build geometry while the images are in flight.
    const manager = new T.LoadingManager();
    const textures = new Promise((resolve, reject) => {
      manager.onLoad = resolve;
      manager.onError = (url) => reject(new Error('Could not load ' + url));
    });
    const loader = new T.TextureLoader(manager);
    const materials = surfaceMaterials(loader),
      grounds = makeGrounds(scene, materials, gl);
    const trees = createTrees(T, scene, layout, compact, loader);
    woodedHills(scene, trees.grove, materials.maps.lawn, grounds.dusk);
    trees.shadeGround(grounds.field);
    const structures = makeStructures(scene, materials, grounds.field);
    const ducks = createDucks(scene);
    const updateLights = linePaths(scene, structures, trees.colliders);
    const flowers = createBotany(T, scene, layout, trees.colliders, structures.lanterns),
      craft = createCraft(T, scene, layout);
    flowers.shadeGround(grounds.field);
    const meadow = createMeadow(scene, grounds.field, compact);
    const pointer = new T.Vector2(),
      ray = new T.Raycaster();
    const screens = structures.displays.map((entry) => entry.screen);
    game.pick = (x, y) => {
      const bounds = gl.domElement.getBoundingClientRect();
      pointer.set((2 * (x - bounds.left)) / bounds.width - 1, 1 - (2 * (y - bounds.top)) / bounds.height);
      ray.setFromCamera(pointer, camera);
      ray.far = 11;
      if (game.s.mode === 'walk' && ray.intersectObject(craft.bike, true).length) return 'bike';
      if (game.s.mode !== 'boat' && ray.intersectObject(craft.boat, true).length) return 'boat';
      const hit = ray.intersectObjects(screens, false)[0];
      if (hit) return structures.displays[screens.indexOf(hit.object)].p.id;
      return '';
    };
    let gone = false,
      lighting,
      wildlife;
    const collision = createCollision([...trees.colliders, ...structures.colliders]);
    game.clear = collision.clear;
    // Signs are generated locally and can upload while the images decode.
    structures.prepareSigns(gl);
    Promise.all([textures, flowers.ready])
      .then(() => {
        if (gone) return;
        wildlife = createWildlife(scene, trees, flowers, compact, structures.feeders);
        trees.bakeShade(gl);
        lighting = createEvening(scene, grounds, structures);
        lighting.update(game.night, game.reduced, 1.2);
        // Prepare offscreen materials too. Otherwise the first turn toward
        // a display, the bicycle or the opposite bank can stall mid-stroke.
        grounds.prepareMirror();
        gl.compile(scene, camera);
        world.current = {
          trees,
          grounds,
          flowers,
          meadow,
          lighting,
          wildlife,
          updateLights,
          ducks,
          craft,
          structures,
          collision,
          vec: new T.Vector3(),
          frames: 0,
          elapsed: 0,
          report: -1,
          dim: compact,
          focus: 0,
          walk: 0,
          framesTotal: 0,
          compact,
        };
      })
      .catch(() => {
        if (!gone) game.failed();
      });
    const lost = () => game.failed();
    const el = gl.domElement;
    el.addEventListener('webglcontextlost', lost);
    return () => {
      gone = true;
      el.removeEventListener('webglcontextlost', lost);
      world.current = null;
      game.pick = null;
      game.clear = null;
      lighting?.dispose();
      wildlife?.dispose();
      ducks.dispose();
      for (const item of [grounds, flowers, meadow, trees, craft, structures]) item.dispose();
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        o.geometry?.dispose();
        o.material?.dispose();
      });
      scene.clear();
    };
  }, [game, gl, scene, camera]);
  useFrame((state, delta) => {
    const w = world.current;
    if (!w || document.hidden) return;
    if (w.width !== state.size.width || w.height !== state.size.height) {
      w.width = state.size.width;
      w.height = state.size.height;
      // Scale the scene independently of the crisp, native-resolution text and map.
      w.dpr = Math.min(
        window.devicePixelRatio,
        1.6,
        Math.sqrt((w.compact ? 930000 : 1650000) / Math.max(1, w.width * w.height)),
      );
      w.travelScale = null;
      w.frames = w.elapsed = w.fastWindows = 0;
      game.resolution = w.dpr;
      setDpr(game.resolution);
    }
    const { s, input } = game,
      // Long rendering stalls mustn't throw the boat through a turn.
      dt = Math.min(s.mode === 'boat' ? 1 / 15 : 0.083, delta),
      portrait = camera.aspect < 0.83;
    if (game.active) {
      const substeps = Math.ceil(dt / 0.022) || 1;
      for (let i = 0; i < substeps; i++) step(s, input, dt / substeps, w.collision.move);
    } else s.time += dt;
    const bike = s.mode === 'bike',
      boat = s.mode === 'boat';
    const moving = game.active && !game.reduced;
    const ground = walkingHeight(s.x, s.z),
      hill = walkingHeight(s.x + Math.sin(s.yaw), s.z - Math.cos(s.yaw)) - ground;
    // The seated view shares the hull's rigid frame. Keep the horizon level
    // throughout a stroke, including while coasting or turning.
    const bob =
      moving && !boat
        ? bike
          ? (0.009 * Math.sin(s.time * 5) * s.speed) / 6
          : 0.028 * Math.sin(w.walk) * Math.min(1, Math.abs(s.speed))
        : 0;
    w.walk += s.speed * dt * 4.8;
    // Settle to the cushion at eye height. A map jump resets the offset
    // immediately so the view never sweeps through a wall or a railing.
    const seatDrop = s.seated ? 0.8 - s.seated.seatHeight : 0;
    const inAisle = w.lastSeat && Math.hypot(s.x - w.lastSeat.center.x, s.z - w.lastSeat.center.z) < 2;
    w.drop = game.reduced || !(s.seated || inAisle) ? seatDrop : damp(w.drop || 0, seatDrop, 8, dt);
    if (s.seated || !inAisle || w.drop < 0.001) w.lastSeat = s.seated;
    const y =
      (boat ? 0.98 : ground + (bike ? 1.55 : 1.64)) + (portrait && (bike || boat) ? 0.14 : 0) + bob - w.drop;
    const back = game.intro ? clamp(4.45 / camera.aspect - 7, 0, 9) : portrait && (bike || boat) ? 0.145 : 0;
    camera.position.set(s.x - Math.sin(s.yaw) * back, y, s.z + Math.cos(s.yaw) * back);
    // Filter coarse pointer samples while rowing without delaying steering.
    const easeLook = boat && w.aboard && !game.reduced;
    w.look = easeLook ? damp(w.look, s.look, 14, dt) : s.look;
    w.pitch = easeLook ? damp(w.pitch, s.pitch, 14, dt) : s.pitch;
    w.aboard = boat;
    let pitch = game.intro
      ? 0.085
      : (boat || bike ? -0.12 : -0.077) + w.pitch + (boat || s.seated ? 0 : clamp(hill, -0.18, 0.18) * 0.65);
    const deflection = bike && moving ? s.deflection : 0;
    let yaw = s.yaw + w.look + deflection;
    if (s.focus) {
      const p = s.focus;
      w.focus = game.reduced ? 1 : damp(w.focus, 1, 6, dt);
      const dist = clamp(1.24 / Math.min(camera.aspect, 1.6) + 0.81, 2.21, 5.4);
      camera.position.lerp(
        w.vec.set(
          p.deskX - dist * Math.sin(p.yaw),
          height(p.deskX, p.deskZ) + 1.81,
          p.deskZ + dist * Math.cos(p.yaw),
        ),
        w.focus,
      );
      yaw = p.yaw;
      pitch = -0.014;
    } else w.focus = 0;
    const fov = game.intro ? (portrait ? 72 : 61) : portrait ? 80 : 65;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const compression = bike && moving ? impactMotion(s) : 0;
    camera.rotation.set(
      pitch - compression * 0.035,
      -yaw,
      bike && moving ? (-s.steer * 0.062 * s.speed) / 6 : 0,
      'YXZ',
    );
    w.trees.update(s.time, s, camera);
    w.flowers.update(s.time, s, camera);
    w.meadow.update(s.time, camera);
    w.craft.update(s.time, s, camera, compression, deflection);
    w.structures.update(s);
    w.updateLights(s, camera);
    w.lighting.update(game.night, game.reduced, Math.min(delta, 0.1));
    w.grounds.update(s.time, s, w.dim, camera, w.craft.impacts);
    w.ducks.update(s.time, s, game.reduced);
    w.wildlife.update(s.time, camera, w.grounds.dusk.value, game.reduced);
    game.audio?.update(w);
    // Take ownership of the frame so the GPU never renders incomplete geometry.
    gl.render(scene, camera);
    if (++w.framesTotal === 2) game.ready();
    if (s.time - w.report > 0.105 && game.active) {
      const hud = instrument(s);
      if (game.names && !s.focus && !hud.near)
        hud.plant = closestLabel(w.trees, w.flowers, s, camera, w.vec, w.label);
      w.label = hud.plant;
      game.report(hud);
      w.report = s.time;
    }
    // Keep the marker pinned to the stem between lower-frequency HUD updates.
    if (game.marker.current && w.label) {
      const p = w.label.anchor;
      const screen = w.vec.set(p.x, p.y, p.z).project(camera);
      const x = clamp((0.5 + screen.x * 0.5) * w.width, 90, w.width - 90);
      const y = (0.5 - screen.y * 0.5) * w.height;
      game.marker.current.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-125%)';
    }
    // A stationary exhibit needs crisp text even when the path needed a
    // lower render scale. Keep the previous travel budget for the way back.
    if (s.focus) {
      if (w.focus > 0.96 && w.travelScale == null) {
        w.travelScale = game.resolution;
        game.resolution = w.dpr;
        setDpr(w.dpr);
      }
      return;
    }
    if (w.travelScale != null) {
      game.resolution = w.travelScale;
      w.travelScale = null;
      setDpr(game.resolution);
      w.frames = w.elapsed = 0;
    }
    if (w.framesTotal < 7 || delta > 0.25 || (!game.active && !game.intro)) return;
    w.elapsed += delta;
    w.frames++;
    if (w.elapsed > 1.15) {
      const fps = w.frames / w.elapsed;
      // Buffer reallocations can interrupt a turn. Recover resolution at rest.
      const travelling = Math.abs(s.speed) > 0.1 || Math.abs(s.steer) > 0.05 || s.dragging;
      // React quickly to a heavy scene but wait for sustained headroom
      // before reallocating larger buffers. Don't change the planting radii.
      w.fastWindows = fps > 57 ? (w.fastWindows || 0) + 1 : 0;
      // Let a small or integrated GPU spend more of its frame on motion
      // when necessary, while keeping the map, controls and reading view sharp.
      const floor = w.dpr * (w.compact ? 0.7 : 0.66);
      if (fps < 49 && state.viewport.dpr > floor + 0.01) {
        w.dim = true;
        game.resolution = Math.max(floor, state.viewport.dpr * clamp(Math.sqrt(fps / 55), 0.77, 0.93));
        setDpr(game.resolution);
      } else if (!travelling && w.fastWindows >= 4 && state.viewport.dpr < w.dpr) {
        game.resolution = Math.min(w.dpr, state.viewport.dpr * 1.08);
        w.fastWindows = 0;
        if (game.resolution === w.dpr) w.dim = w.compact;
        setDpr(game.resolution);
      }
      w.elapsed = 0;
      w.frames = 0;
    }
  }, 1);
  return null;
}

function Scene({ game, paused }) {
  return (
    <Canvas
      shadows={{ type: T.PCFSoftShadowMap, autoUpdate: false }}
      frameloop={paused ? 'demand' : 'always'}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      dpr={game.resolution || 1}
      camera={{ fov: 61, near: 0.035, far: 1550, position: [0, 3.4, 125] }}
    >
      <World game={game} />
    </Canvas>
  );
}
export default React.memo(Scene);
