import * as T from 'three';
import { bakeLamps, halos } from './lanterns';
import { createClimate, weatherUniforms } from './climate';

// Sample the full panorama directly for both cameras. Using it as a Three
// background would also build six 1792px cube faces just to draw the sky.
function gardenSky(scene, dusk, moon, climate) {
  const sky = new T.Mesh(
    new T.BoxGeometry(2, 2, 2),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: { ...climate.uniforms, clouds: { value: scene.environment }, dusk, moon },
      vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 clip=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=clip.xyww;
      }`,
      fragmentShader: `
      varying vec3 ray;
      ${weatherUniforms}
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
        float facing=max(dot(d,gardenSun),0.);
        float horizon=exp(-4.3*max(0.,d.y));
        vec3 light=mix(day*vec3(.77,.92,1.08),vec3(.84,.86,.83),horizon*.78);
        light+=vec3(1.,.72,.38)*(.23*pow(facing,7.)+1.48*pow(facing,105.)+6.*pow(facing,3100.));
        float low=skyState.x;
        float cover=skyState.z;
        float cloudsLit=smoothstep(.24,.95,day.r);
        if(low>0.){
        vec3 twilight=mix(vec3(.115,.157,.355),vec3(1.22,.48,.19),exp(-3.65*max(0.,d.y)));
        twilight=mix(twilight,vec3(.58,.24,.21)+vec3(.77,.39,.14)*facing,cloudsLit);
        twilight+=vec3(1.2,.49,.08)*(.52*pow(facing,8.)+2.62*pow(facing,130.)+7.5*smoothstep(.99979,.99992,facing));
        light=mix(light,twilight,low);
        }
        vec3 storm=mix(vec3(.102,.15,.211),vec3(.62,.66,.68),.51*cloudsLit+.49*horizon);
        float overcast=min(1.,cover+.13*skyState.y+.08*weather.x);
        light=mix(light,storm,overcast);
        light=mix(light,vec3(.485,.558,.611),cover*smoothstep(.49,.94,cover)*(1.-smoothstep(.13,.51,d.y)));
        light=mix(light,vec3(.65,.7,.71),weather.y*(.43+.54*horizon));
        if(weather.w>0.){
          // A shower leaves a band approximately 42 degrees from the antisolar point.
          float radial=dot(d,-gardenSun);
          float angle=(radial-.746)*47.;
          vec3 bands=vec3(angle+.49,angle,angle-.51);
          light+=weather.w*.24*exp(-4.3*bands*bands)*smoothstep(.012,.17,d.y);
        }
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
        vec3 stormNight=mix(vec3(.009,.018,.041),vec3(.039,.069,.116),exp(-4.8*elevation));
        stormNight+=vec3(.02,.026,.033)*cloudsLit+.16*halo*vec3(.41,.51,.66);
        colour=mix(colour,stormNight,overcast);
        gl_FragColor=vec4(mix(colour,vec3(.031,.056,.101),weather.y*(.34+.55*horizon)),1.);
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
function shadeMaterial(material, { dusk, lampMap, bow }, climate) {
  const compile = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  const canopy = material.userData.canopy;
  const emission = material.userData.lantern;
  const exposed = material.userData.exposed;
  const sign = !!material.emissiveMap;
  const diffuse = material.isMeshBasicMaterial;
  material.customProgramCacheKey = () =>
    key +
    (exposed ? '-exposed' : '') +
    (canopy ? '-canopy-season' : '') +
    (emission ? '-flame' : sign ? '-sign' : '-lamps');
  material.onBeforeCompile = function (shader, renderer) {
    compile.call(this, shader, renderer);
    Object.assign(shader.uniforms, climate.uniforms);
    shader.uniforms.dusk = dusk;
    shader.uniforms.lampMap = lampMap;
    shader.uniforms.bowLight = bow;
    shader.vertexShader =
      weatherUniforms +
      (canopy ? 'attribute float seasonSeed; varying float cultivar;\n' : '') +
      'varying vec3 gardenPosition;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
        vec4 gardenPoint=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          ${canopy ? 'cultivar=seasonSeed;' : ''}
          gardenPoint=instanceMatrix*gardenPoint;
        #endif
        gardenPosition=(modelMatrix*gardenPoint).xyz;
        #include <worldpos_vertex>`,
      );
    if (exposed)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
      // Only upward-facing exterior surfaces hold water and fresh snow.
      float upness=inverseTransformDirection(normal,viewMatrix).y;
      float wetFilm=weather.z*smoothstep(.08,.93,upness);
      roughnessFactor=mix(roughnessFactor,.24,wetFilm*.81);
      diffuseColor.rgb*=1.-.22*wetFilm;
      if(seasons.w>0.){
        vec3 q=gardenPosition*vec3(3.4,1.9,2.6);
        float uneven=.087*sin(q.x+q.z)+.043*cos(5.*q.x+3.*q.z);
        float coating=seasons.w*smoothstep(.28,.87,upness+uneven+.11*skyState.y-.55*weather.z);
        roughnessFactor=mix(roughnessFactor,.87,coating);
        metalnessFactor*=1.-coating;
        diffuseColor=mix(diffuseColor,vec4(vec3(.59,.68,.79)*(.89+uneven),.99),coating);
      }
      #include <lights_physical_fragment>`,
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
      vec3 moonlit=mix(base,vec3(value),.31)*vec3(.066,.124,.236)*(1.-.25*skyState.z);
      moonlit+=vec3(.002,.004,.008)+diffuseColor.rgb*vec3(.012,.021,.04);
      // Amber bounce falls off before it can burn detail out of frost.
      float bounce=dot(diffuseColor.rgb,vec3(.26,.61,.13));
      float poolLight=power/(1.+power*(.12+seasons.w*(.2+.71*bounce)));
      vec3 warm=vec3(1.48,.755,.302)*(diffuseColor.rgb*.65+base*.49+.004)*poolLight;
      #ifdef STANDARD
        warm*=1.-.63*metalness;
      #endif
      outgoingLight=mix(base,moonlit+warm,dusk)+warm*skyState.x*.42;
    `;
    if (emission)
      illuminated = 'outgoingLight=mix(outgoingLight,vec3(6.,2.45,.58),max(dusk,skyState.x*.62));';
    if (sign) illuminated = 'outgoingLight=mix(outgoingLight,diffuseColor.rgb*vec3(.81,.66,.42),dusk);';
    shader.fragmentShader =
      weatherUniforms +
      (canopy ? 'varying float cultivar;\n' : '') +
      'varying vec3 gardenPosition; uniform float dusk; uniform sampler2D lampMap; uniform vec3 bowLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        ${
          canopy
            ? `
        // The same seed is present in every level of detail, including skyline trees.
        if(seasons.y<1.){
        float leafLight=dot(outgoingLight,vec3(.27,.62,.11));
        float tipsLit=smoothstep(.013,.29,leafLight);
        vec3 blossoms=leafLight*vec3(3.7,1.68,2.28);
        vec3 spring=mix(outgoingLight*vec3(1.29,1.15,.94),blossoms,step(1.,cultivar)*tipsLit);
        vec3 amber=mix(vec3(2.19,.32,.084),vec3(2.21,1.17,.15),fract(cultivar));
        vec3 autumn=mix(outgoingLight*.78,leafLight*amber,smoothstep(-.02,.09,cultivar));
        float dust=smoothstep(.025,.245,leafLight)*(.69+.22*skyState.y-.54*weather.z);
        vec3 frost=mix(outgoingLight*vec3(.51,.64,.74),vec3(.62,.74,.91)*(.17+min(.82,leafLight*1.55)),dust);
        if(cultivar<0.)autumn=outgoingLight*vec3(1.06,.96,.93);
        outgoingLight=spring*seasons.x+outgoingLight*seasons.y+autumn*seasons.z+frost*seasons.w;
        }
        `
            : ''
        }
        outgoingLight*=skyTint;
        if(dusk>0.||skyState.x>0.){ ${illuminated} }
        // Air between the eye and a surface scatters more light when
        // facing into the sun. The nearby handlebars and signs stay clear.
        vec3 rayToGarden=gardenPosition-cameraPosition;
        float rangeToGarden=max(.001,length(rayToGarden));
        float facingSun=max(0.,dot(rayToGarden,gardenSun)/rangeToGarden);
        float glow=facingSun*facingSun;
        glow*=glow;
        float veil=(1.-dusk)*max(0.,rangeToGarden-3.);
        veil=veil/(veil+86.);
        vec3 air=airTone+glowTone*glow*glow;
        outgoingLight=mix(outgoingLight,air,veil*.65);
        #include <opaque_fragment>`,
      );
  };
}

export function createEvening(scene, grounds, structures) {
  const { dusk, moon, lampMap, climate = createClimate(), sun, ambience } = grounds;
  lampMap.value = bakeLamps(structures.lanterns);
  gardenSky(scene, dusk, moon, climate);
  const haloLevel = { value: 0 };
  const glow = halos(scene, structures.lanterns, haloLevel);
  const day = scene.fog.color.clone(),
    night = new T.Color(0x253d5c);
  const receivers = new Set();
  scene.traverse(({ material: m }) => {
    if (m?.toneMapped && (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshBasicMaterial))
      receivers.add(m);
  });
  receivers.forEach((m) => shadeMaterial(m, grounds, climate));
  const density = scene.fog.density;
  let lastHeight = 0;
  const treeline = new T.Color(0x63867c);
  const sunset = new T.Color(0xf5b58a),
    haze = new T.Color(0xb5c3cb);
  const noon = new T.Color(0xffe2b2),
    honey = new T.Color(0xffad64);
  let phase = 0;
  glow.visible = false;
  return {
    update(enabled, reduced, dt, changing = false, altitude = 0) {
      const target = enabled ? 1 : 0;
      if (phase === target && !changing && lastHeight === altitude) return;
      lastHeight = altitude;
      const above = T.MathUtils.smoothstep(altitude, 0, 49);
      phase = reduced ? target : T.MathUtils.clamp(phase + (enabled ? dt : -dt) / 1.15, 0, 1);
      const t = phase * phase * (3 - 2 * phase);
      dusk.value = t;
      const { sky, weather } = climate;
      glow.visible = t > 0 || sky.x > 0;
      haloLevel.value = Math.max(t, sky.x * 0.64);
      scene.fog.color.lerpColors(day, treeline, above).lerp(sunset, sky.x).lerp(haze, sky.z).lerp(night, t);
      scene.fog.density = density * (1 - 0.33 * above) + 0.013 * weather.y + 0.002 * sky.z + 0.0016 * sky.x;
      if (sun) {
        sun.color.lerpColors(noon, honey, sky.x);
        sun.intensity = 4.65 * (1 - 0.79 * sky.z - 0.07 * sky.x);
        ambience.intensity = 1.39 + 0.74 * sky.z - 0.27 * sky.x;
      }
      for (const { screen } of structures.displays) screen.material.color.setScalar(1 - 0.29 * t);
      if ((!changing || reduced) && !altitude) grounds.refresh();
    },
    dispose() {
      lampMap.value.dispose();
    },
  };
}
