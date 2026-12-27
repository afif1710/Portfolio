import * as T from 'three';
import { TAU } from './layout';
import { viewSlope } from './foliage';
import { weatherUniforms } from './climate';

// Three continuous ridges outside the walkable boundary. Each one has its
// own relief and tree line, so gaps open and close as you cross the lake.
export function woodedHills(scene, grove, ground, rock, dusk, climate) {
  const slopes = [],
    tint = [],
    sectors = Array.from({ length: 96 }, () => ({ indices: [], cards: [], bounds: new T.Box3() })),
    trees = [],
    colours = [],
    uv = [];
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
        const { indices, cards, bounds } =
          sectors[band * 32 + Math.min(31, Math.floor((i * 32) / resolution))];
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
        bounds.expandByPoint(point);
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
    const count = sectors.reduce((sum, w) => sum + w[index].length, 0);
    geo.setIndex(new T.BufferAttribute(new Uint16Array(count), 1).setUsage(T.DynamicDrawUsage));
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
    float toward=clamp(dot(normalize(world-cameraPosition),gardenSun),0.,1.);
    vec3 light=vec3(.45,.34,.21)*pow(toward,8.);
    vec3 fog=mix(vec3(.112,.159,.171),vec3(.182,.284,.36),range);
    rgb*=1.+seasons.z*vec3(1.46,-.14,-.18)+seasons.x*vec3(.21,.15,0.);
    rgb=mix(rgb,vec3(.52,.62,.74)*(.32+rgb.g*2.1),seasons.w*smoothstep(0.,94.,world.y+rgb.g*220.));
    vec3 landscape=mix(rgb,fog+light,air+mist);
    landscape=mix(landscape,landscape*vec3(1.4,.76,.58)+vec3(.22,.061,.015)*toward,skyState.x);
    landscape=mix(landscape,vec3(.437,.516,.582),min(.975,weather.y*1.14+skyState.z*.43));
    gl_FragColor=vec4(landscape,1.);
    gl_FragColor.rgb*=mix(vec3(1.),vec3(.044,.089,.179),dusk);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  `;
  function material(forest) {
    return new T.ShaderMaterial({
      uniforms: {
        ...climate.uniforms,
        dusk,
        tex: { value: forest ? grove : ground },
        stone: { value: rock },
      },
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
        ${weatherUniforms}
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
            float sun=max(0.,dot(slope,gardenSun));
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
  const land = mesh(slopes, tint, 'indices', material(false)).geometry;
  const forest = mesh(trees, colours, 'cards', material(true)).geometry;
  forest.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  // Keep both draw calls but send only wedges visible to the camera and
  // the wider pond mirror. The overlap covers the cards at sector seams.
  const center = new T.Vector3();
  for (const w of sectors) {
    w.bounds.getCenter(center);
    w.x = center.x;
    w.z = center.z;
    w.margin = w.bounds.getSize(center).length() * 0.5 + 44;
  }
  let lastX = Infinity,
    lastZ = Infinity,
    heading = 0,
    slope = 0;
  function pack(geo, key) {
    const buffer = geo.index;
    let n = 0;
    for (const w of sectors) {
      if (!w.visible) continue;
      buffer.array.set(w[key], n);
      n += w[key].length;
    }
    geo.setDrawRange(0, n);
    buffer.clearUpdateRanges();
    buffer.addUpdateRange(0, n);
    buffer.needsUpdate = true;
  }
  return (camera) => {
    const { x, z } = camera.position;
    const next = viewSlope(camera),
      yaw = -camera.rotation.y;
    if (
      (lastX - x) ** 2 + (lastZ - z) ** 2 < 225 &&
      Math.abs(yaw - heading) < 0.085 &&
      Math.abs(next - slope) < 0.04
    )
      return;
    lastX = x;
    lastZ = z;
    slope = next;
    heading = yaw;
    const vx = Math.sin(yaw),
      vz = -Math.cos(yaw);
    for (const w of sectors) {
      const dx = w.x - x,
        dz = w.z - z;
      w.visible = dx * vx + dz * vz + w.margin > Math.hypot(dx, dz) * (next - 0.092);
    }
    pack(land, 'indices');
    pack(forest, 'cards');
  };
}
