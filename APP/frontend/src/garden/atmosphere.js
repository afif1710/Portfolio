import * as T from 'three';
import { library,height, gazebos, layout, TAU } from './layout';
import { weatherUniforms } from './climate';

// Wrap a fixed field around the viewer in world coordinates. A turn of
// the head reveals the same streaks from a different direction.
function shower(scene, climate, dusk, compact, lampMap) {
  const count = compact ? 1800 : 3400;
  const geometry = new T.InstancedBufferGeometry();
  const sheet = new T.PlaneGeometry();
  geometry.setIndex(sheet.index);
  geometry.setAttribute('position', sheet.attributes.position);
  geometry.instanceCount = count;
  const shelter = { value: new T.Vector4() };
  const roofFrame={value:new T.Vector4(library.center.x,library.center.z,Math.cos(library.yaw),Math.sin(library.yaw))};
  const roofHeight={value:library.base+4.65};
  const material = new T.ShaderMaterial({
    uniforms: { ...climate.uniforms, dusk, shelter, lampMap,roofFrame,roofHeight },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      ${weatherUniforms}
      uniform vec4 shelter,roofFrame;
      uniform float roofHeight;
      uniform sampler2D lampMap;
      uniform float dusk;
      varying float fade,lit;
      varying vec2 across;
      void main(){
        float t=skyState.w;
        float k=float(gl_InstanceID)+.5;
        vec3 seed=fract(k*vec3(.1693,.7103,.4153));
        seed+=dot(seed,seed.yzx+33.33);
        seed=fract((seed.xxy+seed.yzz)*seed.zyx);
        // Assign each particle a stable trajectory. Interpolating speed
        // multiplied by elapsed time makes a storm jump on every transition.
        float amount=max(.0001,weather.x+skyState.y);
        float snow=step(seed.y,skyState.y/amount);
        vec3 volume=vec3(26.,15.,26.);
        float flake=seed.z*seed.z;
        vec3 velocity=mix(vec3(.92,-8.3,.4),vec3(.28,-.66-.64*seed.z,.13),snow)*(.76+.48*seed.x);
        vec3 p=seed*volume+t*velocity;
        float wind=sin(t*.53+.8*seed.x);
        p.xz+=snow*vec2(.57*wind+.32*sin(t*1.36+k),.32*cos(t*.89+k*2.)-.18*wind);
        vec3 rel=mod(p-cameraPosition+.5*volume,volume)-.5*volume;
        vec3 world=rel+cameraPosition;
        float d=length(rel);
        fade=smoothstep(.78,2.6,d)*(1.-smoothstep(7.,12.8,d))*(1.-smoothstep(5.9,7.5,abs(rel.y)));
        if(world.y<shelter.y+3.6 && distance(world.xz,shelter.xz)<shelter.w)fade=0.;
        vec2 local=world.xz-roofFrame.xy;
        vec2 room=abs(vec2(dot(local,roofFrame.zw),dot(local,vec2(-roofFrame.w,roofFrame.z))));
        if(room.x<8.52 && room.y<11.94 && world.y<roofHeight+(8.52-room.x)*.28)fade=0.;
        if(world.y<0.)fade=0.;
        lit=0.;
        if(dusk>0.||skyState.x>0.){
          vec2 lamp=texture2D(lampMap,.5+world.xz/vec2(768.,576.)).rg;
          lit=lamp.x*(1.-smoothstep(.2,4.4,abs(world.y-lamp.y*16.)));
        }
        fade*=amount*mix(.45, .59+.32*seed.x+.09*sin(t*3.+k),snow);
        vec4 eye=viewMatrix*vec4(world,1.);
        vec2 slant=normalize((mat3(viewMatrix)*velocity).xy+vec2(.0001));
        vec2 size=mix(vec2(.0038+.00094*d,.17+.13*seed.z),vec2(.012+.036*flake,.016+.038*flake),snow);
        eye.xy+=mat2(slant.y,-slant.x,slant.x,slant.y)*(position.xy*size);
        across=position.xy*2.;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader: `
      ${weatherUniforms}
      uniform float dusk;
      varying float fade,lit;
      varying vec2 across;
      void main(){
        float mist=1.-smoothstep(.09,1.,dot(across,across));
        float alpha=mist*fade;
        vec3 light=mix(vec3(.86,.94,1.),vec3(.29,.42,.61),dusk);
        gl_FragColor=vec4(mix(light,vec3(1.,.72,.39),lit*.94),alpha);
        #include <colorspace_fragment>
      }`,
  });
  const field = new T.Mesh(geometry, material);
  field.renderOrder = 5;
  field.frustumCulled = false;
  field.visible = false;
  scene.add(field);
  return (camera, reduced) => {
    field.visible = !reduced && climate.weather.x + climate.sky.y > 0.003;
    if (!field.visible) return;
    const { x, z } = camera.position;
    shelter.value.w = 0;
    for (const { center, radius } of gazebos) {
      if ((center.x - x) ** 2 + (center.z - z) ** 2 < 19 ** 2) {
        shelter.value.set(center.x, center.y, center.z, radius + 0.14);
        break;
      }
    }
  };
}

// Curled broadleaves and cupped petals use the same small, two-sided mesh.
// Litter stays on its own patch of ground when the visitor looks away.
function litter(scene, climate, trees, compact) {
  const shape = new T.PlaneGeometry(1, 1, 4, 7);
  const smoothNear = (d2) => T.MathUtils.smoothstep(d2, 0.46, 2.81);
  const { position, uv } = shape.attributes;
  const colors = [];
  for (let i = 0; i < position.count; i++) {
    const u = uv.getX(i) * 2 - 1,
      v = uv.getY(i);
    const width = Math.sin(Math.PI * v) ** 0.68;
    const light = 0.77 + 0.2 * v + 0.21 * (u === 0 ? 1 : 0);
    colors.push(light, light, light);
    position.setXYZ(
      i,
      0.051 * u * width,
      0.012 * u * u * width + 0.012 * v ** 4 + 0.003 * Math.cos(5 * v + u),
      0.165 * (0.5 - v),
    );
  }
  shape.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  shape.computeVertexNormals();
  const mesh = new T.InstancedMesh(
    shape,
    new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true }),
    compact ? 410 : 720,
  );
  mesh.setColorAt(0, new T.Color());
  mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      outgoingLight=outgoingLight*.66+diffuseColor.rgb*.53;
      #include <opaque_fragment>`,
    );
  };
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  const autumn = [0xd27720, 0xbb4216, 0xe4a631, 0xb9601c, 0x86351b].map((c) => new T.Color(c));
  const pink = new T.Color(0xffc1d7),
    tint = new T.Color(),
    pose = new T.Object3D();
  const sites = trees.colliders.filter((t) => t.r < 0.78);
  const beds = [];
  let lastX = Infinity,
    lastZ = Infinity,
    lastTime = 0;
  function refresh(cx, cz) {
    const prior = new Map(beds.map((leaf) => [leaf.key, leaf]));
    beds.length = 0;
    lastX = cx;
    lastZ = cz;
    for (let i = 0; i < sites.length; i++) {
      const tree = sites[i];
      if ((tree.x - cx) ** 2 + (tree.z - cz) ** 2 > 27 * 27) continue;
      let seed = i + 91;
      const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      for (let n = 0; n < (compact ? 23 : 37); n++) {
        const angle = random() * TAU,
          r = 1 + random() * 6.9;
        const x = tree.x + Math.sin(angle) * r,
          z = tree.z + Math.cos(angle) * r;
        const spin = random() * TAU,
          size = 0.76 + random() * 0.58;
        const key = i * 64 + n;
        if (prior.has(key)) {
          beds.push(prior.get(key));
          continue;
        }
        if (layout.shoreDistance(x, z) < 0.55 || layout.onTerrace(x, z, 0.6)) continue;
        const path = layout.pathDistance(x, z, true) < 0;
        beds.push({
          key,
          x,
          z,
          y: height(x, z) + (path ? 0.056 : 0.015),
          spin,
          size,
          air: n < 3,
          kick: 0,
          dx: 0,
          dz: 0,
        });
      }
    }
    beds.sort((a, b) => (a.x - cx) ** 2 + (a.z - cz) ** 2 - (b.x - cx) ** 2 - (b.z - cz) ** 2);
  }
  return (camera, reduced) => {
    const spring = climate.seasons.x,
      fall = climate.seasons.z;
    const t = climate.sky.w,
      dt = Math.min(0.1, t - lastTime);
    lastTime = t;
    mesh.visible = false;
    if (spring + fall < 0.002) return;
    const { x, z } = camera.position;
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 > 16) refresh(x, z);
    const { track, response } = climate;
    let count = 0;
    for (const leaf of beds) {
      if (count === mesh.instanceMatrix.count) break;
      const d2 = (leaf.x - x) ** 2 + (leaf.z - z) ** 2;
      if (d2 > 20 * 20) continue;
      const { size, spin, air } = leaf;
      const scale =
        (air ? smoothNear(d2) : 1) *
        size *
        (1 - T.MathUtils.smoothstep(d2, 205, 400)) *
        (fall + spring * (air ? 0.46 : 0.29));
      pose.position.set(leaf.x, leaf.y, leaf.z);
      if (air && !reduced) {
        const age = (t * 0.109 * size + spin) % 1;
        const a = t * 1.86 + spin;
        pose.position.y += 5.6 * (1 - age);
        pose.position.x += Math.sin(a) * 0.65 + age * 1.08;
        pose.position.z += Math.cos(0.82 * a) * 0.44;
        pose.rotation.set(0.78 * Math.cos(a), spin + a, 0.54 * Math.sin(a * 1.43));
        pose.scale.setScalar(scale * Math.min(1, age * 9, 12 * (1 - age)));
      } else {
        if (
          !reduced &&
          response.w > 0.42 &&
          leaf.kick === 0 &&
          (leaf.x - track.x) ** 2 + (leaf.z - track.y) ** 2 < 0.44
        ) {
          leaf.kick = 1;
          leaf.dx = 0.37 * response.x + 0.32 * Math.cos(spin);
          leaf.dz = 0.37 * response.y + 0.32 * Math.sin(spin);
        }
        if (leaf.kick > 0) {
          leaf.kick = Math.max(0, leaf.kick - dt * 1.64);
          const step = 1 - leaf.kick;
          pose.position.x += leaf.dx * step;
          pose.position.z += leaf.dz * step;
          pose.position.y += 0.18 * Math.sin(Math.PI * step);
          if (!leaf.kick) {
            leaf.x = pose.position.x;
            leaf.z = pose.position.z;
            leaf.y = height(leaf.x, leaf.z) + (layout.pathDistance(leaf.x, leaf.z, true) < 0 ? 0.056 : 0.015);
          }
        }
        pose.rotation.set(0.76 * Math.sin(leaf.kick * 3.14), spin + TAU * leaf.kick, 0);
        pose.scale.set(scale * (1 + 0.36 * spring), scale, scale);
      }
      pose.updateMatrix();
      mesh.setMatrixAt(count, pose.matrix);
      mesh.setColorAt(
        count,
        tint
          .copy(autumn[leaf.key % autumn.length])
          .lerp(pink, spring)
          .multiplyScalar(0.84 + 0.19 * Math.cos(spin)),
      );
      count++;
    }
    mesh.count = count;
    mesh.visible = count > 0;
    if (count) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  };
}

export function createAtmosphere(scene, climate, dusk, trees, compact, lampMap = { value: null }) {
  const rain = shower(scene, climate, dusk, compact, lampMap);
  const leaves = litter(scene, climate, trees, compact);
  return {
    update(camera, reduced) {
      rain(camera, reduced);
      leaves(camera, reduced);
    },
  };
}
