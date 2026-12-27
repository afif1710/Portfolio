import { court, falls, chimes, brook, launchField } from './layout';
import { detailLevel, upload, samplePigmentAtlas, shadeFolds, viewSlope } from './foliage';
import { surfaceGLSL } from './waves';
import { contactGLSL } from './climate';
import textures from './data/textures.json';
const ASSETS = '/garden/botany/';
const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// Measurements in metres. The radius is that of one open flower, not a clump.
// The four scanned plants at the start also establish the mesh archive order.
const plants = [
  ['Wood fern', 'scan', 0.48],
  ['Gazania', 'scan', 0.19],
  ['Periwinkle', 'scan', 0.37],
  ['Tufted grass', 'scan', 0.29],
  ['Hibiscus', 'hibiscus', 1.17, 0.105, '#ce4453', 5],
  ['Garden rose', 'rose', 0.89, 0.078, '#ee6f77', 9],
  ['Tea rose', 'rose', 1.1, 0.084, '#ffdbaa', 10],
  ['Peony', 'rose', 0.72, 0.103, '#ec9eb5', 12],
  ['Dahlia', 'double', 0.93, 0.102, '#dc334d', 15],
  ['Corn poppy', 'poppy', 0.64, 0.066, '#f74729', 5],
  ['Cosmos', 'daisy', 0.94, 0.066, '#e67bad', 8],
  ['Oxeye daisy', 'daisy', 0.57, 0.049, '#fffdf0', 22],
  ['Coneflower', 'cone', 0.84, 0.069, '#c266aa', 15],
  ['Black-eyed Susan', 'cone', 0.74, 0.064, '#ffc216', 14],
  ['Sunflower', 'sunflower', 1.63, 0.15, '#ffb308', 32],
  ['Marigold', 'double', 0.4, 0.046, '#ff921c', 14],
  ['Cornflower', 'double', 0.77, 0.039, '#5d74cf', 12],
  ['Lavender', 'spike', 0.68, 0.016, '#9683e0', 11],
  ['Rosemary', 'spike', 0.54, 0.011, '#b1b8da', 7],
  ['Scarlet sage', 'spike', 0.71, 0.025, '#dd353d', 8],
  ['Delphinium', 'spike', 1.24, 0.041, '#607de1', 15],
  ['Foxglove', 'bell', 1.16, 0.034, '#df89ba', 13],
  ['Bluebell', 'bell', 0.41, 0.023, '#8176c7', 7],
  ['Lupine', 'spike', 0.92, 0.026, '#aa6fc1', 18],
  ['Hydrangea', 'panicle', 1.13, 0.13, '#94a0e5', 5],
  ['Snowball viburnum', 'panicle', 1.36, 0.109, '#f3eed6', 5],
  ['Tulip', 'tulip', 0.51, 0.056, '#fb7b57', 6],
  ['Daylily', 'star', 0.84, 0.092, '#ed7b32', 6],
  ['White lily', 'star', 0.91, 0.095, '#fff1d6', 6],
  ['Bearded iris', 'iris', 0.78, 0.077, '#826cc7', 6],
  ['Hellebore', 'poppy', 0.39, 0.048, '#eccec9', 6],
  ['Anemone', 'poppy', 0.58, 0.057, '#ffefe9', 8],
  ['Zinnia', 'double', 0.72, 0.057, '#fa649e', 12],
  ['Canna', 'iris', 1.3, 0.079, '#f44323', 6],
  ['Gardenia', 'rose', 0.68, 0.061, '#fffbed', 6],
  ['Verbena', 'panicle', 0.56, 0.057, '#ac62c9', 5],
  ['Gerbera', 'daisy', 0.51, 0.072, '#fe8c5d', 25],
  ['Musk mallow', 'hibiscus', 0.69, 0.064, '#ffc4d5', 5],
  ['Hosta', 'broadleaf', 0.48],
  ['Fountain grass', 'grass', 0.94],
  ['Sedge', 'grass', 0.58],
  ['Cattail', 'reed', 1.53],
  ['White water lily', 'lily', 0.052, 0.122, '#fffbec', 12],
  ['Pink water lily', 'lily', 0.069, 0.127, '#f79ac1', 11],
  ['Yellow water lily', 'lily', 0.066, 0.087, '#fada6e', 10],
  ['Lotus', 'lotus', 0.52, 0.153, '#ffadbe', 10],
  ['Pickerelweed', 'spike', 0.65, 0.018, '#8c87d2', 11],
  ['Arrowhead', 'poppy', 0.66, 0.029, '#fffdf1', 3],
  ['Yellow flag iris', 'iris', 0.94, 0.068, '#f5cf35', 6],
  ['Marsh marigold', 'poppy', 0.36, 0.04, '#ffcc33', 6],
  ['Flowering rush', 'panicle', 0.98, 0.062, '#f1b9d0', 5],
  ['Wild shrub', 'scan', 1.31],
  ['Wild shrub', 'scan', 1.12],
  ['Meadow shrub', 'scan', 0.5],
  ['Ground cover', 'scan', 0.27],
  // The courtyard cultivars stay modelled in three dimensions inside
  // the walls. They have no entries in the distant border atlas.
  ['Blue poppy', 'poppy', 0.81, 0.07, '#69bafa', 5],
  ['Black tulip', 'tulip', 0.63, 0.063, '#51203c', 6],
  ['Chocolate cosmos', 'daisy', 0.77, 0.054, '#8f2830', 8],
].map(([name, form, height, radius, tint, count]) => ({ name, form, height, radius, tint, count }));

// All surfaces share a texture atlas. Each blade has a crease, a slight twist
// and a weighted tip. A flower head uses its own tilted coordinate system.
function specimen(T, plant, random, simplified = false) {
  const { name, form, height, radius, count, tint } = plant;
  const { sin, cos, PI } = Math;
  const positions = [],
    uv = [],
    colors = [],
    indices = [];
  const white = new T.Color('#fffbf2');
  const pollen = new T.Color('#ffc13c');
  const leaf = new T.Color(['rose', 'hibiscus', 'panicle'].includes(form) ? '#527438' : '#709447');
  const shadow = new T.Color('#233e1c'),
    throat = new T.Color('#62192c');
  const bloom = new T.Color(tint || '#ffffff');
  const root = new T.Vector3();
  const upright = new T.Vector3(0, 1, 0);
  const vertex = new T.Vector3();
  const tone = new T.Color();
  const axis = new T.Vector3();
  let nectar;

  function surface(across, length, tile, point, pinched = '') {
    const offset = positions.length / 3;
    for (let j = 0; j <= length; j++) {
      const t = j / length;
      const apex = (j === 0 && pinched) || (j === length && pinched === 'both');
      for (let i = 0; i <= across; i++) {
        const u = apex ? 0.5 : i / across;
        point(u, t);
        positions.push(vertex.x, vertex.y, vertex.z);
        colors.push(tone.r, tone.g, tone.b);
        // The final tile is a seed disc in polar coordinates, with an
        // unpigmented swatch in its upper left for stems and small buds.
        if (tile === 9) uv.push((2.5 + 0.455 * t * cos(TAU * u)) / 3, (0.5 + 0.455 * t * sin(TAU * u)) / 3);
        else if (tile === 8) uv.push(2.05 / 3, 0.95 / 3);
        else uv.push(((tile % 3) + 0.01 + u * 0.98) / 3, 1 - (Math.floor(tile / 3) + 0.99 - t * 0.98) / 3);
        if (i && j) {
          const d = offset + j * (across + 1) + i;
          const b = d - across - 1;
          // Use a fan where a row meets at one point. Avoid processing
          // thousands of zero-area triangles in a dense bed.
          if (j !== 1 || !pinched) indices.push(b - 1, d - 1, b);
          if (!apex) indices.push(b, d - 1, d);
        }
      }
    }
  }
  function rod(a, b, width, tip, color) {
    const orientation = new T.Quaternion().setFromUnitVectors(upright, axis.subVectors(b, a).normalize());
    surface(simplified ? 3 : 4, 1, 8, (u, t) => {
      const r = width + t * (tip - width);
      vertex
        .set(r * cos(TAU * u), 0, r * sin(TAU * u))
        .applyQuaternion(orientation)
        .add(t ? b : a);
      tone.copy(color).multiplyScalar(0.67 + 0.33 * t);
    });
  }
  function bead(center, w, h, color, slices = 5, rotation) {
    surface(
      simplified && w < 0.027 ? 4 : slices,
      simplified || w < 0.007 ? 2 : 3,
      8,
      (u, t) => {
        const r = w * sin(t * PI);
        vertex.set(r * cos(TAU * u), -h * cos(t * PI), r * sin(TAU * u));
        if (rotation) vertex.applyQuaternion(rotation);
        vertex.add(center);
        tone.copy(color).multiplyScalar(0.56 + 0.51 * t);
      },
      'both',
    );
  }
  function blade(base, angle, reach, rise, width, arc, narrow = false) {
    const twist = (random() - 0.5) * 1.05;
    const pigment = leaf.clone().lerp(shadow, random() * 0.43);
    // A broad blade needs a rounded shoulder and a tapering, slightly
    // drooping point. Keep the finer lawn blades on the cheaper mesh.
    const broad = !narrow && width > 0.046;
    const heart = broad && form === 'sunflower';
    surface(
      simplified ? (broad ? 2 : 1) : broad ? 4 : 2,
      simplified ? 3 : narrow ? 3 : heart ? 9 : broad ? 6 : 4,
      narrow ? 6 : 4,
      (u, t) => {
        const a = angle + twist * t * t;
        const profile = narrow
          ? 0.33 + 0.67 * sin(t * PI * 0.92) ** 0.7 - 0.48 * t ** 3
          : heart
            ? 0.026 + 1.21 * sin(PI * t ** 0.74) ** 0.79 * (1.16 - 0.36 * t)
            : 0.04 + 0.96 * sin(PI * t) ** 0.78;
        const edge = (2 * u - 1) * width * profile * (0.97 + 0.074 * sin(t * 24 + angle + u * 3.9));
        const distance = reach * (narrow ? t * t : t) - (heart ? Math.abs(edge) * 0.48 * (1 - t) : 0);
        const camber = broad
          ? width *
            (0.095 * sin(17 * t + angle + u * 4) * (2 * u - 1) ** 2 * profile -
              0.44 * t ** 4 +
              0.17 * sin(PI * t) * sin(angle))
          : 0;
        vertex
          .set(
            distance * cos(a) - edge * sin(a),
            rise * t + arc * t * (1 - t) * 4 + Math.abs(edge) * (0.34 - 0.21 * t) + edge * twist + camber,
            distance * sin(a) + edge * cos(a),
          )
          .add(base);
        tone.copy(pigment).multiplyScalar(0.44 + t * 0.65 + u * 0.14 + 0.12 * sin(t * 3.4 + angle * 6));
        if (!narrow) {
          tone.r *= 0.75 + 0.32 * t;
          tone.b *= 1.14 + 0.27 * cos(angle * 7);
          tone.multiplyScalar(1 + (u - 0.5) * 0.4 * sin(angle * 4.4));
        }
        if (broad) tone.lerp(shadow, 0.12 + 0.16 * sin(t * PI + angle) ** 2);
      },
      simplified ? 'both' : '',
    );
  }
  function disk(base, angle, reach, lift, r) {
    const end = base.clone().add(new T.Vector3(cos(angle) * reach, lift, sin(angle) * reach));
    if (lift > 0.08) rod(base, end, 0.005, 0.0035, leaf);
    surface(19, 3, 7, (u, t) => {
      const a = angle + 0.15 + u * (TAU - 0.3);
      const edge = r * t * (1 + 0.049 * cos(6 * a) + 0.019 * sin(a * 13));
      vertex
        .set(edge * cos(a), r * t * t * (0.065 + 0.047 * sin(5 * a)) + 0.009 * t * cos(a), edge * sin(a))
        .add(end);
      tone
        .copy(leaf)
        .lerp(shadow, 0.18 + 0.34 * t)
        .multiplyScalar(1 + 0.13 * cos(a * 18) + 0.085 * sin(a * 7.1));
    });
  }
  function head(center, rotation) {
    const layerCount = { rose: 4, double: 3, lily: 3, lotus: 3, tulip: 2 }[form] || 1;
    const centerColor =
      { poppy: '#4c3029', cone: '#6f3a13', sunflower: '#864424', iris: '#ffc749' }[form] || '#f7b835';
    const heart = new T.Color(centerColor);
    const core =
      radius * ({ sunflower: 0.49, cone: 0.27, daisy: 0.23, double: 0.18, iris: 0.075 }[form] || 0.16);
    const sunflower = form === 'sunflower';
    const soft = ['poppy', 'rose', 'hibiscus', 'tulip'].includes(form);
    for (let layer = 0; layer < layerCount; layer++) {
      const ring = count - (layerCount > 2 ? layer : 0);
      const phase = layer * GOLDEN_ANGLE + random() * 0.35;
      for (let p = 0; p < ring; p++) {
        const a = phase + ((p + random() * 0.16) * TAU) / ring;
        const opening = (random() - 0.5) * (form === 'lily' ? 0.21 : 0.45);
        const whorl = sunflower && p % 2 ? 1 : 0;
        const length = radius * (0.92 + random() * 0.16) * (1 - layer * 0.155 - whorl * 0.085);
        const width = length * (soft ? 1.46 : sunflower ? 1.34 : 1.1) * sin(PI / ring);
        const hue = bloom.clone().lerp(white, random() * 0.047);
        const iris = form === 'iris';
        const uprightPetal = iris && p % 2 === 0;
        const cup = form === 'tulip' ? 1.08 : form === 'rose' ? 0.53 + layer * 0.29 : layer * 0.24;
        const fall = sunflower
          ? 0.42 + 0.19 * sin(p * 2.9)
          : ['cone', 'star', 'hibiscus'].includes(form)
            ? 0.56
            : 0.18;
        const openingHeight = opening + cup + (uprightPetal ? 0.89 : 0);
        const edgeCurl = form === 'rose' ? -0.185 : iris ? 0.32 : 0.19;
        const wide = soft || iris || form === 'star';
        // Outer petals define the silhouette. Spend fewer triangles on the tight centre.
        surface(
          simplified
            ? (wide && layer < 2) || sunflower
              ? 2
              : 1
            : soft && !layer
              ? 8
              : wide
                ? 5
                : sunflower
                  ? 4
                  : 3,
          simplified ? 2 : (wide || sunflower) && layer < 2 ? 6 : 3,
          5,
          (u, t) => {
            const side = u * 2 - 1;
            const sweep = a + (layerCount > 1 ? 0.25 : 0.075) * t + opening * 0.35 * t * t;
            const shape = sunflower
              ? 0.21 + 0.8 * sin(t * 2.92) ** 0.74
              : soft
                ? 0.09 + 0.91 * sin(t * 2.48) ** 0.84
                : 0.095 + 0.91 * sin(t * PI) ** 0.72;
            // Unfurl the rim unevenly, with fine folds converging at the throat.
            const fold = sin(u * 18 + a * 3 + t * 1.2);
            const offset = side * width * shape * (1 + 0.07 * fold * t * t);
            const curl = length * (1 - t * 0.46 * cup) * t;
            const rim = t ** 4 * (sunflower ? 0.021 * fold : 0.042 * sin(23 * u + p) + 0.031 * fold);
            const extent =
              (core * 0.57 + curl * (1 - (core / radius) * 0.65)) * (1 - side * side * t ** 3 * 0.17 + rim);
            let lift = 0.36 * t - fall * t ** 3 + openingHeight * t;
            if (iris && !uprightPetal) lift -= t ** 3 * 0.66;
            if (form === 'rose')
              lift += 0.16 * sin(t * PI) - 0.18 * t ** 4 + 0.086 * sin(a * 2 + u * 7.5) * t ** 3;
            if (form === 'tulip') lift += 0.19 * t;
            lift += side * side * shape * edgeCurl + 0.08 * side * t + 0.043 * t * sin(u * 10 + a);
            lift += (soft ? 0.062 : 0.034) * fold * t * t + 0.044 * side * side * sin(a + 3 * t);
            if (sunflower)
              lift += 0.075 * sin(9 * p + 2 * t) * t + side * t * opening * 0.57 + whorl * 0.13 * t;
            vertex.set(
              extent * cos(sweep) - offset * sin(sweep),
              lift * length,
              extent * sin(sweep) + offset * cos(sweep),
            );
            vertex.applyQuaternion(rotation).add(center);
            tone
              .copy(hue)
              .lerp(white, (sunflower ? 0.024 : 0.095) * t ** 4)
              .multiplyScalar((0.17 + 0.92 * Math.sqrt(t)) * (1 - 0.068 * layer + 0.093 * fold));
            // Recessed folds and the lip in front of the next petal.
            tone.multiplyScalar((1 + side * 0.15 * shape) * (0.95 + 0.12 * sin(p * 11.3 + layer)));
            if (sunflower) {
              tone.g *= 0.43 + 0.75 * t;
              tone.multiplyScalar(0.83 + 0.19 * whorl + 0.08 * sin(5 * p));
              tone.b *= 0.32 + 0.51 * t;
            }
            if (form === 'hibiscus') {
              tone.lerp(throat, 0.96 * (1 - t) ** 2.4);
              tone.multiplyScalar(0.77 + 0.28 * t + 0.13 * sin(a + u * 11));
              tone.lerp(white, 0.117 * (u - 0.47) ** 2 * t);
            }
            if (iris) {
              tone.lerp(throat, 0.36 * (1 - t));
              if (!uprightPetal) {
                const flame = Math.max(0, 1 - Math.abs(side) * 2.15);
                tone.lerp(white, flame * (1 - t * t));
                tone.lerp(pollen, flame ** 2 * Math.max(0, 1.3 - t * 1.5));
              }
            }
            if (form === 'rose' || form === 'lotus' || form === 'lily') {
              tone.lerp(throat, 0.22 * (1 - t) ** 2);
              tone.lerp(white, (0.17 + 0.08 * fold) * t ** 4);
            }
          },
          simplified ? 'base' : '',
        );
      }
    }
    const coreLift = form === 'cone' ? core * 0.83 : core * 0.39;
    const top = center.clone().add(new T.Vector3(0, coreLift, 0).applyQuaternion(rotation));
    // Keep the disc perpendicular to the flower's face even when the stem nods.
    if (sunflower) {
      bead(center, core * 0.98, core * 0.42, leaf, simplified ? 10 : 14, rotation);
      // Ribbed, overlapping bracts around the back of a nodding head.
      for (let i = 0; !simplified && i < 17; i++) {
        const a = i * GOLDEN_ANGLE;
        surface(2, 3, 4, (u, t) => {
          const lobe = (2 * u - 1) * sin(t * PI) * 0.31;
          const r = 0.08 + t * (1.12 + 0.12 * cos(i * 3.1));
          vertex
            .set(
              r * cos(a) - lobe * sin(a),
              -0.47 + 0.52 * t * t + 0.26 * Math.abs(lobe),
              r * sin(a) + lobe * cos(a),
            )
            .multiplyScalar(core)
            .applyQuaternion(rotation)
            .add(center);
          tone
            .copy(leaf)
            .lerp(shadow, 0.45 + 0.23 * sin(a * 3))
            .multiplyScalar(0.42 + 0.68 * t);
        });
      }
      const ochre = new T.Color('#f59b28');
      surface(
        simplified ? 12 : 28,
        simplified ? 3 : 7,
        9,
        (u, t) => {
          const a = TAU * u;
          // Every sector shares the same centre point, even on a tilted disc.
          const speck = Math.min(1, 7 * t) * cos(a * 13 - t * 21) * sin(7 * a + 37 * t);
          const dome = 0.56 - 0.24 * t ** 4 + 0.087 * sin(PI * t) + 0.028 * speck;
          vertex
            .set(core * t * cos(a), core * dome, core * t * sin(a))
            .applyQuaternion(rotation)
            .add(center);
          tone
            .copy(heart)
            .lerp(ochre, t ** 4 * 0.75)
            .multiplyScalar(0.91 + 0.23 * speck + 0.52 * t);
        },
        'base',
      );
      // Small pollen tips spiralling out to the rim.
      for (let i = 0; !simplified && i < 46; i++) {
        const a = i * GOLDEN_ANGLE,
          r = 0.82 + 0.15 * sin(2.7 * i);
        const floret = new T.Vector3(r * cos(a), 0.56 - 0.24 * r ** 4 + 0.087 * sin(PI * r), r * sin(a))
          .multiplyScalar(core)
          .applyQuaternion(rotation)
          .add(center);
        bead(floret, 0.0024, 0.003, r > 0.86 && i % 3 ? ochre : heart, 3, rotation);
      }
    } else bead(top, core, coreLift * 1.08, heart, 9, rotation);
    if (!nectar) {
      const lift =
        radius *
        ({ rose: 0.58, double: 0.38, tulip: 0.85, iris: 0.51, hibiscus: 0.46, star: 0.37 }[form] || 0);
      nectar = center
        .clone()
        .add(new T.Vector3(0, Math.max(coreLift * 2.06, lift), 0).applyQuaternion(rotation));
    }
    if (simplified) return;
    if (form === 'hibiscus' || form === 'star') {
      const pistil = form === 'hibiscus';
      for (let i = 0; i < (pistil ? 1 : 6); i++) {
        const a = (i * TAU) / 6;
        const r = pistil ? 0 : radius * 0.2;
        const stigma = new T.Vector3(r * cos(a), radius * (pistil ? 0.84 : 0.53), r * sin(a))
          .applyQuaternion(rotation)
          .add(center);
        rod(center, stigma, radius * 0.038, radius * 0.019, pistil ? bloom : white);
        bead(stigma, radius * 0.048, radius * 0.063, pollen);
        if (pistil)
          for (let j = 0; j < 12; j++) {
            const t = new T.Vector3(0.007 * cos(j * 2.4), -j * 0.0018, 0.007 * sin(j * 2.4))
              .applyQuaternion(rotation)
              .add(stigma);
            bead(t, 0.0024, 0.0024, pollen, 3);
          }
      }
    } else if (!sunflower && !['tulip', 'rose', 'double', 'iris'].includes(form)) {
      for (let i = 0; i < 15; i++) {
        const a = i * GOLDEN_ANGLE,
          r = core * Math.sqrt((i + 0.5) / 15);
        const seed = new T.Vector3(r * cos(a), coreLift * (1 - ((r * r) / (core * core)) * 0.5), r * sin(a))
          .applyQuaternion(rotation)
          .add(top);
        bead(seed, core * 0.15, core * 0.21, i % 3 ? heart : pollen, 3);
      }
    }
  }
  function bells(start, end) {
    for (let i = 0; i < count; i++) {
      const t = i / count,
        a = i * GOLDEN_ANGLE;
      const stem = start.clone().lerp(end, t);
      const length = radius * (2.44 - 1.11 * t);
      const radial = new T.Vector3(cos(a), -0.94 + 0.49 * t, sin(a)).normalize();
      const axisRotation = new T.Quaternion().setFromUnitVectors(upright, radial);
      const phase = 0.76 * i;
      surface(simplified ? 6 : 10, simplified ? 2 : 4, 5, (u, v) => {
        const arc = u * TAU;
        const lobe = cos(arc * 5 + phase);
        const lower = cos(arc - a);
        const r = length * (0.072 + 0.29 * Math.sin(1.8 * v) ** 0.6 + 0.127 * v ** 5 + 0.023 * lobe * v ** 4);
        vertex
          .set(r * cos(arc), length * v * (1 + (0.089 * lobe + 0.139 * lower) * v ** 3), r * sin(arc) * 0.93)
          .applyQuaternion(axisRotation)
          .add(stem);
        tone
          .copy(bloom)
          .lerp(white, 0.06 + 0.23 * v ** 3 + 0.07 * sin(phase))
          .multiplyScalar(0.5 + 0.52 * v);
      });
    }
  }
  function florets(center, r, n, size) {
    // A shaded mass of young florets sits behind the open outer ring.
    // Preserve the scalloped silhouette without showing sky through the head.
    surface(simplified ? 10 : 17, simplified ? 4 : 7, 8, (u, t) => {
      const a = TAU * u,
        b = 2.15 * t;
      const ridges = sin(9 * a + 3 * b) * sin(13 * b + 2 * a);
      const d = r * (0.91 + 0.055 * ridges);
      vertex.set(cos(a) * d * sin(b), d * cos(b), sin(a) * d * sin(b)).add(center);
      tone.copy(bloom).multiplyScalar(0.56 - 0.34 * t + 0.081 * ridges);
    });
    for (let i = 0; i < n; i++) {
      if (simplified && i % 3 === 1) {
        // Consume the floret tint so the next branch has the same pose.
        random();
        continue;
      }
      const angle = i * GOLDEN_ANGLE,
        y = 1 - (i / n) * 1.29,
        width = Math.sqrt(1 - y * y);
      const direction = new T.Vector3(cos(angle) * width, y, sin(angle) * width);
      const point = center.clone().addScaledVector(direction, r);
      const rotation = new T.Quaternion().setFromUnitVectors(upright, direction);
      const tint = bloom
        .clone()
        .lerp(white, random() * 0.21)
        .multiplyScalar(0.78 + 0.17 * y);
      const turn = angle * 0.71;
      const base = positions.length / 3;
      // Each floret is a shallow cup with four rounded sepals. A shared
      // hub replaces the overlapping centre triangles of the original mesh.
      function add(u, v, lift, shade, colour) {
        vertex
          .set(u * size, lift * size, v * size)
          .applyQuaternion(rotation)
          .add(point);
        positions.push(vertex.x, vertex.y, vertex.z);
        tone.copy(colour).multiplyScalar(shade);
        colors.push(tone.r, tone.g, tone.b);
        // The simplified silhouette reaches 1.43 radii at its lobes.
        const extent = simplified ? 0.33 : 0.41;
        uv.push((2.5 + extent * u) / 3, (1.5 + extent * v) / 3);
      }
      add(0, 0, 0.165, 0.64, tint);
      // Keep each floret centred on the same branch at both detail levels.
      const segments = simplified ? 8 : 20;
      for (let j = 0; j < segments; j++) {
        const theta = (TAU * j) / segments;
        const a = theta + turn;
        const lobe = Math.sin(theta * 2) ** 2;
        const reach = (simplified ? 0.75 : 0.48) + 0.62 * Math.sqrt(lobe) + 0.06 * sin(3 * theta + angle);
        const lift = 0.15 + 0.27 * reach + 0.12 * sin(3 * a) + 0.1 * cos(6 * theta + angle);
        add(reach * cos(a), reach * sin(a), lift, 0.77 + 0.25 * lobe + 0.14 * cos(a), tint);
        indices.push(base, base + 1 + ((j + 1) % segments), base + 1 + j);
      }
    }
  }
  function stem(rootPos, end, thickness, leaves, leafScale) {
    const bend = rootPos.clone().lerp(end, 0.53);
    bend.x += (random() - 0.5) * 0.078;
    bend.z += (random() - 0.5) * 0.078;
    rod(rootPos, bend, thickness, thickness * 0.82, shadow);
    rod(bend, end, thickness * 0.82, thickness * 0.42, leaf);
    for (let i = 0; i < leaves; i++) {
      const t = 0.118 + (0.76 * i) / leaves;
      const start =
        t < 0.53 ? rootPos.clone().lerp(bend, t / 0.53) : bend.clone().lerp(end, (t - 0.53) / 0.47);
      const length = leafScale * (1.08 - t * 0.64) * (0.78 + 0.38 * random());
      blade(
        start,
        GOLDEN_ANGLE * i + end.z * 14,
        length,
        (random() - 0.18) * length * 0.61,
        length * 0.32,
        length * 0.33,
      );
    }
  }
  function spike(base, end) {
    for (let i = 0; i < count; i++) {
      const t = i / count,
        a = GOLDEN_ANGLE * i;
      const origin = base.clone().lerp(end, t);
      const r = radius * (1.16 - t * 0.49);
      const angle = new T.Quaternion().setFromUnitVectors(
        upright,
        new T.Vector3(cos(a), 0.38 + t * 0.92, sin(a)).normalize(),
      );
      const variation = bloom.clone().lerp(white, 0.1 * random() + t * 0.08);
      surface(
        simplified ? 6 : 10,
        1,
        5,
        (u, v) => {
          const lobe = 0.77 + 0.24 * cos(TAU * 5 * u);
          const width = r * v * lobe;
          vertex
            .set(cos(TAU * u) * width, r * v * (1.2 + lobe * 0.42), sin(TAU * u) * width)
            .applyQuaternion(angle)
            .add(origin);
          tone.copy(variation).multiplyScalar(0.4 + 0.88 * v);
          if (!v) tone.lerp(pollen, 0.2);
        },
        'base',
      );
    }
  }

  if (form === 'lily' || form === 'lotus') {
    const tall = form === 'lotus';
    for (let i = 0; i < 4; i++) {
      const level = tall && i % 2 ? 0.15 + random() * 0.2 : 0.018 + random() * 0.007;
      disk(root, i * GOLDEN_ANGLE, 0.14 + i * 0.058, level, 0.097 + random() * 0.076);
    }
    const top = new T.Vector3(0, height, 0);
    rod(root, top, 0.006, 0.005, leaf);
    head(top, new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.24));
  } else if (form === 'grass' || form === 'reed' || form === 'broadleaf') {
    const broad = form === 'broadleaf';
    for (let i = 0; i < (broad ? 15 : 32); i++) {
      const y = height * (0.2 + random() * 0.68);
      const w = broad ? 0.076 : 0.009;
      blade(root, i * GOLDEN_ANGLE, height * (0.97 - (y / height) * 0.81), y, w, 0.16 * height, !broad);
    }
    if (form === 'reed' || name === 'Fountain grass')
      for (let i = 0; i < 4; i++) {
        const tip = new T.Vector3(
          0.18 * cos(i * 2.4),
          height * (0.82 + random() * 0.18),
          0.18 * sin(i * 2.4),
        );
        const seed = tip.clone().multiplyScalar(0.87);
        rod(root, tip, 0.004, 0.001, leaf);
        rod(seed, tip, 0.016, 0.012, new T.Color(form === 'reed' ? '#673d21' : '#d4bf8a'));
      }
  } else {
    const isSpike = form === 'spike';
    const bell = form === 'bell';
    const shrub = ['rose', 'panicle', 'hibiscus'].includes(form);
    const strap = ['star', 'iris', 'tulip'].includes(form);
    const arms = shrub || isSpike ? 3 : 1;
    const base = new T.Vector3(0, shrub ? height * 0.32 : 0, 0);
    if (shrub) {
      rod(root, base, 0.009, 0.007, shadow);
      for (let i = 0; i < 7; i++) {
        const origin = root.clone().lerp(base, 0.16 + random() * 0.8);
        blade(origin, i * GOLDEN_ANGLE, 0.12 + random() * 0.12, 0.08, 0.051, 0.055);
      }
    }
    if (isSpike || strap || bell || name === 'Arrowhead') {
      const width = isSpike ? 0.015 : form === 'tulip' ? 0.059 : 0.032;
      for (let i = 0; i < 12; i++) {
        blade(
          root,
          i * GOLDEN_ANGLE,
          height * (0.16 + random() * 0.29),
          height * (0.23 + random() * 0.48),
          width,
          0.085,
          true,
        );
      }
    }
    for (let i = 0; i < arms; i++) {
      const reach = height * (i === 0 ? 0.065 : 0.21 + 0.047 * sin(3.4 * i));
      const a = i * GOLDEN_ANGLE;
      const end = new T.Vector3(reach * cos(a), height * (1 - i * 0.117), reach * sin(a));
      const leafCount = strap ? 0 : isSpike ? 3 : shrub ? 8 : 7;
      stem(base, end, 0.0035 + height * 0.003, leafCount, Math.min(0.29, height * (isSpike ? 0.18 : 0.31)));
      if (form === 'panicle') florets(end, radius * 0.74, 32, radius * 0.34);
      else if (isSpike) spike(base.clone().lerp(end, 0.69), end);
      else if (bell) bells(base.clone().lerp(end, 0.54), end);
      else {
        const tilt = form === 'sunflower' || form === 'hibiscus' ? 1.04 : 0.22 + random() * 0.68;
        const rotation = new T.Quaternion().setFromAxisAngle(new T.Vector3(sin(a), 0, -cos(a)), tilt);
        head(end, rotation);
      }
    }
    if (!shrub && !strap && !isSpike && !bell) {
      for (let i = 0; i < 8; i++) {
        const reach = height * (0.12 + random() * 0.17);
        blade(root, i * GOLDEN_ANGLE, reach, reach * 0.64, reach * 0.28, reach * 0.38);
      }
    }
    // Smaller, unbroken buds catch the light between the open heads.
    if (!strap && !isSpike && !bell && form !== 'sunflower' && form !== 'panicle') {
      for (let i = 0; i < 2; i++) {
        const reach = height * (0.12 + 0.09 * random()),
          a = GOLDEN_ANGLE * (i + 0.53);
        const tip = new T.Vector3(cos(a) * reach, height * (0.53 + random() * 0.35), sin(a) * reach);
        const bud = radius * (0.14 + random() * 0.09);
        stem(base, tip, 0.0035, 3, height * 0.135);
        bead(tip, bud, bud * 1.37, bloom);
        tip.y -= bud * 0.72;
        bead(tip, bud * 0.99, bud * 0.77, leaf);
      }
    }
  }
  // Restore pigment lost to translucency and highlight compression. Restrict
  // the adjustment to the petal tile and taper it out for whites and creams.
  // Doing it once per specimen also gives the baked distant views the same hue.
  for (let i = 0, j = 0; i < uv.length; i += 2, j += 3) {
    if (uv[i] < 2 / 3 || uv[i + 1] < 1 / 3 || uv[i + 1] > 2 / 3) continue;
    const peak = Math.max(colors[j], colors[j + 1], colors[j + 2]);
    const low = Math.min(colors[j], colors[j + 1], colors[j + 2]);
    const amount = Math.min(1, Math.max(0, ((peak - low) / peak - 0.18) * 1.65));
    for (let c = j; c < j + 3; c++) colors[c] *= 1 + amount * ((0.62 * colors[c]) / peak - 0.35);
  }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  mesh.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  mesh.setIndex(indices);
  mesh.computeVertexNormals();
  shadeFolds(mesh);
  mesh.userData.nectar = nectar;
  return mesh;
}

// Each scan starts with its vertex and index counts. Signed 16-bit components
// keep the leaves, normals and packed UVs to 16 bytes per vertex on disk.
function scans(T, buffer) {
  const result = [];
  let offset = 0;
  while (offset < buffer.byteLength) {
    const header = new DataView(buffer, offset, 8);
    const count = header.getUint32(0, true),
      indices = header.getUint32(4, true);
    const src = new Int16Array(buffer, offset + 8, count * 8);
    const pos = new Float32Array(count * 3),
      normal = new Float32Array(count * 3),
      uv = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < 3; j++) {
        pos[i * 3 + j] = src[i * 8 + j] / 20000;
        normal[i * 3 + j] = src[i * 8 + j + 3] / 30000;
      }
      uv[i * 2] = src[i * 8 + 6] / 30000;
      uv[i * 2 + 1] = 1 - src[i * 8 + 7] / 30000;
    }
    const shape = new T.BufferGeometry();
    shape.setAttribute('position', new T.BufferAttribute(pos, 3));
    shape.setAttribute('normal', new T.BufferAttribute(normal, 3));
    shape.setAttribute('uv', new T.BufferAttribute(uv, 2));
    shape.setAttribute('color', new T.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
    offset += 8 + src.byteLength;
    shape.setIndex(new T.BufferAttribute(new Uint16Array(buffer, offset, indices), 1));
    offset += 2 * indices;
    shadeFolds(shape);
    result.push(shape);
  }
  return result;
}
function generator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Indices into the species catalogue above. Each bed has a principal drift,
// a second ribbon of blooms and a low border. Neighbours share a palette.
const drifts = {
  rose: [
    [5, 6, 5, 7],
    [8, 34, 21, 32],
    [30, 2, 17],
  ],
  lavender: [
    [17, 17, 23],
    [20, 18, 11],
    [18, 1, 17],
  ],
  hibiscus: [
    [4, 37, 4],
    [19, 28, 27],
    [36, 2, 15],
  ],
  meadow: [
    [9, 10, 13, 14, 11],
    [12, 16, 32, 11],
    [1, 3, 15],
  ],
  orchard: [
    [11, 31, 10],
    [9, 16, 14],
    [22, 1, 3],
  ],
  iris: [
    [29, 28, 29],
    [27, 20, 31],
    [22, 26, 38],
  ],
  shade: [
    [24, 25, 21],
    [30, 38, 35],
    [22, 0, 2],
  ],
  wood: [
    [0, 38, 0],
    [21, 25, 22],
    [30, 3, 0],
  ],
  glass: [
    [33, 34, 8],
    [19, 24, 28],
    [36, 15, 38],
  ],
  tropical: [
    [33, 4, 37],
    [27, 19, 35],
    [38, 36, 2],
  ],
  pond: [
    [48, 46, 50],
    [40, 47, 41],
    [49, 40],
  ],
};
const BIN = 10;
const binKey = (x, z) => x * 1024 + z;
const floating = (id) => id >= 42 && id <= 45;

// Naturalised swaths in gaps between the larger beds. Each has a taller
// flowering spine and a lower ribbon along the path, with open lawn between.
const borders = [
  [9, 16],
  [12, 15],
  [20, 32],
  [10, 26],
  [13, 35],
  [19, 36],
  [8, 17],
  [27, 29],
];
export function plantBorders(layout, place) {
  const random = generator(7603);
  for (const { line, width, type } of layout.paths) {
    const inner = type === 'brick' || line.length === 2;
    let next = 4 + random() * 5;
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1],
        b = line[i];
      const length = Math.hypot(b.x - a.x, b.z - a.z);
      const dx = (b.x - a.x) / length,
        dz = (b.z - a.z) / length;
      for (; next < length; next += inner ? 8 + random() * 6 : 10 + random() * 10) {
        const side = random() < 0.5 ? -1 : 1;
        const [tall, low] = borders[Math.floor(random() * borders.length)];
        const half = 2.8 + random() * 2.5,
          depth = 0.83 + random() * 0.61;
        const count = Math.round(half * depth * (inner ? 25 : 18));
        const curve = TAU * random();
        for (let j = 0; j < count; j++) {
          const r = Math.sqrt((j + 0.5) / count),
            angle = curve + j * GOLDEN_ANGLE;
          const u = half * r * Math.cos(angle) + 0.18 * random();
          const v = depth * r * Math.sin(angle) + 0.16 * random();
          const ripple = Math.sin(1.42 * u + curve);
          const across = side * (width * 0.5 + depth + 0.42 + v + 0.24 * ripple);
          const x = a.x + dx * (next + u) - dz * across;
          const z = a.z + dz * (next + u) + dx * across;
          if ((Math.abs(x) < 7 && z > 97 && z < 132) || !layout.isClear(x, z, 0.2)) continue;
          const front = v < -0.12 + 0.28 * ripple;
          const fringe = r > 0.8 || v < -0.4;
          const id = fringe && j % 3 ? 39 : front ? low : tall;
          place(id, x, z, (front ? 0.65 : 0.9) + random() * 0.42 - (fringe ? 0.23 : 0));
        }
      }
      next -= length;
    }
  }
}

function plantGarden(layout, trunks, lanterns) {
  const rand = generator(69331);
  const choose = (a) => a[Math.floor(rand() * a.length)];
  const occupied = new Set(),
    labels = [],
    bins = new Map();
  const lights = new Map();
  for (const lamp of lanterns) {
    const bx = Math.floor(lamp.x / BIN),
      bz = Math.floor(lamp.z / BIN);
    for (let i = bx - 1; i <= bx + 1; i++)
      for (let j = bz - 1; j <= bz + 1; j++) {
        const key = binKey(i, j);
        if (!lights.has(key)) lights.set(key, []);
        lights.get(key).push(lamp);
      }
  }
  function add(id, x, y, z, scale, canLabel = true, planted = false) {
    const key = binKey(Math.floor(x / BIN), Math.floor(z / BIN));
    let bin = bins.get(key);
    if (!bin) {
      bin = [];
      bins.set(key, bin);
    }
    // Mature sunflower heads tend to face the same morning light.
    const angle = id === 14 ? (rand() - 0.5) * 2.75 + 0.36 * Math.sin(x - 0.7 * z) : TAU * rand();
    const light = 0.82 + rand() * 0.29 + 0.047 * Math.sin(x * 0.74 - z * 1.3);
    const shift = rand() * 0.25 - 0.125;
    // Break up identical profiles, including the distance at which nearby
    // specimens swap to the full curved petal geometry.
    const sx = scale * (0.94 + rand() * 0.14),
      sy = scale * (0.88 + rand() * 0.23);
    // Grade tall stems down around the lamp glass and its ironwork.
    if (
      sy * plants[id].height > 1.15 &&
      lights.get(key)?.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.57 ** 2)
    ) {
      id = 12;
    }
    // Reserve the paving without changing the random sequence of the
    // surrounding garden. Each skipped stem would have drawn one LOD seed.
    // Keep a continuous strip of open water between the lily drifts.
    const channel =
      floating(id) &&
      layout.docks.some((d) => {
        const dx = x - d.boatX,
          dz = z - d.boatZ;
        const along = dx * Math.sin(d.boatYaw) - dz * Math.cos(d.boatYaw);
        return (
          along > 2.2 && along < 10.7 && Math.abs(dx * Math.cos(d.boatYaw) + dz * Math.sin(d.boatYaw)) < 1.88
        );
      });
    if (channel || (!planted && layout.reserved(x, z, 0.18)) || layout.onTerrace(x, z, 0.24)) {
      rand();
      return;
    }
    bin.push({
      id,
      x,
      y,
      z,
      sy,
      cos: Math.cos(angle) * sx,
      sin: Math.sin(angle) * sx,
      red: light * (1 + 1.32 * shift),
      green: light,
      blue: light * (1 - 1.14 * shift),
      lod: 0.87 + rand() * 0.26,
    });
    if (canLabel && id !== 3) {
      // Use the first flowering stem, rather than the nearest cell's first
      // species. Adjacent borders overlap, especially beside the gate.
      const model = bin[bin.length - 1],
        plant = plants[id];
      const offset = floating(id) || plant.form === 'scan' ? 0 : plant.height * 0.065;
      const label = {
        x: x + offset * model.cos,
        y: y + sy * plant.height,
        z: z - offset * model.sin,
        name: plant.name,
      };
      labels.push(label);
      model.label = label;
    }
  }
  for (const bed of layout.beds) {
    const { x, z, r, kind } = bed;
    const entry = r < 3 && Math.abs(x) < 8 && z > 92;
    let [main, secondary, edge] = (drifts[kind] || drifts.meadow).map(choose);
    if (entry) {
      // The gate frames the view from the entrance. Leave the lower edge
      // open and set the taller, branching flowers behind it.
      [main, secondary, edge] = [
        [6, 7, 2],
        [17, 21, 36],
        [4, 28, 26],
        [5, 7, 1],
        [29, 27, 17],
        [6, 8, 36],
        [17, 23, 11],
        [4, 37, 2],
      ][Math.round((128 - z) / 4)] || [5, 7, 1];
    }
    const spacing = entry ? 0.28 : kind === 'meadow' ? 0.37 : 0.41;
    const offset = rand() * TAU;
    const radius = r * (entry ? 1.08 : 1);
    const rows = Math.ceil((radius * 1.2) / spacing);
    const tilt = Math.cos(offset),
      turn = Math.sin(offset);
    for (let i = -rows; i <= rows; i++)
      for (let j = -rows; j <= rows; j++) {
        const u = spacing * (i + rand() * 0.75 - 0.37),
          v = spacing * (j + rand() * 0.75 - 0.37);
        const dx = u * tilt - v * turn,
          dz = v * tilt + u * turn;
        const d = (dx * dx + dz * dz) / (radius * radius);
        const wave = Math.sin(dx * 1.14 + offset) + Math.cos(dz * 1.6 + offset);
        if (d > 1 + 0.15 * wave || rand() < 0.055) continue;
        const px = x + dx,
          pz = z + dz;
        const key = Math.floor(px * 3.4) * 10000 + Math.floor(pz * 3.4);
        if (occupied.has(key) || !layout.isClear(px, pz, 0.11)) continue;
        occupied.add(key);
        const low = entry ? Math.abs(px) < 2.94 + 0.19 * wave : d > 0.72 + 0.11 * wave;
        const id = low ? (main === 14 && wave < 0.4 ? 16 : edge) : wave > 0.48 ? secondary : main;
        // Adjacent plants share light and soil, with a gentle variation
        // in height across a drift as well as between individual stems.
        const scale =
          (entry ? 1.09 : 1) *
          (0.72 + rand() * 0.49) *
          (low ? 0.91 : 1) *
          (0.99 + 0.151 * Math.sin(px * 0.72 + pz) * Math.cos(pz * 0.41));
        const py = layout.height(px, pz) - 0.027;
        add(id, px, py, pz, scale);
        // Ferns and grass fill the gaps underneath taller stems.
        if (!low && plants[id].height > 0.52 && rand() < (entry ? 0.44 : 0.24)) {
          const ground = kind === 'wood' || kind === 'shade' ? 0 : rand() > 0.55 ? 38 : 3;
          add(ground, px + 0.08, py, pz + 0.06, 0.64 + rand() * 0.3, false);
        }
      }
  }
  // Thin naturalised flowers along sections of the longer approach paths.
  // Leave breaks between patches and keep the centre of each path free.
  for (const { line, width } of layout.paths) {
    for (let i = 2; i < line.length; i += 6) {
      const p = line[i],
        q = line[i - 1];
      const angle = Math.atan2(p.z - q.z, p.x - q.x);
      const side = (rand() < 0.5 ? -1 : 1) * (width * 0.5 + 1.15 + rand() * 1.7);
      const id = choose([39, 39, 11, 9, 16, 10, 13, 1, 3, 3]);
      for (let j = 0; j < 32; j++) {
        const along = (rand() - 0.5) * 6,
          cross = side + (rand() - 0.5) * 2.1;
        const x = p.x + along * Math.cos(angle) - cross * Math.sin(angle);
        const z = p.z + along * Math.sin(angle) + cross * Math.cos(angle);
        if ((Math.abs(x) < 8 && z > 94 && z < 139) || !layout.isClear(x, z, 0.22)) continue;
        add(j % 4 === 0 ? 3 : id, x, layout.height(x, z) - 0.023, z, 0.67 + rand() * 0.42);
      }
    }
  }
  // Marsh plants follow the actual waterline. Lily rafts sit farther out
  // on the water, with clear turning space at each of the four landings.
  const shore = layout.shoreline;
  for (let i = 0; i < shore.length; i++) {
    const p = shore[i],
      q = shore[(i + 1) % shore.length];
    if (i % 7 !== 4) {
      const edge = choose([40, 40, 41, 46, 47, 48, 49, 50]);
      for (let j = 0; j < 23; j++) {
        const t = rand(),
          s = 1 + (rand() - 0.32) * 0.028;
        const x = (p.x + (q.x - p.x) * t) * s,
          z = (p.z + (q.z - p.z) * t) * s;
        if (layout.docks.some((d) => (x - d.shoreX) ** 2 + (z - d.shoreZ) ** 2 < 11)) continue;
        const id = j % 3 ? edge : 40;
        add(id, x, layout.height(x, z) - 0.018, z, 0.74 + rand() * 0.49);
      }
    }
    if (i % 3 !== 1 && i % 40 !== 38 && i % 40 !== 2) continue;
    const type = choose([42, 42, 43, 44, 45]);
    const s = 0.86 + rand() * 0.092;
    const n = 15 + Math.floor(rand() * 25),
      phase = rand() * TAU;
    for (let j = 0; j < n; j++) {
      const a = phase + j * GOLDEN_ANGLE,
        rad = 0.48 * Math.sqrt(j);
      const x = p.x * s + Math.cos(a) * rad * 1.12 + (rand() - 0.5) * 0.23;
      const z = p.z * s + Math.sin(a) * rad * 0.81 + (rand() - 0.5) * 0.23;
      if (layout.shoreDistance(x, z) > -1.1) continue;
      if (
        layout.docks.some(
          (d) =>
            (x - d.boatX) ** 2 + (z - d.boatZ) ** 2 < 13 || (x - d.shoreX) ** 2 + (z - d.shoreZ) ** 2 < 24,
        )
      )
        continue;
      add(type, x, 0, z, 0.8 + rand() * 0.42);
    }
  }
  // Long, uneven colonies flank each launch and run into the quieter
  // shallows. Leave an open channel down the middle of each crossing.
  function drift(x, z, yaw, type, count, width) {
    const sideX = Math.cos(yaw),
      sideZ = Math.sin(yaw);
    const phase = rand() * TAU;
    for (let i = 0; i < count; i++) {
      const a = phase + GOLDEN_ANGLE * i,
        radius = Math.sqrt(i) * 0.45;
      const along = (Math.sin(a) * radius) / width + rand() * 0.22;
      const across = Math.cos(a) * radius * width + Math.sin(along * 1.45) * 0.36;
      const px = x + sideX * across + sideZ * along;
      const pz = z + sideZ * across - sideX * along;
      if (layout.shoreDistance(px, pz) > -1.3) continue;
      add(type, px, 0, pz, 0.86 + rand() * 0.42);
    }
  }
  for (const [index, d] of layout.docks.entries()) {
    const yaw = d.boatYaw;
    const border = (offset, forward, type, count) =>
      drift(
        d.boatX + Math.cos(yaw) * offset + Math.sin(yaw) * forward,
        d.boatZ + Math.sin(yaw) * offset - Math.cos(yaw) * forward,
        yaw,
        type,
        count,
        0.58,
      );
    border(-2.5, 5.8, 45, 16);
    border(2.35, 4.9, [43, 42, 44, 43][index], 14);
    border(3.5, 10.2, 45, 21);
    border(-3.8, 13, [42, 44, 43, 42][index], 24);
    border(2.95, 21, [44, 43, 42, 45][index], 18);
  }
  for (let i = 0; i < 36; i++) {
    const p = shore[Math.floor(((i + rand()) * shore.length) / 36)];
    const scale = 0.46 + rand() * 0.32;
    const x = p.x * scale,
      z = p.z * scale;
    if (Math.abs(x) < 8 || Math.abs(z) < 8) continue;
    const angle = Math.atan2(x, z) + rand() * 0.5;
    drift(x, z, angle, choose([42, 43, 44, 45, 45]), 12 + Math.floor(rand() * 24), 1.48);
    if (i % 2) drift(x + 2.2, z + 2.1, angle, 42, 9, 1);
  }
  // A broken understorey, thickest just inside the groves. Repeat small
  // communities rather than spacing single shrubs evenly across the lawn.
  for (const tree of trunks) {
    if (rand() > 0.24) continue;
    const start = TAU * rand(),
      span = 2 + 4 * rand();
    const woody = choose([51, 52]),
      ground = choose([0, 0, 3, 38, 53, 54]);
    const count = 5 + Math.floor(rand() * 10);
    for (let i = 0; i < count; i++) {
      const a = start + (span * i) / count + rand() * 0.23;
      const radius = tree.r + 0.45 + rand() * 1.85;
      const x = tree.x + radius * Math.cos(a),
        z = tree.z + radius * Math.sin(a);
      const tall = i % 3 === 0;
      if (!layout.isClear(x, z, tall ? 0.85 : 0.33) || (Math.abs(x) < 5 && z > 93 && z < 131)) continue;
      add(
        tall ? woody : ground,
        x,
        layout.height(x, z) - 0.045,
        z,
        (tall ? 0.91 : 1.19) * (0.67 + rand() * 0.78),
        false,
      );
    }
  }
  // The bank has its own succession from wet rushes to broad leaf thickets.
  for (let i = 0; i < shore.length; i++) {
    if (i % 40 < 3 || i % 40 > 37 || rand() < 0.32) continue;
    const p = shore[i];
    for (let j = 0; j < 14; j++) {
      const r = 1.017 + rand() * 0.052;
      const x = p.x * r + rand() * 4 - 2,
        z = p.z * r + rand() * 4 - 2;
      if (!layout.isClear(x, z, 0.51)) continue;
      const id = choose([51, 52, 0, 38, 39, 48, 53, 50]);
      add(id, x, layout.height(x, z) - 0.035, z, 0.83 + rand() * 0.84, id < 51);
    }
  }
  plantBorders(layout, (id, x, z, scale) => {
    const key = Math.floor(x * 3.4) * 10000 + Math.floor(z * 3.4);
    if (occupied.has(key)) return;
    occupied.add(key);
    add(id, x, layout.height(x, z) - 0.026, z, scale);
  });
  // Two low crescent borders frame each path and keep the doorway in view.
  const borders = [
    [17, 5],
    [24, 28],
    [38, 29],
    [12, 17],
    [13, 23],
    [38, 27],
    [21, 8],
    [5, 7],
    [38, 22],
    [17, 23],
    [27, 13],
    [20, 28],
    [19, 26],
  ];
  layout.gazebos.forEach(({ center, sin, cos }, i) => {
    for (const side of [-1, 1]) {
      for (let row = 0; row < 3; row++)
        for (let j = 0; j < 16; j++) {
          const a = side * (0.33 + (j + rand() * 0.65) * 0.062);
          const r = 5.76 + 0.36 * row + rand() * 0.18;
          const x = center.x + r * (Math.sin(a) * cos - Math.cos(a) * sin);
          const z = center.z + r * (Math.cos(a) * cos + Math.sin(a) * sin);
          if (!layout.isClear(x, z, 0.28)) continue;
          const id = borders[i][row === 1 && j % 6 < 4 ? 1 : 0];
          add(id, x, layout.height(x, z) - 0.025, z, 0.75 + rand() * 0.36);
        }
    }
  });
  // Broken skirts around tree roots. Keep a strip of clear lawn between
  // groves, and limit the tall plants to the inner edge of each cluster.
  for (const tree of trunks) {
    const start = TAU * rand();
    const size = 0.56 + rand() * 0.84;
    const total = 10 + Math.floor(18 * size);
    for (let i = 0; i < total; i++) {
      const a = start + GOLDEN_ANGLE * i;
      const d =
        tree.r + 0.25 + Math.sqrt(i / total) * size * (1.96 + 0.68 * Math.sin(3 * a + start)) + 0.19 * rand();
      const px = tree.x + Math.sin(a) * d,
        pz = tree.z + Math.cos(a) * d;
      if (!layout.isClear(px, pz, 0.47) || layout.onTerrace(px, pz, 0.41)) continue;
      const id = i < 4 ? (i % 2 ? 51 : 52) : i % 4 === 0 ? 0 : i % 3 === 0 ? 53 : 39;
      const scale = (1.49 - (0.61 * i) / total) * (0.75 + rand() * 0.54);
      add(id, px, layout.height(px, pz) - 0.044, pz, scale, false);
    }
  }
  function sow(site, id, u, v, size = 1) {
    const { x, z } = site.world(u, v);
    add(id, x, layout.height(x, z) - 0.02, z, size * (0.82 + rand() * 0.4), true, true);
  }
  const groups = [29, 30, 21, 7, 24, 34, 22, 28, 38];
  for (let i = 0; i < 435; i++) {
    const a = rand() * TAU,
      r = 5.15 + rand() * 2.28,
      u = r * Math.sin(a),
      v = r * Math.cos(a);
    if (v < 0 || Math.abs(u) > 1.65)
      sow(court, groups[Math.floor((a / TAU) * groups.length)], u, v, 0.9 + (r - 5) * 0.29);
  }
  for (let i = 0; i < 9; i++) {
    const a = 0.54 + 0.65 * i;
    for (let j = 0; j < 8; j++) {
      const angle = a + rand() * 0.36,
        r = 5.16 + rand() * 0.47;
      sow(court, 55 + (i % 3), Math.sin(angle) * r, Math.cos(angle) * r, 1.34);
    }
  }
  for (const side of [-1, 1])
    for (let i = 0; i < 65; i++) {
      const x = rand() * 17 - 8;
      if (Math.abs(x) > 1.9) sow(falls, [0, 39, 52][i % 3], x, brook(x) + side * (3.5 + rand() * 1.65), 1.1);
      if (i < 19) {
        const u = side * (2.44 + rand() * 3.65),
          v = 7.27 + rand() * 1.16 - u * u * 0.04;
        sow(court, i % 3 ? 51 : 0, u, v, 1.02 + rand() * 0.54);
        sow(falls, 0, -5.73 - rand() * 2.9, side * (2.8 + rand() * 2.52) - 1.8, 1.9);
      }
      const z = rand() * 9.6 - 4.8;
      sow(chimes, z > 1 ? 22 : z > -2 ? 38 : 29, side * (1.45 + rand() * 1.4), z, 0.73);
      const a = rand() * 2.6 + 0.54;
      sow(launchField, i % 3 ? 7 : 24, side * Math.sin(a) * 6.5, Math.cos(a) * 6.5 + rand(), 0.98);
    }
  return { bins, labels };
}

// The two halves of the border atlas are orthogonal views of the same 3D
// specimens. Keep each stem on the same side of its root during transitions.
function distantShape(T, capacity) {
  const g = new T.BufferGeometry();
  const points = [],
    uv = [],
    triangles = [];
  for (let i = 0; i < 2; i++) {
    const j = points.length / 3;
    for (let v = 0; v < 2; v++)
      for (let u = 0; u < 2; u++) {
        points.push(i ? 0 : u - 0.5, v - 0.5, i ? u - 0.5 : 0);
        uv.push(i * 8 + 0.009 + u * 0.982, 0.009 + v * 0.982);
      }
    triangles.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute(
    'slot',
    new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage),
  );
  g.setIndex(triangles);
  return g;
}

// Winter beds retain woody shrubs, hellebores, grass seed heads and reeds.
// Cut back the summer display, leaving low tufts at some of the same roots.
function perennial(id) {
  return id === 0 || id === 3 || id === 18 || id === 30 || (id >= 39 && id <= 41) || (id >= 51 && id <= 54);
}
function swaying(material, clock, mode, hull) {
  const far = mode === 'distant';
  material.customProgramCacheKey = () => mode;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.plantTime = clock;
    let source = contactGLSL + 'uniform float plantTime;\n' + shader.vertexShader;
    if (hull) {
      shader.uniforms.hull = hull;
      source = 'uniform vec4 hull;\n' + source;
    }
    // The border atlas stores unlit pigment from the same specimens as
    // the close meshes. Carry stem height in metres through both paths.
    source = 'varying float plantHeight,catchment;\n' + source;
    shader.fragmentShader = 'varying float plantHeight,catchment;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `
      #include <color_fragment>
      float exposure=smoothstep(-.15,.75,plantHeight);
      diffuseColor.rgb*=mix(vec3(.46,.54,.51),vec3(1.24,1.16,1.08),exposure);
      diffuseColor.rgb*=1.+seasons.z*vec3(.27,-.12,-.18)+seasons.x*vec3(.15,.05,.1);
      if(seasons.w>0.){
        float heightFactor=smoothstep(.04,.55,plantHeight);
        float load=seasons.w*(1.-.77*smoothstep(.3,.92,weather.z));
        float frost=smoothstep(.49,.98,catchment*.78+heightFactor*.26+.14*skyState.y);
        float luma=dot(diffuseColor.rgb,vec3(.28,.58,.14));
        vec3 dormant=mix(diffuseColor.rgb,vec3(1.24,.94,.61)*luma,seasons.w*.69);
        vec3 ice=vec3(.61,.71,.81)*(.39+.41*heightFactor+min(.32,luma*.74));
        diffuseColor.rgb=mix(dormant,ice,load*frost*.87);
      }`,
    );
    if (far) {
      samplePigmentAtlas(shader);
    } else {
      // Veins and petal fibres are in the scan atlas, so the mip chain
      // filters fine structure in the distance. Keep the warmer, transmitted
      // light tied to the sun even when viewing a blade from behind.
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        vec2 tile=vMapUv*3.;
        float petal=${mode === 'shrub' ? '0.' : 'step(2.,tile.x)*step(1.,tile.y)*step(tile.y,2.)'};
        vec3 sunDir=mat3(viewMatrix)*gardenSun;
        float facing=dot(normal,sunDir);
        float scatter=max(0.,-facing);
        outgoingLight=outgoingLight*mix(.8,.62,petal)+diffuseColor.rgb*
          (mix(.32,.49,petal)+vec3(.69,.55,.37)*scatter);
        // Soft cuticle glint follows the fold, strongest on grazing leaves.
        vec3 eye=normalize(vViewPosition);
        float highlight=clamp(dot(reflect(-sunDir,normal),eye),0.,1.);
        float gloss=highlight*highlight;
        gloss*=gloss;
        outgoingLight+=vec3(.049,.047,.037)*gloss*gloss*exposure*(1.-.66*petal);
        #include <opaque_fragment>`,
      );
    }
    // Match the sunlight response before the canopy, lamps and tone mapper.
    // Roll off bright highlights uniformly so they retain the flower's hue.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
        float peak=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
        outgoingLight/=1.+.43*max(0.,peak-.63);
        #include <opaque_fragment>`,
    );
    if (far) {
      source =
        'attribute vec4 slot;\n' +
        source.replace(
          '#include <uv_vertex>',
          `
        #include <uv_vertex>
        vMapUv = (vMapUv + slot.xy) / vec2(16.,7.);
      `,
        );
    }
    // The direction of the breeze stays in world space even as neighbouring
    // stems have their own twists. The base of each stem is stationary.
    shader.vertexShader = source.replace(
      '#include <begin_vertex>',
      `
      #include <begin_vertex>
      vec2 root=instanceMatrix[3].xz;
      float phase=dot(root,vec2(.48,.27));
      float breeze=sin(phase-1.28*plantTime)+.28*sin(phase*3.7-3.45*plantTime);
      float habit=sin(root.x*4.1-root.y*8.3);
      plantHeight=${far ? 'position.y*slot.w+slot.z' : 'position.y'};
      // Snow settles on the upper surfaces. Object-space normals keep it
      // fixed to the blade when a viewer walks around it or wind bends it.
      catchment=${far ? '.53+.22*habit' : 'abs(normal.y)'}+.13*habit;
      vColor.rgb*=1.+.12*habit+.09*sin(root.x*1.17+root.y*1.3);
      float stem=max(0.,plantHeight);
      vec2 axis=normalize(instanceMatrix[0].xz);
      vec2 bend=vec2(axis.x-.54*axis.y,.54*axis.x+axis.y)*(.042*breeze)
                +vec2(.101*habit,.096*cos(phase*13.7));
      transformed.xz += bend*stem*stem${far ? '*instanceMatrix[1].y/(length(instanceMatrix[0].xz)*slot.w)' : ''};
      ${
        mode === 'water'
          ? `
        float swash=${surfaceGLSL('root', 'plantTime')};
        // The bow pushes pads down under the hull and they resurface
        // behind the stern. Keep the displacement in metres across sizes.
        vec2 relative=root-hull.xy;
        float closest=clamp(dot(relative,hull.zw),-1.54,1.54);
        float clearance=length(relative-closest*hull.zw);
        float press=1.-smoothstep(.72,1.4,clearance);
        transformed.y+=(swash-.88*press)/max(.5,instanceMatrix[1].y);
      `
          : `
        if(response.w>0. && distance(root,track.xy)<3.5) {
          vec2 push=brushOffset(root);
          vec2 sideways=vec2(-axis.y,axis.x);
          transformed.xz+=vec2(dot(push,axis),dot(push,sideways))*
            (.39*min(stem,1.1)/max(.06,length(instanceMatrix[0].xz)));
          transformed.y-=min(.22,length(push)*.17)*stem;
        }
        `
      }
    `,
    );
  };
  return material;
}

function makeBatches(T, group, meshes, detailMap, distanceMap, shrubMap, clock, compact) {
  const leafOptions = {
    side: T.DoubleSide,
    map: detailMap,
    vertexColors: true,
    alphaTest: 0.32,
    emissive: 0x090906,
  };
  const shrub = swaying(new T.MeshLambertMaterial({ ...leafOptions, map: shrubMap }), clock, 'shrub');
  const detail = swaying(new T.MeshLambertMaterial(leafOptions), clock, 'land');
  const hull = { value: new T.Vector4() };
  const pond = swaying(new T.MeshLambertMaterial(leafOptions), clock, 'water', hull);
  const distant = swaying(
    new T.MeshBasicMaterial({ side: T.DoubleSide, map: distanceMap, alphaTest: 0.23 }),
    clock,
    'distant',
  );
  distant.userData.shadeBeds = true;
  const batches = [];
  const tint = new T.Color(),
    matrix = new T.Matrix4();
  function batch(shape, material, capacity) {
    const m = new T.InstancedMesh(shape, material, capacity);
    m.count = 0;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m.setColorAt(0, tint);
    m.instanceColor.setUsage(T.DynamicDrawUsage);
    m.receiveShadow = true;
    // Contact shade is baked into the bed once. Full petal geometry isn't
    // needed in the shadow pass, especially in tightly planted borders.
    m.castShadow = false;
    group.add(m);
    batches.push(m);
    return m;
  }
  const limit = compact ? 12300 : 22000;
  const borders = batch(distantShape(T, limit), distant, limit);
  // Let nearby leaves write depth before the overlapping distant cutouts.
  borders.renderOrder = 4;
  const slots = borders.geometry.attributes.slot;
  const species = meshes.map((g, id) => {
    const { min, max } = g.boundingBox;
    const w = 2 * Math.max(0.06, -min.x, max.x, -min.z, max.z) * 1.14;
    const h = (max.y - Math.min(0, min.y)) * 1.16 + w * 0.16;
    const center = (max.y + Math.min(0, min.y)) * 0.5;
    const water = floating(id),
      cost = g.index.count / 3;
    const range =
      (water ? 8.3 : id >= 51 ? 5.25 : Math.min(6, Math.max(3.45, 165 / Math.sqrt(cost)))) *
      (compact ? 0.81 : 1);
    const special = id >= 55;
    const model = batch(
      g,
      water ? pond : id >= 51 && !special ? shrub : detail,
      special ? 32 : compact ? 290 : 480,
    );
    if (water) model.layers.enable(1);
    // Keep large flowers in 3D after their seeds and folds become smaller
    // than a pixel. Reusing the seed holds the same heads on the same stems.
    const plant = plants[id];
    // Small florets can still form a tall, clearly visible spike. Keep
    // those stems dimensional until the bells occupy only a few pixels.
    const tall = (plant.form === 'bell' || plant.form === 'spike') && plant.height > 0.6;
    const small = plant.radius < 0.049 && !tall;
    const hosta = plant.form === 'broadleaf';
    const middle =
      !water && (hosta || (plant.radius && (!small || cost > 600)))
        ? batch(specimen(T, plant, generator(5271 + id), true), detail, 640)
        : null;
    if (middle) middle.renderOrder = 1;
    const middleRange =
      middle && !small && !hosta
        ? Math.max(
            range + 1.35,
            (plant.form === 'sunflower' ? 11 : tall ? 7.2 : 4.8 + plant.radius * 16) * (compact ? 0.79 : 1),
          )
        : range;
    // Reserve full-resolution florets for the first few metres. For the
    // view edge, allow for the actual crown, wind and the next camera step.
    // Stamen and bud geometry can dominate a whole frame in a dense
    // border. Retain curved, solid petals and the same planted density
    // when the smallest details are below a pixel on a typical screen.
    const close = small ? 1.85 : plant.form === 'sunflower' ? 2.85 : 2.3;
    const fullRange = middle
      ? Math.max(close * (compact ? 0.81 : 1), range * (small || hosta ? 0.46 : 0.59))
      : range;
    const radius = w * 0.6 + 0.24 * max.y ** 2;
    return { model, middle, w, h, center, range: fullRange, middleRange, radius, top: max.y };
  });
  const reach = compact ? 69 : 92;
  function write(p, distance, winter, pressure) {
    const { x, y, z, red, green, blue, lod } = p;
    let { id, cos, sin, sy } = p;
    if (distance > reach * lod || (id >= 55 && distance > 24)) return;
    if (winter > 0 && !perennial(id)) {
      // lod is fixed for the lifetime of each stem, independent of the view.
      const seed = (lod - 0.87) / 0.26;
      const phase = Math.min(1, Math.max(0, (winter - 0.3 * seed) * 1.43));
      const rest = phase > 0.64;
      if (rest) {
        if (floating(id) || seed < 0.34) return;
        id = seed > 0.91 ? 39 : seed > 0.78 ? 40 : seed > 0.57 ? 3 : 54;
      }
      const size = rest ? (phase - 0.64) * 2.48 : 1 - phase / 0.64;
      if (size < 0.025) return;
      cos *= size;
      sin *= size;
      sy *= size;
    }
    const { model, middle, w, h, center, range, middleRange } = species[id];
    // Keep every stem, including its cultivar, hue and wind phase. Only
    // change the mesh for distant land plants as the camera passes by.
    const cost = floating(id) || id >= 55 ? 0 : pressure;
    const near = range - Math.max(0, range - 2.45) * cost * 0.52;
    const far = Math.max(near, middleRange - Math.max(0, middleRange - 2.9) * cost * 0.47);
    p.level = detailLevel(p.level, distance, near * lod, far * lod, 0.32);
    const chosen = p.level === 0 ? model : p.level === 1 || id >= 55 ? middle || model : null;
    tint.setRGB(red, green, blue);
    if (chosen && chosen.count < chosen.instanceMatrix.count) {
      matrix.set(cos, 0, sin, x, 0, sy, 0, y, -sin, 0, cos, z, 0, 0, 0, 1);
      chosen.setMatrixAt(chosen.count, matrix);
      chosen.setColorAt(chosen.count++, tint);
      return;
    }
    if (borders.count >= limit) return;
    const i = borders.count++;
    slots.setXYZW(i, id % 8, 6 - Math.floor(id / 8), center, h);
    matrix.set(cos * w, 0, sin * w, x, 0, sy * h, 0, y + center * sy, -sin * w, 0, cos * w, z, 0, 0, 0, 1);
    borders.setMatrixAt(i, matrix);
    borders.setColorAt(i, tint);
  }
  function paint(bins, x, z, yaw, slope = 0, camera, winter, pressure = 0) {
    // Skip clumps below the lower screen edge, especially when the
    // rider is looking straight ahead over a low border. Include the
    // camera movement until the next batch, and the full wind envelope.
    const pitch = camera?.rotation.x ?? 0;
    const roll = Math.abs(camera?.rotation.z ?? 0);
    const down = camera ? (camera.fov * Math.PI) / 360 - pitch + 0.16 + roll : Math.PI / 2;
    const sight = down < Math.PI / 2 ? Math.tan(down) : Infinity;
    const eye = (camera?.position.y ?? 0) - 0.24;
    // A low bed beside the rider can lie outside the left/right planes
    // even when its roots are inside the wider cone used by tall plants.
    const halfWidth = camera ? Math.tan((camera.fov * Math.PI) / 360) * camera.aspect : Infinity;
    const tilt = Math.sin(pitch),
      straight = Math.cos(pitch);
    const sideScale = Math.hypot(1, halfWidth);
    for (const mesh of batches) mesh.count = 0;
    const forwardX = Math.sin(yaw),
      forwardZ = -Math.cos(yaw);
    const bx = Math.floor(x / BIN),
      bz = Math.floor(z / BIN);
    // Work outwards from the viewer. If a particularly dense section ever
    // reaches the buffer capacity, keep the plants closest to the visitor.
    for (let r = 0; r <= Math.ceil((reach * 1.15) / BIN); r++) {
      for (let i = -r; i <= r; i++)
        for (let j = -r; j <= r; j++) {
          if (Math.abs(i) !== r && Math.abs(j) !== r) continue;
          const cx = (bx + i + 0.5) * BIN - x,
            cz = (bz + j + 0.5) * BIN - z;
          const depth = cx * forwardX + cz * forwardZ;
          if (depth < Math.sqrt(cx * cx + cz * cz) * slope - 17) continue;
          const points = bins.get(binKey(bx + i, bz + j));
          if (!points) continue;
          for (const plant of points) {
            const dx = plant.x - x,
              dz = plant.z - z,
              d2 = dx * dx + dz * dz;
            const spec = species[plant.id];
            const d = Math.sqrt(d2);
            const pad = 0.53 + spec.radius * Math.max(plant.sy, 1.18);
            const forward = dx * forwardX + dz * forwardZ;
            if (forward < d * slope - pad) continue;
            // Limit work on dense, nearby borders when looking sideways or
            // up into a tree. Keep water plants for the reflection camera.
            if (camera && d < 9 && !floating(plant.id)) {
              const margin = pad + 0.14 * d;
              const run = sight < 0 ? Math.max(0, forward - margin) : forward + margin;
              const top = plant.y + spec.top * plant.sy;
              if (run > 0 && top + run * sight < eye) continue;
              const lateral = Math.abs(dx * forwardZ - dz * forwardX);
              // The signed pitch matters. When the eye looks up, low plants
              // beside the camera recede behind its side planes. Retain a
              // margin for the maximum turn, roll and step between batches.
              const low = plant.y - eye - 0.51,
                high = top - eye + 0.1;
              const vertical = Math.max(Math.abs(low), Math.abs(high));
              const projected = straight * forward + tilt * (tilt > 0 ? high : low);
              const turn = 0.1 * (vertical + Math.abs(tilt) * d);
              const lean = (roll + 0.052) * (vertical + Math.abs(tilt) * d);
              if (lateral > halfWidth * (projected + turn) + sideScale * margin + lean) continue;
            }
            write(plant, d, winter, pressure);
          }
        }
    }
    for (const mesh of batches) {
      mesh.visible = mesh.count > 0;
      if (mesh.visible) {
        upload(mesh.instanceMatrix, mesh.count);
        upload(mesh.instanceColor, mesh.count);
      }
    }
    if (borders.count) upload(slots, borders.count);
  }
  function dispose() {
    for (const mesh of batches) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    shrub.dispose();
    detail.dispose();
    distant.dispose();
    pond.dispose();
  }
  return { paint, dispose, hull };
}

export function createBotany(THREE, scene, layout, trunks = [], lanterns = []) {
  const group = new THREE.Group();
  group.name = 'Garden planting';
  scene.add(group);
  const clock = { value: 0 };
  const compact =
    typeof matchMedia !== 'undefined' && matchMedia('(max-width: 780px), (pointer: coarse)').matches;

  const loader = new THREE.TextureLoader();
  const maps = [];
  let landingSites,
    batches,
    disposed = false,
    x = 0,
    z = 125,
    yaw = 0;
  async function texture(name) {
    const map = await loader.loadAsync(ASSETS + name);
    map.colorSpace = THREE.SRGBColorSpace;
    if (disposed) map.dispose();
    else maps.push(map);
    return map;
  }
  function models(name) {
    return fetch(ASSETS + name).then((response) => {
      if (!response.ok) throw new Error('The garden plant models could not be loaded');
      return response.arrayBuffer();
    });
  }
  const ready = Promise.all([
    texture(textures.botanical),
    texture(textures.borders),
    texture('shrub.webp'),
    models('undergrowth.bin'),
    models('shrub.bin'),
  ]).then(([detail, distance, shrub, buffer, understory]) => {
    if (disposed) return;
    const source = scans(THREE, buffer);
    scans(THREE, understory).forEach((g, i) => {
      source[51 + i] = g;
    });
    const shapes = plants.map((plant, i) => source[i] || specimen(THREE, plant, generator(5271 + i)));
    landingSites = shapes.map((g) => g.userData);
    batches = makeBatches(THREE, group, shapes, detail, distance, shrub, clock, compact);
    batches.paint(bins, x, z, yaw);
    return detail;
  });
  const { bins, labels } = plantGarden(layout, trunks, lanterns);
  let lastSlope = Infinity,
    lastPitch = Infinity,
    lastEye = Infinity;
  let dormancy = 0;
  let priorBudget = 0;
  function update(time, player, camera, winter = 0, pressure = 0) {
    const budget = Math.round(pressure * 4);
    const rest = Math.round(winter * 24) / 24;
    if (rest !== dormancy) {
      lastEye = Infinity;
      dormancy = rest;
    }
    clock.value = time;
    group.visible = !(player.flight?.altitude > 42);
    if (!group.visible) {
      lastEye = Infinity;
      return;
    }
    const boat = player.boat;
    if (boat && batches) batches.hull.value.set(boat.x, boat.z, Math.sin(boat.yaw), -Math.cos(boat.yaw));
    const angle = camera ? -camera.rotation.y : (player.yaw || 0) + (player.look || 0);
    const px = camera?.position.x ?? player.x,
      pz = camera?.position.z ?? player.z;
    const slope = viewSlope(camera);
    const pitch = camera?.rotation.x ?? 0,
      eye = camera?.position.y ?? 0;
    if (
      priorBudget === budget &&
      (x - px) ** 2 + (z - pz) ** 2 < 0.23 &&
      Math.abs(yaw - angle) < 0.135 &&
      Math.abs(lastPitch - pitch) < 0.09 &&
      Math.abs(lastEye - eye) < 0.2 &&
      Math.abs(lastSlope - slope) < 0.08
    )
      return;
    x = px;
    z = pz;
    yaw = angle;
    lastPitch = pitch;
    lastEye = eye;
    lastSlope = slope;
    priorBudget = budget;
    batches?.paint(bins, x, z, yaw, slope, camera, dormancy, budget / 4);
  }
  // Keep the real stem and cultivar for pollinators. Only take the tallest
  // bloom in each small patch so insects can land clear of neighbouring petals.
  function flowerHeads() {
    const heads = new Map();
    for (const cell of bins.values())
      for (const stem of cell) {
        const plant = plants[stem.id];
        if (!stem.label || !plant.radius || plant.form === 'bell') continue;
        const key = Math.floor(stem.x * 0.84) * 1000 + Math.floor(stem.z * 0.84);
        const prior = heads.get(key);
        if (!prior || prior.label.y < stem.label.y) heads.set(key, stem);
      }
    return Array.from(heads.values(), (stem) => {
      const { height, form, radius } = plants[stem.id];
      const { nectar } = landingSites[stem.id];
      const lift = form === 'panicle' ? 0.95 : 0.28;
      return {
        stem,
        height: nectar?.y ?? height,
        water: floating(stem.id),
        x: nectar ? stem.x + nectar.x * stem.cos + nectar.z * stem.sin : stem.label.x,
        y: nectar ? stem.y + nectar.y * stem.sy : stem.label.y + lift * radius * stem.sy,
        z: nectar ? stem.z - nectar.x * stem.sin + nectar.z * stem.cos : stem.label.z,
      };
    });
  }
  // Contact uses the planted stems, independent of labels and visual detail.
  function brushAt(x, z, radius) {
    let closest;
    let best = radius * radius;
    for (let i = Math.floor((x - radius) / BIN); i <= Math.floor((x + radius) / BIN); i++) {
      for (let j = Math.floor((z - radius) / BIN); j <= Math.floor((z + radius) / BIN); j++) {
        const cell = bins.get(binKey(i, j));
        if (!cell) continue;
        for (const stem of cell) {
          if (stem.id === 3 || floating(stem.id) || (dormancy > 0.35 && !perennial(stem.id))) continue;
          const d = (stem.x - x) ** 2 + (stem.z - z) ** 2;
          if (d < best) {
            closest = stem;
            best = d;
          }
        }
      }
    }
    return closest;
  }
  function nearbyLabels(x, z) {
    const result = [];
    const cx = Math.floor(x / BIN),
      cz = Math.floor(z / BIN);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cz - 1; j <= cz + 1; j++) {
        const cell = bins.get(binKey(i, j));
        if (cell)
          for (const specimen of cell)
            if (
              specimen.label &&
              (dormancy < 0.35 || perennial(specimen.id)) &&
              (specimen.x - x) ** 2 + (specimen.z - z) ** 2 < 69
            )
              result.push(specimen.label);
      }
    return result;
  }
  // Apply contact shade to the terrain colours once. Use a soft density
  // field so that the edges follow actual stems and gaps beside the paths.
  function shadeGround(field) {
    const { position, color } = field.geometry.attributes;
    const coverage = new Map();
    const key = (x, z) => x * 4096 + z;
    for (const points of bins.values()) {
      for (const plant of points) {
        if (floating(plant.id)) continue;
        const id = key(Math.floor(plant.x), Math.floor(plant.z));
        const height = plants[plant.id].height * plant.sy;
        coverage.set(id, (coverage.get(id) || 0) + Math.min(height, 1) * 0.17);
      }
    }
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i) - 0.5,
        z = position.getZ(i) - 0.5;
      const u = Math.floor(x),
        v = Math.floor(z);
      let density = 0;
      for (let j = u; j <= u + 1; j++)
        for (let k = v; k <= v + 1; k++) {
          density += (coverage.get(key(j, k)) || 0) * (1 - Math.abs(j - x)) * (1 - Math.abs(k - z));
        }
      if (!density) continue;
      const shade = 1 - 0.71 * (1 - Math.exp(-density * 2.4));
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
    }
    color.needsUpdate = true;
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    scene.remove(group);
    batches?.dispose();
    for (const map of maps) map.dispose();
    group.clear();
    bins.clear();
  }
  return { labels, nearbyLabels, brushAt, flowerHeads, ready, update, shadeGround, dispose };
}
