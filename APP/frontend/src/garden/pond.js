import * as T from 'three';
import { clamp } from './layout';
import { surfaceGLSL } from './waves';
import { weatherUniforms } from './climate';

// Tileable slopes of short wind-driven waves. Integer frequencies make
// the four edges match, even in the small mip levels near the horizon.
export function rippleSlopes() {
  const size = 256,
    pixels = new Uint8Array(size * size * 2);
  const field = new Float32Array(pixels.length);
  for (let i = 0; i < 32; i++) {
    const a = 0.51 + 0.89 * Math.sin(i * 13.9);
    const frequency = 4 + Math.floor(36 * (i / 32) ** 1.8);
    const dx = Math.round(Math.cos(a) * frequency),
      dz = Math.round(Math.sin(a) * frequency);
    const amplitude = 1 / Math.sqrt(1 + frequency * 0.42);
    const wave = Float32Array.from(
      { length: size },
      (_, k) => amplitude * Math.cos((Math.PI * 2 * k) / size + i * 5.123),
    );
    for (let j = 0; j < size; j++) {
      for (let k = 0; k < size; k++) {
        const offset = (j * size + k) * 2;
        const h = wave[(dx * k + dz * j + size * 96) % size];
        field[offset] += h * Math.cos(a);
        field[offset + 1] += h * Math.sin(a);
      }
    }
  }
  for (let i = 0; i < field.length; i++) pixels[i] = clamp(128 + field[i] * 26, 0, 255);
  const texture = new T.DataTexture(pixels, size, size, T.RGFormat);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export const waterShader = {
  uniforms: {
    color: { value: null },
    textureMatrix: { value: null },
    tDiffuse: { value: null },
    clock: { value: 0 },
    boat: { value: new T.Vector4() },
    port: { value: new T.Vector4(0, 0, -10, 0) },
    starboard: { value: new T.Vector4(0, 0, -10, 0) },
    waveMap: { value: null },
    reflection: { value: 1 },
    dusk: { value: 0 },
    moon: { value: new T.Vector3(0.098, 0.29, -1).normalize() },
    lampMap: { value: null },
  },
  vertexShader: `
    uniform mat4 textureMatrix;
    uniform float clock;
    varying vec3 world;
    varying vec4 mirror;
    varying float deep;
    attribute float depthBelow;
    void main(){
      deep=depthBelow;
      vec3 p=position;
      vec2 basin=vec2(p.x,-p.y);
      // Reprojection must use a flat datum. Feeding bobbing positions
      // into the mirror moves the whole reflected skyline at each crest.
      mirror=textureMatrix*vec4(p,1.);
      p.z+=${surfaceGLSL('basin', 'clock')};
      world=(modelMatrix*vec4(p,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
  fragmentShader: `
    uniform sampler2D tDiffuse,waveMap,lampMap;
    ${weatherUniforms}
    uniform float clock,reflection,dusk;
    uniform vec3 moon;
    uniform vec4 boat,port,starboard,bath;
    varying vec3 world;
    varying vec4 mirror;
    varying float deep;

    // Two short-lived concentric wave trains at the blade tips. Their
    // centres stay behind on the pond after each rowing stroke.
    vec2 eddy(vec2 p, vec4 strike, float chop){
      float age=clock-strike.z;
      if(age>2.35 || strike.w<=0.)return vec2(0.);
      vec2 delta=p-strike.xy;
      float radius=length(delta);
      float front=radius-.14-age*.83+.042*chop;
      float envelope=1.-smoothstep(.04,.55,abs(front+.12));
      float slope=sin(24.*front)*envelope*(1.-smoothstep(.0,2.35,age));
      return delta/max(radius,.15)*slope*.115*strike.w;
    }
    void main(){
      vec2 p=world.xz;
      vec3 eye=cameraPosition-world;
      float dist=length(eye);
      vec3 v=eye/dist;
      // Crosswind and downwind components travel at different speeds.
      // Mip filtering removes small ripples before they shimmer at grazing angles.
      vec2 swell=texture2D(waveMap,p*.072-clock*vec2(.045,.026)).rg-.5;
      vec2 wind=texture2D(waveMap,p.yx*.186-clock*vec2(.027,.068)).gr-.5;
      vec2 grain=texture2D(waveMap,p*.87-clock*vec2(.159,-.073)).rg-.5;
      float gust=.79+.21*sin(dot(p,vec2(.37,.19))-clock*.53+2.*swell.x);
      vec2 slope=-(swell*.25+wind*.196+grain*.103)*gust;
      slope+=vec2(-.009,-.006)*cos(dot(p,vec2(.49,.31))-clock*2.32);
      vec2 f=vec2(sin(boat.z),-cos(boat.z));
      vec2 right=vec2(-f.y,f.x);
      vec2 local=vec2(dot(p-boat.xy,right),dot(p-boat.xy,f));
      float foam=0.;
      float speed=clamp(abs(boat.w)/3.65,0.,1.);
      float strength=speed*(.78+.22*speed);
      float nearHull=dot(local,local);
      if(nearHull<225.){
        // Diverging bow waves and a softer set off the stern. The leading
        // crest hugs the waterline, then spreads and breaks up in the wind.
        float dir=sign(boat.w);
        float run=2.6+.39*speed-local.y*dir;
        float flank=abs(local.x);
        float chop=wind.x+grain.y;
        float spread=.42*run+.95*(1.-exp(-2.1*max(0.,run)));
        float edge=flank-spread+.15*chop+.073*swell.y;
        float push=strength*smoothstep(-.15,1.01,run)*(1.-smoothstep(1.7,12.,run));
        float band=exp(-abs(edge)*2.82);
        float leading=sin(12.*edge+.38)*band;
        float following=sin(17.*edge-.75*run+chop)*exp(-abs(edge-.58)*2.8);
        vec2 outward=right*sign(local.x)+dir*f*(.42+1.99*exp(-2.1*max(run,0.)));
        slope+=outward*(leading*.232+following*.122)*push;
        float wash=push*smoothstep(3.0,4.6,run)*(1.-smoothstep(.37,1.5+.08*run,flank));
        slope+=wash*(wind+grain)*.45;
        slope+=eddy(p,port,chop)+eddy(p,starboard,chop);
        // Break up the crest into short patches of aerated water. Avoid
        // sub-pixel sparkling by using filtered, world-anchored turbulence.
        float froth=smoothstep(-.1,.45,grain.x+grain.y*.52+wind.y);
        float ridge=push*band*band;
        foam=(ridge*(.17+.92*froth)+wash*froth*.55)*(.62+.52*chop);
      }
      if(bath.w>0.){
        vec2 offset=p-bath.xy;
        float radius=length(offset);
        float ring=radius-.34*bath.z;
        slope+=offset/max(.01,radius)*bath.w*(1.-bath.z)*sign(ring)*exp(-abs(ring)*73.)*.19;
      }
      if(weather.x>0. && dist<27.){
        // One impact at a time per cell. Keep the ring inside its cell
        // and attenuate ripples smaller than a pixel at grazing angles.
        vec2 cell=p*1.82;
        vec3 seed=fract(floor(cell).xyx*vec3(.1031,.103,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        seed=fract((seed.xxy+seed.yzz)*seed.zyx);
        vec2 offset=fract(cell)-(.31+.38*seed.xy);
        float age=fract(skyState.w*1.54+seed.z);
        float radius=length(offset);
        float ring=radius-.295*sqrt(age);
        float power=weather.x*(1.-age)*(1.-smoothstep(9.,27.,dist));
        float rim=exp(-abs(ring)*51.);
        slope+=offset/max(.012,radius)*power*rim*sign(ring)*.31;
        foam+=power*rim*.43;
      }
      vec3 n=normalize(vec3(slope.x,1.,slope.y));
      float grazing=1.-clamp(dot(v,n),0.,1.);
      float fresnel=.033+.94*grazing*grazing*grazing*grazing;
      // Use a view-relative distortion, so the light stays on the same
      // face of a crest when looking across the channel or back at a pier.
      vec2 facing=v.xz/max(length(v.xz),.001);
      vec2 tilt=vec2(dot(slope,vec2(facing.y,-facing.x)), dot(slope,facing));
      vec2 uv=mirror.xy/max(.001,mirror.w)+tilt*vec2(.069,.23)/(1.+.032*dist);
      vec3 image=texture2D(tDiffuse,clamp(uv,.002,.998)).rgb;
      vec3 sky=mix(vec3(.28,.47,.67),vec3(.028,.062,.128),dusk);
      // Browsers without floating-point render targets still reflect the sky.
      image=mix(sky,image,reflection);
      vec3 reflected=reflect(-v,n);
      float shine=max(dot(reflected,gardenSun),0.);
      float spec=pow(shine,840.)*6.9+pow(shine,46.)*.31;

      vec3 depthTint=mix(vec3(.078,.161,.094),vec3(.008,.062,.061),deep);
      depthTint=mix(depthTint,mix(vec3(.075,.127,.148),vec3(.01,.047,.064),deep),seasons.w);
      depthTint*=mix(vec3(1.),vec3(.074,.145,.3),dusk);
      float sheen=clamp(.11+.87*fresnel-tilt.y*.43,0.,1.);
      vec3 water=mix(depthTint,image*vec3(.82,.92,.97),sheen);
      float hull=length(vec2(local.x,local.y*.36));
      water*=.52+.48*smoothstep(.52,1.23,hull);
      // A patch of bright sky breaks into glints on wind-facing facets
      // even when the sun itself is outside the reflected field of view.
      float glints=smoothstep(.046,.155,-tilt.y)*smoothstep(.0,.28,grain.y+.35*wind.x);
      water+=mix(vec3(1.,.91,.73),vec3(1.8,.67,.14),skyState.x)*spec*(1.-dusk)*(1.-skyState.z);
      water=mix(water,mix(vec3(.36,.44,.48),vec3(.032,.051,.082),dusk),weather.y*smoothstep(1.,70.,dist));
      water+=sky*glints*.17;
      water+=mix(vec3(.59,.78,.77),vec3(.12,.23,.34),dusk)*foam;
      if(dusk>0.){
        float gleam=max(dot(reflected,moon),0.);
        float lamp=texture2D(lampMap,.5+p/vec2(768.,576.)).r;
        float axis=dot(normalize(-v.xz+slope*.94),normalize(moon.xz));
        float trail=pow(max(axis,0.),390.)*smoothstep(.005,.048,slope.y)*fresnel;
        float deck=1.-smoothstep(.45,2.9,length(local-vec2(.126,1.61)));
        water+=dusk*(vec3(.59,.78,1.)*(1.-skyState.z)*(pow(gleam,860.)*1.65+.18*pow(gleam,65.)+.49*trail)
                    +vec3(.12,.052,.009)*(lamp+.48*deck)*(.7+slope.x*3.));
      }
      gl_FragColor=vec4(water,min(.99,mix(.23+.41*deep,.99,fresnel)+.25*foam));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
