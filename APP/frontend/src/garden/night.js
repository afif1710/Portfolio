import * as T from 'three';
import { layout } from './layout';
import { bakeLamps, halos } from './lanterns';

// Sample the garden's cloud panorama in the same orientation as the day sky.
// Only sky pixels pass the depth test. The mirror camera sees the same moon.
function eveningSky(scene, dusk, moon) {
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      transparent: true,
      uniforms: { clouds: { value: scene.background }, dusk, moon },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
      fragmentShader: `
      varying vec3 ray;
      uniform float dusk;
      uniform vec3 moon;
      uniform sampler2D clouds;
      // A stable stereographic projection avoids seams at the zenith.
      float stars(vec3 d){
        vec2 p=141.*d.xz/(1.+max(0.,d.y));
        vec3 seed=fract(floor(p).xyx*vec3(.1031,.1030,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        seed=fract((seed.xxy+seed.yzz)*seed.zyx);
        vec2 offset=fract(p)-.17-.66*seed.xy;
        float size=clamp(length(fwidth(p))*.42,.045,.23);
        float r=dot(offset,offset)/(size*size);
        return smoothstep(.84,1.,seed.z)*(.46*exp(-r)+.033*exp(-r*.11));
      }
      void main(){
        vec3 d=normalize(ray);
        vec2 uv=vec2(fract((atan(d.z,d.x)+2.12)*.15915494+.5),asin(clamp(d.y,-1.,1.))*.31830989+.5);
        vec3 day=texture2D(clouds,uv).rgb;
        float mist=smoothstep(.28,.94,day.r)*smoothstep(.07,.27,d.y);
        float elevation=clamp(d.y,0.,1.);
        vec3 air=mix(vec3(.005,.012,.045),vec3(.067,.123,.206),exp(-5.6*elevation));
        float dist=length(d-moon);
        float halo=.16*exp(-dist*6.)+.58*exp(-dist*30.);
        vec3 colour=air+vec3(.43,.65,1.)*halo;
        colour+=mix(vec3(.058,.081,.125),vec3(.195,.235,.29),exp(-dist*4.))*mist;
        colour+=vec3(.76,.86,1.)*stars(d)*smoothstep(.11,.39,d.y)*(1.-mist*.94);
        vec2 q=(d.xy-moon.xy)/.023;
        float disc=1.-smoothstep(.0216,.0235,dist);
        float seas=sin(6.*q.x+sin(7.*q.y))*sin(4.*q.y-q.x*3.)+.26*sin(q.x*24.+q.y*16.);
        colour=mix(colour,vec3(1.45,1.73,1.96)*(1.+.36*seas-.35*mist),disc);
        gl_FragColor=vec4(colour,dusk);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.layers.enable(1);
  scene.add(sky);
  return sky;
}

// Small groups above the waterline and among the damp flower borders.
// Their slow pulses are independent. There is no per-frame CPU simulation.
function fireflies(scene, { clock, dusk }) {
  const points = [];
  const anchors = layout.shoreline
    .filter((_, i) => i % 5 === 2)
    .concat(layout.beds.filter((_, i) => i % 2 === 0 || i < 16));
  anchors.forEach(({ x, z }, j) => {
    for (let i = 0; i < 7; i++) {
      const seed = j * 13 + i;
      const px = x + Math.cos(seed * 2.73) * 3.4;
      const pz = z + Math.sin(seed * 11.31) * 2.8;
      // Keep the full drift radius clear of signs, reading areas and paths.
      if (
        layout.pathDistance(px, pz, true) < 0.83 ||
        layout.stops.some((p) => (p.deskX - px) ** 2 + (p.deskZ - pz) ** 2 < 19)
      )
        continue;
      points.push(px, Math.max(0, layout.height(px, pz)) + 1.32 + 0.59 * Math.sin(seed * 1.82), pz);
    }
  });
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  const swarm = new T.Points(
    geometry,
    new T.ShaderMaterial({
      uniforms: { clock, dusk },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `
      uniform float clock;
      varying float light;
      void main(){
        float seed=dot(position,vec3(.71,.32,.54));
        float t=clock*(.59+.11*sin(seed))+seed;
        vec3 p=position+vec3(.75*sin(t),.21*sin(1.7*t+seed),.55*cos(t*.69));
        vec4 v=modelViewMatrix*vec4(p,1.);
        float distanceToEye=-v.z;
        light=smoothstep(-.36,.94,sin(2.13*t+seed))*smoothstep(1.1,2.36,distanceToEye)*(1.-smoothstep(9.,23.,distanceToEye));
        gl_Position=projectionMatrix*v;
        gl_PointSize=light>.005 ? clamp(164./max(distanceToEye,1.),9.,32.) : 1.;
      }`,
      fragmentShader: `
      varying float light;
      uniform float dusk;
      void main(){
        float r=length(gl_PointCoord-.5);
        float pulse=(.34*exp(-26.*r*r)+1.31*exp(-198.*r*r))*light;
        gl_FragColor=vec4(.35,1.,.14,pulse*smoothstep(.76,1.,dusk));
      }`,
    }),
  );
  swarm.renderOrder = 4;
  scene.add(swarm);
  return swarm;
}

// Run after wind, leaf transmission and the sun shadow bake. Apply light
// before tone mapping so reflection targets retain linear, unclipped energy.
function shadeMaterial(material, { dusk, lampMap, bow }) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const emission = material.userData.lantern;
  const sign = !!material.emissiveMap;
  const diffuse = material.isMeshBasicMaterial;
  material.customProgramCacheKey = () => key + (emission ? '-flame' : sign ? '-sign' : '-lamps');
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    shader.uniforms.dusk = dusk;
    shader.uniforms.lampMap = lampMap;
    shader.uniforms.bowLight = bow;
    shader.vertexShader =
      'varying vec3 gardenPosition;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        vec4 gardenPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          gardenPoint=instanceMatrix*gardenPoint;
        #endif
        gardenPosition=(modelMatrix*gardenPoint).xyz;
        #include <worldpos_vertex>`,
      );
    let illuminated = `
      vec4 pool=texture2D(lampMap,.5+gardenPosition.xz/vec2(768.,576.));
      float elevation=pool.g*16.-gardenPosition.y;
      float power=pool.r*(1.-smoothstep(1.6,6.5,abs(elevation)));
      ${
        diffuse
          ? ''
          : `
        vec3 toward=normalize(vec3(pool.b-.5,elevation*.21+.01,pool.a-.5));
        vec3 surfaceNormal=inverseTransformDirection(normal,viewMatrix);
        power*=.46+.69*max(0.,dot(surfaceNormal,toward));
      `
      }
      vec3 toBow=bowLight-gardenPosition;
      float deck=dot(toBow,toBow);
      power+=.29*max(0.,1.-deck/10.)/(1.+deck*4.6);
      vec3 base=outgoingLight;
      float value=dot(base,vec3(.26,.61,.13));
      vec3 moonlit=mix(base,vec3(value),.36)*vec3(.066,.124,.236);
      moonlit+=vec3(.002,.004,.008)+diffuseColor.rgb*vec3(.012,.021,.04);
      vec3 warm=vec3(1.56,.79,.30)*(diffuseColor.rgb*.79+base*.49+.007)*power;
      #ifdef STANDARD
        warm*=1.-.63*metalness;
      #endif
      outgoingLight=mix(base,moonlit+warm,dusk);
    `;
    if (emission) illuminated = 'outgoingLight=mix(outgoingLight,vec3(6.,2.45,.58),dusk);';
    if (sign) illuminated = 'outgoingLight=mix(outgoingLight,diffuseColor.rgb*vec3(.81,.66,.42),dusk);';
    shader.fragmentShader =
      'varying vec3 gardenPosition; uniform float dusk; uniform sampler2D lampMap; uniform vec3 bowLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        if(dusk>0.){ ${illuminated} }
        #include <opaque_fragment>`,
      );
  };
}

export function createEvening(scene, grounds, structures) {
  const { dusk, moon, lampMap } = grounds;
  lampMap.value = bakeLamps(structures.lanterns);
  const sky = eveningSky(scene, dusk, moon);
  const swarm = fireflies(scene, grounds);
  const glow = halos(scene, structures.lanterns, dusk);
  const day = scene.fog.color.clone(),
    night = new T.Color(0x253d5c);
  const receivers = new Set();
  scene.traverse(({ material: m }) => {
    if (m?.toneMapped && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial))
      receivers.add(m);
  });
  receivers.forEach((m) => shadeMaterial(m, grounds));
  let phase = 0;
  sky.visible = glow.visible = swarm.visible = false;
  return {
    update(enabled, reduced, dt) {
      const target = enabled ? 1 : 0;
      if (phase === target) return;
      phase = reduced ? target : T.MathUtils.clamp(phase + (enabled ? dt : -dt) / 1.15, 0, 1);
      const t = phase * phase * (3 - 2 * phase);
      dusk.value = t;
      sky.visible = glow.visible = t > 0;
      swarm.visible = t > 0.76 && !reduced;
      scene.fog.color.lerpColors(day, night, t);
      for (const { screen } of structures.displays) screen.material.color.setScalar(1 - 0.29 * t);
      grounds.refresh();
    },
    dispose() {
      lampMap.value.dispose();
    },
  };
}
