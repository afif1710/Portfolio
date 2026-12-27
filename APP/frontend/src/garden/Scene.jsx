import {libraryObstacles} from './library';
import { buttons, hitControl } from './demos';
import { makeLandmarks } from './landmarks';
import { createClimate } from './climate';
import { createAtmosphere } from './atmosphere';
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
import { clamp, height, layout, walkingHeight, launchField } from './layout';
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

function yieldToBrowser() {
  return window.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));
}

function World({ game }) {
  const { scene, gl, camera, setDpr } = useThree();
  const world = useRef(null);
  useEffect(() => {
    const compact = window.matchMedia('(pointer: coarse), (max-width: 780px)').matches;
    gl.toneMapping = T.ACESFilmicToneMapping;
    let gone = false;
    const resources = [];
    function keep(resource) {
      resources.push(resource);
      return resource;
    }

    // Give the entrance, touch events and navigation a turn between
    // the CPU-heavy parts of building the garden, even on a slow device.
    async function build() {
      const manager = new T.LoadingManager();
      // Keep the batch open across yields, even if the first maps are cached.
      manager.itemStart('garden');
      let loadError;
      const textures = new Promise((resolve) => {
        manager.onLoad = resolve;
        manager.onError = (url) => {
          loadError = new Error('Could not load ' + url);
        };
      });
      const loader = new T.TextureLoader(manager);
      const climate = keep(createClimate());
      climate.update(game.choice, 0, game.reduced, game.onSky);
      const materials = surfaceMaterials(loader);
      const grounds = keep(makeGrounds(scene, materials, gl, climate));
      await yieldToBrowser();
      if (gone) return;
      const trees = keep(createTrees(T, scene, layout, compact, loader));
      const hills = woodedHills(
        scene,
        trees.grove,
        materials.maps.lawn,
        materials.maps.rock,
        grounds.dusk,
        climate,
      );
      trees.shadeGround(grounds.field);
      await yieldToBrowser();
      if (gone) return;
      const structures = keep(makeStructures(scene, materials, grounds.field));
      const landmarks = makeLandmarks(scene, materials, grounds, structures);
      keep(landmarks.hall);
      const ducks = keep(createDucks(scene));
      const updateLights = linePaths(scene, structures, trees.colliders);
      await yieldToBrowser();
      if (gone) return;
      const craft = keep(createCraft(T, scene, layout));
      const flowers = keep(createBotany(T, scene, layout, trees.colliders, structures.lanterns));
      manager.itemEnd('garden');
      flowers.shadeGround(grounds.field);
      const meadow = keep(createMeadow(scene, grounds.field, compact));
      const pointer = new T.Vector2(),
        ray = new T.Raycaster();
      const screens = structures.displays.map((entry) => entry.screen);
      game.pick = (x, y) => {
        const bounds = gl.domElement.getBoundingClientRect();
        pointer.set((2 * (x - bounds.left)) / bounds.width - 1, 1 - (2 * (y - bounds.top)) / bounds.height);
        ray.setFromCamera(pointer, camera);
        ray.far = 11;
        const selection=landmarks.hall.pick(ray,game.s);
        if(selection)return selection;
        if (game.s.demo) {
          const screen = structures.displays.find((entry) => entry.p === game.s.focus)?.screen;
          const contact = screen && ray.intersectObject(screen, false)[0];
          return contact ? hitControl(contact.uv) : -1;
        }
        if (game.s.mode === 'walk' && ray.intersectObject(craft.bike, true).length) return 'bike';
        if (game.s.mode !== 'boat' && ray.intersectObject(craft.boat, true).length) return 'boat';
        const hit = ray.intersectObjects(screens, false)[0];
        if (hit) return structures.displays[screens.indexOf(hit.object)].p.id;
        return '';
      };

      const collision = createCollision([...trees.colliders, ...structures.colliders,...libraryObstacles()]);
      game.clear = collision.clear;
      const [, leafMap] = await Promise.all([textures, flowers.ready]);
      if (gone) return;
      if (loadError) throw loadError;
      meadow.setLeafMap(leafMap);
      const wildlife = keep(createWildlife(scene, trees, flowers, compact, structures.feeders));
      await yieldToBrowser();
      if (gone) return;
      const atmosphere = createAtmosphere(scene, climate, grounds.dusk, trees, compact, grounds.lampMap);
      trees.bakeShade(gl, climate);
      const lighting = keep(createEvening(scene, grounds, structures));
      lighting.update(game.night, game.reduced, 1.2, true);
      await yieldToBrowser();
      if (gone) return;
      // Queue the entrance first. A material used by several batches needs
      // just one warm-up per geometry layout, including the mirror camera.
      structures.update(game.s);
      craft.update(game.s.time, game.s, camera);
      const visible = new Set();
      scene.traverseVisible((object) => visible.add(object));
      const gate = new T.Group(),
        later = new T.Group();
      const prepared = new Set();
      function queue(object, group) {
        const material = object.material;
        if (!material) return;
        const key = [
          material.id,
          !!object.isInstancedMesh,
          !!object.instanceColor,
          !!object.geometry.attributes.tangent,
          object.layers.mask,
        ].join('/');
        if (prepared.has(key)) return;
        prepared.add(key);
        group.children.push(object);
      }
      for (const object of visible) queue(object, gate);
      scene.traverse((object) => {
        if (!visible.has(object)) queue(object, later);
      });
      const compile = (group) => {
        grounds.prepareMirror(group);
        gl.compile(group, camera, scene);
      };
      compile(gate);
      const programs = gl.info.programs?.slice() ?? [];
      await yieldToBrowser();
      if (gone) return;
      structures.prepareSigns(gl);
      // Screens are populated on approach. Uploading all those empty canvases
      // now would allocate their full backing textures before the first frame.
      const maps = new Set();
      for (const { material } of gate.children) {
        if (material.map?.image && !material.map.isCanvasTexture && !material.map.isRenderTargetTexture)
          maps.add(material.map);
        if (material.normalMap?.image) maps.add(material.normalMap);
      }
      let last = performance.now();
      for (const map of maps) {
        gl.initTexture(map);
        if (performance.now() - last > 16) {
          await yieldToBrowser();
          if (gone) return;
          last = performance.now();
        }
      }
      compile(later);
      // Avoid blocking clicks on the first synchronous uniform lookup. Fall
      // back to normal rendering when the driver cannot report completion.
      if (gl.extensions.has('KHR_parallel_shader_compile')) {
        const deadline = performance.now() + 5000;
        while (performance.now() < deadline && programs.some((program) => program.isReady?.() === false)) {
          await new Promise((resolve) => setTimeout(resolve, 16));
          if (gone) return;
        }
      }
      world.current = {
        climate,
        hills,
        atmosphere,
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
        landmarks,
        collision,
        vec: new T.Vector3(),
        frames: 0,
        elapsed: 0,
        report: -1,
        dim: compact,
        focus: 0,
        walk: 0,
        framesTotal: 0,
        deskTime: 0,
        pressure: 0,
        constrained: false,
        compact,
      };
    }
    build().catch(() => {
      if (!gone) game.failed();
    });
    const lost = () => {
      gone = true;
      game.failed();
    };
    const el = gl.domElement;
    el.addEventListener('webglcontextlost', lost);
    return () => {
      gone = true;
      el.removeEventListener('webglcontextlost', lost);
      world.current = null;
      game.pick = null;
      game.clear = null;
      for (const resource of resources.reverse()) resource.dispose();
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
    // Once the camera has settled at the desk, leave frame budget for the
    // native-resolution paper curl. Only the distant scenery runs at 30 Hz.
    // Carry time forward so weather, wildlife and ambient sounds stay in sync.
    if (game.s.reading && w.drop > 0.388 && w.width === state.size.width && w.height === state.size.height) {
      w.deskTime += delta;
      if (w.deskTime < 1 / 30 - 0.001) return;
      delta = w.deskTime;
    }
    w.deskTime = 0;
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
      w.constrained = false;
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
    const seatDrop = s.reading?.seat ? .392:s.seated ? 0.8 - s.seated.seatHeight : 0;
    const inAisle = w.lastSeat && Math.hypot(s.x - w.lastSeat.center.x, s.z - w.lastSeat.center.z) < 2;
    w.drop = game.reduced || !(s.reading||s.seated || inAisle) ? seatDrop : damp(w.drop || 0, seatDrop, 8, dt);
    if (s.seated || !inAisle || w.drop < 0.001) w.lastSeat = s.seated;
    const y = s.flight
      ? launchField.base + 1.83 + s.flight.altitude
      : (boat ? 0.98 : ground + (bike ? 1.55 : 1.64)) +
        (portrait && (bike || boat) ? 0.14 : 0) +
        bob -
        w.drop;
    const back = s.flight
      ? -0.79
      : game.intro
        ? clamp(4.45 / camera.aspect - 7, 0, 9)
        : portrait && (bike || boat)
          ? 0.145
          : 0;
    camera.position.set(s.x - Math.sin(s.yaw) * back, y, s.z + Math.cos(s.yaw) * back);
    // Filter coarse pointer samples while rowing without delaying steering.
    const easeLook = boat && w.aboard && !game.reduced;
    w.look = easeLook ? damp(w.look, s.look, 14, dt) : s.look;
    w.pitch = easeLook ? damp(w.pitch, s.pitch, 14, dt) : s.pitch;
    w.aboard = boat;
    let pitch = game.intro
      ? 0.085
      : (boat || bike ? -0.12 : -0.077) + w.pitch + (boat || s.seated ? 0 : clamp(hill, -0.18, 0.18) * 0.65);
    if (s.flight) pitch = w.pitch - 0.06 - (0.3 * s.flight.altitude) / 64;
    const deflection = bike && moving ? s.deflection : 0;
    let yaw = s.yaw + w.look + deflection;
    if (s.focus) {
      const p = s.focus;
      w.focus = game.reduced ? 1 : damp(w.focus, 1, 6, dt);
      const dist = Math.max(2.15, 1.36 / ((portrait ? 0.839 : 0.637) * camera.aspect) + 0.076);
      camera.position.lerp(
        w.vec.set(
          p.deskX - dist * Math.sin(p.yaw),
          height(p.deskX, p.deskZ) + 1.71,
          p.deskZ + dist * Math.cos(p.yaw),
        ),
        w.focus,
      );
      yaw = p.yaw;
      pitch = portrait ? -0.02 : -0.048;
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
    const tick = Math.min(delta, 0.1);
    const changing = w.climate.update(game.choice, tick, game.reduced, game.onSky);
    w.climate.follow(s, tick, game.reduced);
    w.hills(camera);
    // On a slow GPU, blend toward the lighter distant meshes while in
    // motion. Keep close-ups intact and restore detail when stopping.
    const travelling = Math.abs(s.speed) > 0.1 || Math.abs(s.steer) > 0.05 || s.dragging;
    const target = w.constrained && travelling && !s.focus && !s.reading ? 1 : 0;
    w.pressure = damp(w.pressure, target, target ? 3 : 1.8, tick);
    w.trees.update(s.time, s, camera, w.climate.seasons.w, w.pressure);
    w.flowers.update(s.time, s, camera, w.climate.seasons.w, w.pressure);
    w.meadow.update(s.time, camera, w.pressure);
    w.craft.update(s.time, s, camera, compression, deflection);
    w.structures.update(s);
    w.landmarks.update(s, game.reduced);
    w.landmarks.hall.update(s,camera,tick,game.reduced,w.grounds.dusk.value);
    w.updateLights(s, camera);
    w.lighting.update(game.night, game.reduced, tick, changing, s.flight?.altitude || 0);
    w.grounds.update(s.time, s, w.dim, camera, w.craft.impacts);
    w.ducks.update(s.time, s, game.reduced);
    w.wildlife.update(s.time, camera, w.grounds.dusk.value, game.reduced, w.climate);
    w.atmosphere.update(camera, game.reduced);
    game.audio?.update(w);
    // Take ownership of the frame so the GPU never renders incomplete geometry.
    gl.render(scene, camera);
    if (++w.framesTotal === 2) game.ready();
    if (s.time - w.report > 0.105 && game.active && !s.reading) {
      const hud = instrument(s);
      if (game.names && !s.focus && !hud.near && !hud.library)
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
      // Keep the entire label below the compact header and corner controls.
      const compactHud = w.width <= 780 || w.height <= 550;
      const corner = x < 218 || x > w.width - 218;
      const limit = compactHud ? (corner ? 231 : 114) : 142;
      game.marker.current.style.visibility =
        screen.z < 0 || screen.z > 1 || y < limit || y > w.height - 48 ? 'hidden' : 'visible';
      game.marker.current.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0) translate(-50%,-125%)';
    }
    // Keep keyboard focus rings and hover feedback on the physical
    // screen. Compact layouts provide larger controls below the display.
    const controls = game.demoControls.current;
    if (!controls || w.width < 760 || w.height < 540) w.projected = null;
    else if (
      s.demo &&
      (w.projected !== controls || w.controlWidth !== w.width || w.controlHeight !== w.height)
    ) {
      if (w.focus > 0.999) {
        w.projected = controls;
        w.controlWidth = w.width;
        w.controlHeight = w.height;
      }
      const screen = w.structures.displays.find((entry) => entry.p === s.focus).screen;
      const project = (u, v) =>
        w.vec
          .set((u / 1280 - 0.5) * 2.47, (0.5 - v / 720) * 1.39, 0)
          .applyMatrix4(screen.matrixWorld)
          .project(camera);
      buttons.forEach(([left, top, width, height], i) => {
        const a = project(left, top);
        const x = ((1 + a.x) * w.width) / 2,
          y = ((1 - a.y) * w.height) / 2;
        const b = project(left + width, top + height);
        const style = controls.children[i].style;
        style.setProperty('--button-x', x + 'px');
        style.setProperty('--button-y', y + 'px');
        style.setProperty('--button-w', ((1 + b.x) * w.width) / 2 - x + 'px');
        style.setProperty('--button-h', ((1 - b.y) * w.height) / 2 - y + 'px');
      });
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
    if (s.reading || w.framesTotal < 7 || delta > 0.25 || (!game.active && !game.intro)) return;
    w.elapsed += delta;
    w.frames++;
    if (w.elapsed > 1.15) {
      const fps = w.frames / w.elapsed;
      // React quickly to a heavy scene but wait for sustained headroom
      // before reallocating larger buffers. Don't change the planting radii.
      w.fastWindows = fps > 57 ? (w.fastWindows || 0) + 1 : 0;
      // Let a small or integrated GPU spend more of its frame on motion
      // when necessary, while keeping the map, controls and reading view sharp.
      const floor = w.dpr * (w.compact ? 0.7 : 0.66);
      if (fps < 42 && state.viewport.dpr <= floor + 0.01) w.constrained = true;
      if (w.fastWindows >= 3) w.constrained = false;
      // A small last step is reserved for sustained sub-32 fps motion.
      // Cap it at the original floor on small touch screens.
      const limit = travelling && w.constrained && !w.compact && fps < 32 ? w.dpr * 0.59 : floor;
      if (!travelling && state.viewport.dpr < floor - 0.01) {
        game.resolution = floor;
        setDpr(game.resolution);
      } else if (fps < 49 && state.viewport.dpr > limit + 0.01) {
        w.dim = true;
        game.resolution = Math.max(limit, state.viewport.dpr * clamp(Math.sqrt(fps / 55), 0.77, 0.93));
        setDpr(game.resolution);
      } else if (!travelling && w.fastWindows >= 3 && state.viewport.dpr < w.dpr) {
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
