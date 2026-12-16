import * as T from 'three';
import { TAU } from './layout';

// Three continuous ridges outside the walkable boundary. Each one has its
// own relief and tree line, so gaps open and close as you cross the lake.
export function woodedHills(scene, grove, ground, dusk) {
  const slopes = [],
    tint = [],
    indices = [],
    trees = [],
    colours = [],
    uv = [],
    cards = [];
  let state = 10281;
  function random() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  const resolution = 428;
  const point = new T.Vector3();
  const light = new T.Color();
  for (let band = 0; band < 3; band++) {
    const radius = 485 + band * 245;
    const base = slopes.length / 3;
    const cols = resolution + 1;
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      for (let i = 0; i <= resolution; i++) {
        const a = (TAU * i) / resolution;
        const phase = band * 7.98 + a * 3;
        const x = Math.sin(a),
          z = Math.cos(a);
        const reach =
          radius + (t - 1) * (band ? 245 : 135) + 26 * Math.sin(phase + 1.2) + 16 * Math.sin(a * 6 + band);
        const relief =
          0.81 +
          0.24 * Math.sin(phase) +
          0.13 * Math.sin(a * 7 + band * 2.3) +
          0.064 * Math.sin(a * 14 + band + 2 * t) +
          0.04 * Math.sin(a * 23 + phase - t * 2) +
          0.014 * Math.sin(a * 61 + t * 6);
        const peak = (54 + band * 65) * relief;
        const facet =
          4 * Math.sin(53 * a + 3 * t + band) +
          6 * Math.sin(27 * a + 1.5 * t) +
          3 * Math.cos(121 * a + 2 * t);
        const h = peak * (t * t * (2.18 - 1.18 * t)) - (1 - t) * 12 + (random() - 0.5) * 4 + t * facet;
        point.set(x * reach, h, z * reach * 0.91);
        slopes.push(...point.toArray());
        const shade =
          (0.72 +
            0.45 * Math.sin(phase * 4 + t * 1.35) +
            0.24 * Math.cos(phase * 8.7 - t) +
            0.19 * random()) *
          (0.65 + 0.64 * t);
        tint.push(shade, shade, shade);
        if (k && i) {
          const q = base + k * cols + i;
          indices.push(q - cols - 1, q - cols, q, q - cols - 1, q, q - 1);
        }
        if (k < 6 || (k < 8 && random() > 0.33)) continue;
        // Cluster evergreens along the crest and down the sun-facing slopes.
        for (let j = 0; j < (k === 8 ? 3 : 1); j++) {
          const fir = random() > 0.36;
          const tile = (fir ? 18 : 4) + Math.floor(random() * 2);
          const height = 9 + 16 * random(),
            width = height * 0.73;
          const px = point.x + z * (j - 1) * 3,
            pz = point.z - x * (j - 1) * 3;
          const origin = trees.length / 3;
          light.setRGB(0.41, 0.61, 0.54).multiplyScalar(0.6 + random() * 0.43);
          for (let v = 0; v < 2; v++)
            for (let u = 0; u < 2; u++) {
              const w = (u - 0.5) * width * 2;
              trees.push(px + z * w, h - 6 + height * 1.37 * v, pz - x * w);
              uv.push(
                ((tile % 6) + 0.001 + 0.998 * u) / 6,
                (3 - Math.floor(tile / 6) + 0.001 + 0.998 * v) / 4,
              );
              colours.push(light.r, light.g, light.b);
            }
          cards.push(origin, origin + 1, origin + 2, origin + 1, origin + 3, origin + 2);
        }
      }
    }
  }
  function mesh(positions, colours, index, material) {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
    geo.setIndex(index);
    const m = new T.Mesh(geo, material);
    m.layers.enable(1);
    m.renderOrder = 3;
    scene.add(m);
    return m;
  }
  // Bake the colour of distant haze into the hill shading, including
  // stronger aerial perspective at the feet of the hills.
  const haze = `
    float dist=length(cameraPosition-world);
    float air=1.-exp(-.00109*max(0.,dist-125.));
    vec3 fog=mix(vec3(.215,.332,.391),vec3(.415,.551,.71),smoothstep(300.,1160.,dist));
    float mist=.33*(1.-smoothstep(0.,145.,world.y));
    gl_FragColor=vec4(mix(rgb,fog,clamp(air+mist,0.,.96)),1.);
    gl_FragColor.rgb*=mix(vec3(1.),vec3(.044,.089,.179),dusk);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  `;
  function material(forest) {
    return new T.ShaderMaterial({
      uniforms: { dusk, tex: { value: forest ? grove : ground } },
      side: T.DoubleSide,
      vertexColors: true,
      vertexShader: `
        varying vec3 world, tint;
        varying vec2 coord;
        void main(){
          world=position;
          tint=color;
          coord=uv;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader: `
        uniform float dusk;
        uniform sampler2D tex;
        varying vec3 world, tint;
        varying vec2 coord;
        void main(){
          ${
            forest
              ? `
            vec4 leaves=texture2D(tex,coord);
            if(leaves.a<.27)discard;
            vec3 rgb=leaves.rgb*tint*(.79/max(.27,leaves.a));
          `
              : `
            vec2 point=(world.xz+world.y*vec2(.5,.81));
            float wood=texture2D(tex,point*.016).g*3.4+texture2D(tex,point*.004).r;
            vec3 slope=normalize(cross(dFdx(world),dFdy(world)));
            float sun=max(0.,dot(slope,normalize(vec3(-.77,1.,-.54))));
            vec3 rgb=vec3(.083,.15,.119)*tint*(.43+wood)*(.36+.91*sun);
          `
          }
          ${haze}
        }`,
    });
  }
  mesh(slopes, tint, indices, material(false));
  mesh(trees, colours, cards, material(true)).geometry.setAttribute(
    'uv',
    new T.Float32BufferAttribute(uv, 2),
  );
}
