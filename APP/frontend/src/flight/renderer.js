import * as THREE from 'three';
import { buildValley } from './valley';
import { createCockpit, createVehicle } from './vehicles';
import { stops } from './catalog';
import { onCourse, pilots, tick } from './simulation';
import { buildCircuit } from './circuit';
import { groundAt, loadHeights, raceCenter, scenicSites } from './region';
import { buildScenicSites } from './scenery';

export function mountWorld(host, sim, controls, paused, { onUpdate, onEvent, onFailure, onMarker, onReady }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.14, 13500);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  scene.add(camera);
  let valley;
  try { valley = buildValley(THREE, scene, stops); }
  catch (error) { renderer.dispose(); throw error; }
  const hero = createVehicle(THREE, 'coupe', '#c4cbce', true);
  hero.traverse(part => { if (part.isMesh) {part.castShadow=true;part.receiveShadow=true;} });
  const cockpit = createCockpit(THREE);
  let circuit, scenery;
  scene.add(hero); camera.add(cockpit);
  const models = ['shuttle', 'freighter', 'interceptor', 'coupe'];
  const colors = ['#a5b4ac', '#9c7861', '#9eafc2', '#d0c8b4'];
  const templates = models.map((model, i) => createVehicle(THREE, model, colors[i]));
  const traffic = Array.from({ length: 25 }, (_, i) => {
    const craft = templates[i % templates.length].clone();
    if (i % 4 === 1) craft.scale.setScalar(1.18);
    scene.add(craft); return craft;
  });
  const rivals = pilots.map(p => {
    const mesh = createVehicle(THREE, p.model, p.color);
    scene.add(mesh); return mesh;
  });
  const aim = new THREE.Vector3(), eye = new THREE.Vector3(), projected = new THREE.Vector3();
  let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.4);
  let width = 0, height = 0, frame = 0, previous = 0, sample = 0, slowFrames = 0;
  let resetCamera = true, lastMode = '', disposed = false, shadowAt = -1, formerSpeed = 0, pitch = 0;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const resize = () => {
    width = host.clientWidth; height = host.clientHeight;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(Math.max(1, width), Math.max(1, height), false);
    camera.aspect = width / Math.max(1, height); camera.updateProjectionMatrix();
  };
  host.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', 'Three-dimensional alpine flight district');
  const observer = new ResizeObserver(resize); observer.observe(host); resize();
  const look = { pointer: null, x: 0, y: 0, yaw: 0, pitch: 0 };
  function grab(event) {
    if (paused.current || sim.current.race || event.button !== 0) return;
    look.pointer = event.pointerId; look.x = event.clientX; look.y = event.clientY;
    host.setPointerCapture(event.pointerId);
  }
  function pan(event) {
    if (look.pointer !== event.pointerId) return;
    look.yaw = THREE.MathUtils.clamp(look.yaw - (event.clientX - look.x) * .007, -2.5, 2.5);
    look.pitch = THREE.MathUtils.clamp(look.pitch + (event.clientY - look.y) * .004, -.53, .49);
    look.x = event.clientX; look.y = event.clientY;
  }
  const release = () => { look.pointer = null; };
  const visibility = () => { previous = 0; release(); };
  host.addEventListener('pointerdown',grab);host.addEventListener('pointermove',pan);
  host.addEventListener('lostpointercapture',release);
  document.addEventListener('visibilitychange',visibility);
  const onLost = event => { event.preventDefault(); if (!disposed) onFailure(); };
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  function render(now) {
    if (disposed) return;
    frame = requestAnimationFrame(render);
    const frameTime = previous ? (now - previous) / 1000 : 1 / 60; previous = now;
    if (document.hidden) return;
    if (paused.current && !resetCamera) return;
    const dt = Math.min(0.25, frameTime);
    const s = sim.current;
    let event;
    if (!paused.current) {
      const steps = Math.max(1, Math.ceil(dt * 45));
      for (let i=0;i<steps && !event;i++) event = tick(s, controls.current, dt/steps, stops);
    }
    const race = s.race;
    circuit.visible = !!race || Math.hypot(s.x-raceCenter.x,s.z-raceCenter.z)<2600;
    scenery.update(s.time,s);
    hero.position.set(s.x, s.y, s.z);
    hero.rotation.order = 'YXZ';
    const acceleration = dt>0 ? (s.speed-formerSpeed)/dt : 0;
    formerSpeed=s.speed;
    pitch=THREE.MathUtils.damp(pitch,THREE.MathUtils.clamp(acceleration*.002,-.065,.045),5,dt);
    hero.rotation.set(pitch, -s.yaw, s.bank);
    const firstPerson = s.camera === 'cockpit';
    hero.visible = !firstPerson; cockpit.visible = firstPerson;
    traffic.forEach((mesh, i) => {
      const p = s.traffic[i];
      mesh.visible = !!p;
      if (p) { mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = -p.yaw; }
    });
    rivals.forEach((mesh, i) => {
      mesh.visible = !!race;
      if (race) {
        const r = race.rivals[i], p = onCourse(r.metres, r.lane);
        mesh.position.set(p.x, p.y, p.z); mesh.rotation.set(0, -p.yaw, -0.08);
      }
    });
    const mode = s.camera + (race ? '-race' : '');
    const snap = resetCamera || s.resetView || mode !== lastMode;
    s.resetView=false;
    resetCamera = false; lastMode = mode;
    if (look.pointer === null || race) {
      look.yaw *= Math.exp(-dt*4.5); look.pitch *= Math.exp(-dt*4.5);
    }
    const parkedAngle = !race && !firstPerson && !s.scenicView ? -.44 * Math.exp(-s.speed*.095) : 0;
    const sin = Math.sin(s.yaw+look.yaw+parkedAngle), cos = Math.cos(s.yaw+look.yaw+parkedAngle);
    const lift = firstPerson ? 1.35 : 4.7;
    const follow = firstPerson ? 0.8 : -(width < 650 ? 20 : 16) - s.speed * 0.016;
    eye.set(s.x + sin * follow, s.y + lift - (firstPerson?0:look.pitch*9), s.z - cos * follow);
    if(s.scenicView && !firstPerson && !race){
      eye.x+=cos*7;eye.z+=sin*7;eye.y+=5;
    }
    if(!firstPerson)eye.y=Math.max(eye.y,groundAt(eye.x,eye.z)+3);
    camera.position.lerp(eye, snap || firstPerson ? 1 : 1 - Math.exp(-dt * 8));
    const ahead = !race && !firstPerson ? 64 - 47 * Math.exp(-s.speed*.095) : 64;
    aim.set(s.x + sin * ahead, s.y + (firstPerson ? .9 : 3.6) + Math.sin(look.pitch)*ahead, s.z - cos * ahead);
    if(s.scenicView && !race && look.pointer===null && Math.abs(look.yaw)<.04){
      const site=s.scenicView;
      aim.set(site.x,groundAt(site.x,site.z)+(site.id==='gondola'?10:6),site.z);
    }
    camera.up.set(-Math.cos(s.yaw) * s.bank * (reducedMotion ? 0 : firstPerson ? 0.49 : 0.18), 1,
      -Math.sin(s.yaw) * s.bank * (reducedMotion ? 0 : firstPerson ? 0.49 : 0.18)).normalize();
    camera.lookAt(aim);
    cockpit.rotation.set(-look.pitch,look.yaw,0,'YXZ');
    if (firstPerson) cockpit.userData.setInstruments?.(s.speed * 3.6, s.y, (s.yaw * 180 / Math.PI + 360) % 360);
    valley.update(s.time, hero.position);
    if (s.time-shadowAt>.14 || snap || shadowAt>s.time) {
      shadowAt=s.time;renderer.shadowMap.needsUpdate=true;
    }
    renderer.render(scene, camera);
    sample += dt;
    if (sample >= 0.1 || event || snap) {
      sample = 0; onUpdate();
      const stop = !race && s.waypoint;
      if (stop) {
        projected.set(stop.x, Math.max(45,groundAt(stop.x,stop.z)+50), stop.z).project(camera);
        const clearOfMap = projected.x < .42 || projected.y > -.17;
        const horizontalLimit = Math.min(.8, 1 - 170 / Math.max(width, 200));
        onMarker(clearOfMap && projected.z > -1 && projected.z < 1 && Math.abs(projected.x) < horizontalLimit && Math.abs(projected.y) < .52 ?
          { x: 50 + projected.x * 50, y: 50 - projected.y * 50, stop } : null);
      } else onMarker(null);
    }
    if (event) onEvent(event);
    slowFrames = frameTime > 0.029 ? slowFrames + 1 : Math.max(0, slowFrames - .4);
    if (slowFrames > 24) {
      valley.setEconomy(true);
      if (pixelRatio > .76) { pixelRatio = Math.max(.75, pixelRatio * .85); resize(); }
      slowFrames = 0;
    }
  }
  Promise.all([valley.ready,loadHeights()]).then(()=>{
    if (disposed) return;
    circuit=buildCircuit(THREE);scene.add(circuit);
    scenery=buildScenicSites(THREE,scene,scenicSites,groundAt);
    render(performance.now());onReady();
  }).catch(error=>{
    if(disposed)return;
    cancelAnimationFrame(frame);console.error('Flight initialization',error);onFailure();
  });
  return () => {
    disposed = true; cancelAnimationFrame(frame); observer.disconnect();
    host.removeEventListener('pointerdown',grab);host.removeEventListener('pointermove',pan);
    host.removeEventListener('lostpointercapture',release);
    document.removeEventListener('visibilitychange',visibility);
    renderer.domElement.removeEventListener('webglcontextlost', onLost);
    scenery?.dispose();
    valley.dispose();
    const resources = new Set();
    scene.traverse(object => {
      if (object.isInstancedMesh) object.dispose();
      if (object.geometry) resources.add(object.geometry);
      if (!object.material) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const m of materials) {
        resources.add(m);
        for (const item of Object.values(m)) if (item?.isTexture) resources.add(item);
      }
    });
    resources.forEach(resource => resource.dispose());
    renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
  };
}
