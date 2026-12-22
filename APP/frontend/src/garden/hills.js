import * as T from 'three';
import { TAU } from './layout';
import { sunGLSL } from './sunlight';

// Three continuous ridges outside the walkable boundary. Each one has its
// own relief and tree line, so gaps open and close as you cross the lake.
export function woodedHills(scene, grove, ground, rock, dusk) {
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
        // Broken spurs descend from the highest crest. Each layer has a
        // distinct profile so the slopes separate as the boat moves.
        const gully = Math.abs(Math.sin(17 * a + 2.3 * t + band + 1.1 * Math.cos(a * 5)));
        const peak = [58, 142, 278][band] * (relief + 0.14 * (1 - gully));
        const facet =
          4 * Math.sin(53 * a + 3 * t + band) +
          6 * Math.sin(27 * a + 1.5 * t) +
          3 * Math.cos(121 * a + 2 * t);
        const h =
          peak * (t * t * (2.18 - 1.18 * t)) -
          (1 - t) * 12 +
          (random() - 0.5) * 4 +
          t * facet * (1 + 0.78 * band);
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
        if (k < 4 || (k < 8 && random() > 0.4 + 0.27 * Math.sin(a * 17 + t * 6))) continue;
        // Cluster evergreens along the crest and down the sun-facing slopes.
        for (let j = 0; j < (k === 8 ? 3 : 1); j++) {
          const fir = random() > 0.36;
          const tile = (fir ? 18 : 4) + Math.floor(random() * 2);
          const height = 8 + 14 * random(),
            width = height * 0.73;
          const px = point.x + z * (j - 1) * 3,
            pz = point.z - x * (j - 1) * 3;
          const origin = trees.length / 3;
          light.setRGB(0.62, 1.04, 0.68).multiplyScalar(0.65 + random() * 0.65);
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
    // Several hundred metres of green woodland lie between the pond
    // and these ridges. Preserve the shadows even at the far skyline.
    float range=smoothstep(170.,1220.,dist);
    float air=.23+.43*range;
    float mist=.33*(1.-smoothstep(0.,164.,world.y));
    float toward=clamp(dot(normalize(world-cameraPosition),${sunGLSL}),0.,1.);
    vec3 light=vec3(.45,.34,.21)*pow(toward,8.);
    vec3 fog=mix(vec3(.112,.159,.171),vec3(.182,.284,.36),range);
    gl_FragColor=vec4(mix(rgb,fog+light,air+mist),1.);
    gl_FragColor.rgb*=mix(vec3(1.),vec3(.044,.089,.179),dusk);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  `;
  function material(forest) {
    return new T.ShaderMaterial({
      uniforms: { dusk, tex: { value: forest ? grove : ground }, stone: { value: rock } },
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
        uniform sampler2D tex,stone;
        varying vec3 world, tint;
        varying vec2 coord;
        void main(){
          ${
            forest
              ? `
            vec4 leaves=texture2D(tex,coord);
            if(leaves.a<.27)discard;
            vec3 rgb=leaves.rgb*tint*(.95/max(.27,leaves.a));
          `
              : `
            vec2 point=vec2(world.x*.86-world.z*.5,world.y*1.25+world.z*.42+world.x*.24);
            float wood=texture2D(tex,point*.021).g;
            float glade=texture2D(tex,point*.0034).r;
            vec3 slope=normalize(cross(dFdx(world),dFdy(world)));
            float sun=max(0.,dot(slope,${sunGLSL}));
            vec3 ground=mix(vec3(.019,.051,.033),vec3(.09,.17,.053),smoothstep(.11,.31,glade));
            vec3 crag=texture2D(stone,point*.009+glade*.09).rgb;
            float face=smoothstep(.38,.92,1.-abs(slope.y)+wood*.63);
            float height=smoothstep(88.,223.,world.y+glade*107.);
            vec3 pigment=mix(ground*(.51+wood*2.3),crag*.83,face*height);
            vec3 rgb=pigment*(.56+.42*tint)*(.38+1.37*sun);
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
