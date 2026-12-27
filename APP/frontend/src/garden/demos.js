// Small, self-contained examples of the tools. No uploads, account,
// external applications or AI requests are needed to try them.
const palettes = [
  ['#163e3a', '#b4db91', '#eef5d7', '#e8af91'],
  ['#352553', '#c7b0fb', '#f2ebff', '#ffd382'],
  ['#752d31', '#ffad77', '#fff1db', '#e09da1'],
];
const fonts = ['Georgia', 'Arial', 'monospace'];
const layouts = ['A photography portfolio', 'A travel journal', 'A coffee shop'];
const shops = ['Portfolio', 'Editorial', 'Store'];
const units = [
  ['km', 'mi', 0.621371],
  ['kg', 'lb', 2.20462],
  ['L', 'gal', 0.264172],
];
export const startDemo = (id) => ({ id, first: 0, second: 0, bars: [6, 3, 8, 1, 7, 5, 2, 4] });
const ordered = (values) => values.every((n, i) => !i || n >= values[i - 1]);
export function act(d, which) {
  if (d.id === 'algosort') {
    const bars = d.bars.slice();
    if (which || ordered(bars)) {
      bars.push(bars.shift());
      bars.reverse();
      if (ordered(bars)) bars.reverse();
      return { ...d, bars, first: 0, second: 0 };
    }
    // One pass of insertion sort, with the sorted prefix highlighted.
    const end = d.first + 1;
    let j = end;
    while (j > 0 && bars[j] < bars[j - 1]) {
      [bars[j], bars[j - 1]] = [bars[j - 1], bars[j]];
      j--;
    }
    return { ...d, bars, first: end };
  }
  return which
    ? { ...d, second: (d.second + 1) % 3 }
    : { ...d, first: (d.first + 1) % (d.id === 'billdesk' || d.id === 'calchub' ? 9 : 3) };
}
export function demoView(d) {
  const { id, first: a, second: b, bars } = d;
  let heading, detail, actions;
  if (id === 'algosort') {
    heading = ordered(bars) ? 'Sorted' : 'Insertion sort';
    detail = bars.join('  ');
    actions = [ordered(bars) ? 'Start again' : 'Next step', 'Shuffle'];
  } else if (id === 'typehue') {
    heading = 'Garden in bloom';
    detail = fonts[a] + '   /   ' + palettes[b][0];
    actions = ['Change font', 'Color palette'];
  } else if (id === 'billdesk') {
    const hours = a + 1,
      rate = [40, 60, 80][b];
    heading = '$' + (hours * rate).toFixed(2);
    detail = hours + ' h   ×   $' + rate + ' per hour';
    actions = [a === 8 ? 'Reset hours' : 'Add 1 hour', 'Change rate'];
  } else if (id === 'calchub') {
    const [from, to, rate] = units[b];
    heading = a + 1 + ' ' + from + '  =  ' + ((a + 1) * rate).toFixed(2) + ' ' + to;
    detail = ['Distance', 'Weight', 'Volume · US gallons'][b];
    actions = [a === 8 ? 'Reset' : 'Add 1 ' + from, 'Switch units'];
  } else {
    const studio = id === 'craftedweb';
    heading = studio ? 'Template preview' : 'Prompt preview';
    detail = studio ? shops[a] : layouts[a];
    actions = [studio ? 'Category' : 'Next prompt', 'Color palette'];
  }
  const palette = id === 'craftedweb' || id === 'prompt-to-layout' ? ['Forest', 'Iris', 'Clay'][b] : '';
  return { heading, detail, actions, palette };
}
export const buttons = [
  [58, 530, 568, 142],
  [654, 530, 568, 142],
];
export function hitControl({ x, y }) {
  const u = x * 1280,
    v = (1 - y) * 720;
  return buttons.findIndex(([left, top, w, h]) => u >= left && u <= left + w && v >= top && v <= top + h);
}
export function drawDemo(c, d) {
  const { heading, detail, actions, palette } = demoView(d);
  const { id, first, second, bars } = d;
  const [ink, accent, paper, contrast] = palettes[id === 'algosort' ? 1 : id === 'calchub' ? 2 : second];
  function rect(x, y, w, h, r, color) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function label(text, x, y, size, color, font = '"DM Sans", sans-serif', max = 1152, align = 'left') {
    c.fillStyle = color;
    c.textAlign = align;
    c.font = '600 ' + size + 'px ' + font;
    c.fillText(text, x, y, max);
  }
  c.save();
  c.fillStyle = paper;
  c.fillRect(0, 0, 1280, 720);
  const labels = {
    algosort: 'Sorting lab',
    typehue: 'Type specimen',
    billdesk: 'Invoice total',
    calchub: 'Unit converter',
    'prompt-to-layout': 'Layout builder',
    craftedweb: 'Template gallery',
  };
  label(labels[d.id], 58, 85, 53, ink);
  label('INTERACTIVE DEMO', 1216, 79, 31, ink, undefined, 430, 'right');
  rect(58, 119, 1164, 4, 2, ink);
  if (id === 'algosort') {
    label(heading, 58, 200, 51, ink);
    bars.forEach((value, i) => {
      const x = 60 + i * 148,
        h = 40 + value * 29;
      rect(x, 496 - h, 125, h, 14, i <= first ? ink : accent);
      label(value, x + 62, 468, 48, i <= first ? paper : ink, undefined, 110, 'center');
    });
  } else if (id === 'typehue') {
    label(heading, 55, 301, 138, ink, fonts[first]);
    label(detail, 59, 442, 51, ink);
    [ink, accent, contrast].forEach((color, i) => rect(842 + i * 132, 372, 111, 102, 25, color));
  } else if (id === 'billdesk' || id === 'calchub') {
    label(detail, 58, 252, 59, ink);
    label(heading, 51, 432, 142, ink);
  } else {
    label(heading, 58, 205, 48, ink);
    label(detail, 58, 306, 72, ink, 'Georgia', 596);
    [0, 1, 2].forEach((i) => rect(59 + i * 61, 389, 50, 12, 6, i === second ? ink : accent));
    label(palette, 265, 409, 41, ink);
    rect(690, 151, 530, 334, 22, ink);
    rect(722, 175, 126, 12, 6, paper);
    for (let i = 0; i < 3; i++) rect(1028 + i * 56, 175, 42, 11, 5, accent);
    function landscape(x, y, w, h) {
      c.save();
      c.beginPath();
      c.roundRect(x, y, w, h, 10);
      c.clip();
      rect(x, y, w, h, 0, accent);
      c.fillStyle = contrast;
      c.beginPath();
      c.arc(x + w * 0.72, y + h * 0.36, Math.min(h, w) * 0.19, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = ink;
      c.globalAlpha = 0.55;
      c.beginPath();
      c.moveTo(x, y + h);
      c.lineTo(x + w * 0.39, y + h * 0.36);
      c.lineTo(x + w * 0.76, y + h);
      c.fill();
      c.globalAlpha = 0.32;
      c.beginPath();
      c.moveTo(x + w * 0.21, y + h);
      c.lineTo(x + w * 0.84, y + h * 0.49);
      c.lineTo(x + w * 1.38, y + h);
      c.fill();
      c.restore();
    }
    if (first === 0) {
      landscape(722, 218, 228, 232);
      label('In focus', 978, 273, 40, paper, 'Georgia');
      for (let i = 0; i < 3; i++) rect(978, 297 + i * 20, 193 - i * 17, 9, 4, paper);
      rect(978, 389, 110, 37, 14, contrast);
    } else if (first === 1) {
      landscape(722, 218, 466, 116);
      for (let i = 0; i < 2; i++)
        for (let j = 0; j < 4; j++) rect(722 + i * 241, 356 + j * 24, j === 3 ? 171 : 217, 11, 5, paper);
    } else
      for (let i = 0; i < 3; i++) {
        rect(722 + i * 159, 218, 145, 154, 10, i === 1 ? contrast : accent);
        const x = 762 + i * 159;
        rect(x, 271, 64, 55, 9, ink);
        rect(x + 61, 277, 20, 34, 8, ink);
        rect(x + 60, 285, 13, 18, 6, i === 1 ? contrast : accent);
        rect(x - 7, 332, 79, 7, 3, ink);
        rect(722 + i * 159, 393, 120, 12, 6, paper);
        rect(722 + i * 159, 419, 74, 18, 7, contrast);
      }
  }
  buttons.forEach(([x, y, w, h], i) => {
    rect(x, y, w, h, 37, i ? accent : ink);
    label(actions[i], x + w * 0.5, y + 89, 55, i ? ink : paper, undefined, w - 50, 'center');
  });
  c.restore();
}
