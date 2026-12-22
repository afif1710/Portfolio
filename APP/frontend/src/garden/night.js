import * as T from 'three';
import { bakeLamps, halos } from './lanterns';
import { sunGLSL } from './sunlight';

// Sample the full panorama directly for both cameras. Using it as a Three
// background would also build six 1792px cube faces just to draw the sky.
function gardenSky(scene, dusk, moon) {
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { clouds: { value: scene.environment }, dusk, moon },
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
        // Match the original sRGB background and fade in output space,
        // including when the pond mirror renders to its linear target.
        float facing=max(dot(d,${sunGLSL}),0.);
        float horizon=exp(-4.3*max(0.,d.y));
        vec3 light=mix(day*vec3(.77,.92,1.08),vec3(.84,.86,.83),horizon*.78);
        light+=vec3(1.,.72,.38)*(.23*pow(facing,7.)+1.48*pow(facing,105.)+6.*pow(facing,3100.));
        vec4 daylight=linearToOutputTexel(vec4(light,1.));
        if(dusk<=0.) {
          gl_FragColor=daylight;
          return;
        }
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
        gl_FragColor=vec4(colour,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor=mix(daylight,gl_FragColor,dusk);
      }`,
    }),
  );
  sky.renderOrder = 10;
  sky.frustumCulled = false;
  sky.layers.enable(1);
  scene.add(sky);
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
        // Air between the eye and a surface scatters more light when
        // facing into the sun. The nearby handlebars and signs stay clear.
        vec3 rayToGarden=gardenPosition-cameraPosition;
        float rangeToGarden=max(.001,length(rayToGarden));
        float facingSun=max(0.,dot(rayToGarden,${sunGLSL})/rangeToGarden);
        float glow=facingSun*facingSun;
        glow*=glow;
        float veil=(1.-dusk)*max(0.,rangeToGarden-3.);
        veil=veil/(veil+86.);
        vec3 air=vec3(.094,.137,.161)+vec3(.61,.44,.24)*glow*glow;
        outgoingLight=mix(outgoingLight,air,veil*.65);
        #include <opaque_fragment>`,
      );
  };
}

export function createEvening(scene, grounds, structures) {
  const { dusk, moon, lampMap } = grounds;
  lampMap.value = bakeLamps(structures.lanterns);
  gardenSky(scene, dusk, moon);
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
  glow.visible = false;
  return {
    update(enabled, reduced, dt) {
      const target = enabled ? 1 : 0;
      if (phase === target) return;
      phase = reduced ? target : T.MathUtils.clamp(phase + (enabled ? dt : -dt) / 1.15, 0, 1);
      const t = phase * phase * (3 - 2 * phase);
      dusk.value = t;
      glow.visible = t > 0;
      scene.fog.color.lerpColors(day, night, t);
      for (const { screen } of structures.displays) screen.material.color.setScalar(1 - 0.29 * t);
      grounds.refresh();
    },
    dispose() {
      lampMap.value.dispose();
    },
  };
}
