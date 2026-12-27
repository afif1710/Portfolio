// A page bends from the spine to the free edge. Integrating the tangent
// keeps the paper length constant as the corner lifts ahead of the binding.
const strips = 18;
const duration = 650;
export function fold(progress, single) {
  const angle = progress * (single ? 0.69 : 1) * Math.PI;
  const bend = Math.sin(progress * Math.PI);
  let x = 0,
    height = 0;
  const edges = [{ x, height }];
  for (let i = 0; i < strips; i++) {
    const u = (i + 0.5) / strips;
    const tilt = angle + bend * (u - 0.5) * 1.48;
    height += Math.sin(tilt) / strips;
    x += Math.cos(tilt) / strips;
    // Project the raised sheet towards the reader.
    edges.push({ x: x / (1 - height * 0.16), height });
  }
  return edges;
}

// Copy only the visible leaves. Even a long novel has the same turn cost.
// Preserve computed padding because each copy lives in a narrow strip.
function copy(leaf) {
  const sheet = leaf.cloneNode(true);
  sheet.style.padding = getComputedStyle(leaf).padding;
  sheet.style.width = getComputedStyle(leaf).width;
  return sheet;
}

export function capture(book) {
  return Array.from(book.querySelectorAll(':scope > .lib-leaf'), copy);
}

// The live, selectable pages already contain the destination. The outgoing
// paper sits above them only while it turns. No WebGL context or screenshot
// rasterization is needed, including for illustrated books.
export function animateTurn(layer, before, after, direction) {
  const single = before.length === 1;
  const reverse = direction < 0;
  const side = single ? 1 : direction;
  const width = parseFloat(before[0].style.width);
  const spine = single ? 0 : width;
  const front = single ? (reverse ? after[0] : before[0]) : before[reverse ? 0 : 1];
  const back = single ? null : after[reverse ? 1 : 0];
  const stationary = single ? (reverse ? before[0] : null) : before[reverse ? 1 : 0];
  const piece = width / strips;
  const group = document.createDocumentFragment();
  if (stationary) {
    stationary.style.left = single || !reverse ? '0' : width + 'px';
    group.append(stationary);
  }
  const shadow = document.createElement('div');
  shadow.className = 'turn-shadow';
  shadow.style.width = width + 'px';
  group.append(shadow);
  const bands = Array.from({ length: strips }, (_, i) => {
    const band = document.createElement('div');
    band.className = 'turn-strip';
    band.style.width = piece + 0.7 + 'px';
    const face = (leaf, sign) => {
      const surface = leaf.cloneNode(true);
      surface.style.left = -(sign > 0 ? i : strips - 1 - i) * piece + 'px';
      return surface;
    };
    const recto = face(front, side);
    const verso = back && face(back, -side);
    const tint = document.createElement('div');
    tint.className = 'paper-shade';
    band.append(recto, tint);
    group.append(band);
    return { band, recto, verso, tint };
  });
  layer.replaceChildren(group);
  const h = layer.clientHeight;
  let frame;
  const stop = () => {
    cancelAnimationFrame(frame);
    layer.replaceChildren();
  };
  function paint(t) {
    const ease = (1 - Math.cos(Math.PI * t)) / 2;
    const progress = single && reverse ? 1 - ease : ease;
    const edges = fold(progress, single);
    const lift = Math.sin(progress * Math.PI);
    const tip = edges[strips];
    const edge = spine + side * width * tip.x;
    shadow.style.transform = 'translateX(' + (edge - width / 2) + 'px) scaleX(' + (0.15 + lift * 0.82) + ')';
    shadow.style.opacity = Math.min(1, lift * 3);
    for (let i = 0; i < strips; i++) {
      const { band, recto, verso, tint } = bands[i];
      const a = edges[i],
        b = edges[i + 1];
      const scale = (b.x - a.x) * strips;
      const flipped = scale < 0;
      const face = flipped ? verso : recto;
      if (!face) {
        band.style.visibility = 'hidden';
        continue;
      }
      band.style.visibility = 'visible';
      if (face !== band.firstChild) band.replaceChild(face, band.firstChild);
      const [left, right] = side * scale > 0 ? [a, b] : [b, a];
      // Project all four corners so adjacent strips meet at both edges.
      const vertical = 1 + left.height * 0.145;
      const ratio = vertical / (1 + right.height * 0.145);
      const y = -left.height * h * 0.086;
      const skew = ((left.height - right.height * ratio) * h * 0.086) / piece;
      const x = spine + width * side * left.x;
      const horizontal = ((spine + width * side * right.x) * ratio - x) / piece;
      band.style.transform =
        'matrix3d(' +
        [horizontal, skew, 0, (ratio - 1) / piece, 0, vertical, 0, 0, 0, 0, 1, 0, x, y, 0, 1].join(',') +
        ')';
      const shade = lift * (0.055 + 0.25 * (1 - Math.min(1, Math.abs(scale))) + (flipped ? 0.035 : 0));
      tint.style.opacity = shade;
    }
  }
  const start = performance.now();
  function tick(now) {
    const t = Math.max(0, (now - start) / duration);
    if (t >= 1) return stop();
    paint(t);
    frame = requestAnimationFrame(tick);
  }
  tick(start);
  return stop;
}
