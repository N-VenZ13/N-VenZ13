// Generates every 8-bit SVG used by the profile README into ./dist
// No dependencies: run with `node scripts/build.mjs` (Node 18+).
// In GitHub Actions it also fetches live stats with GITHUB_TOKEN.
// Local preview without a token: `node scripts/build.mjs --mock`

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'dist');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'profile.config.json'), 'utf8'));
const ICONS = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/icons.json'), 'utf8'));
const SPRITE = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/sprite.json'), 'utf8'));
const MOCK = process.argv.includes('--mock');

// ---------------------------------------------------------------- theme
const C = {
  bg: '#0a192f', panel: '#112240', deep: '#020c1b', line: '#1d3557',
  green: '#00ff00', greenDim: '#042f1a', greenMid: '#0b7a2e',
  white: '#ffffff', text: '#e5e7eb', gray: '#9ca3af', grayDark: '#6b7280',
  yellow: '#facc15', blue: '#60a5fa', red: '#ff4d4d',
};
const PX = "'Press Start 2P', monospace";
const VT = "VT323, monospace";
// both fonts are monospace: Press Start 2P advance = 1em, VT323 advance = 0.4em
const wPX = (s, size) => [...s].length * size;
const wVT = (s, size) => [...s].length * size * 0.4;

// Text is converted to glyph paths (assets/glyphs.json) so every SVG renders
// identically everywhere, even where embedded fonts are blocked
// (e.g. opening the raw .svg on raw.githubusercontent.com).
const GLY = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/glyphs.json'), 'utf8'));
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
const attrs = s => { const o = {}; for (const m of s.matchAll(/([\w:-]+)="([^"]*)"/g)) o[m[1]] = m[2]; return o; };
function textToPaths(src, used) {
  return src.replace(/<text\b([^>]*)>([\s\S]*?)<\/text>/g, (_, a, inner) => {
    const A = attrs(a);
    const f0 = (A.class || '').includes('px') ? 'px' : 'vt';
    const segs = [];
    for (const m of inner.matchAll(/<tspan\b([^>]*)>([\s\S]*?)<\/tspan>|([^<]+)/g)) {
      if (m[3] !== undefined) segs.push({ t: decode(m[3]), font: f0, size: +A['font-size'], fill: A.fill });
      else { const T = attrs(m[1]); segs.push({ t: decode(m[2]), font: T.class ? (T.class.includes('px') ? 'px' : 'vt') : f0, size: +(T['font-size'] || A['font-size']), fill: T.fill || A.fill }); }
    }
    const adv = s => s.size * GLY[s.font].adv / GLY[s.font].upm;
    let total = segs.reduce((a, s) => a + [...s.t].length * adv(s), 0);
    let sx = 1;
    if (A.textLength) { sx = +A.textLength / total; total = +A.textLength; }
    let x = +A.x; const y = +A.y;
    if (A['text-anchor'] === 'end') x -= total; else if (A['text-anchor'] === 'middle') x -= total / 2;
    let out = '';
    for (const s of segs) {
      const k = s.size / GLY[s.font].upm; let g = '';
      for (const ch of s.t) {
        if (ch !== ' ' && GLY[s.font].glyphs[ch]) {
          const id = `${s.font}${ch.codePointAt(0)}`; used.add(id);
          g += `<use href="#${id}" xlink:href="#${id}" transform="translate(${x.toFixed(1)} ${y}) scale(${(k * sx).toFixed(4)} ${k.toFixed(4)})"/>`;
        }
        x += adv(s) * sx;
      }
      out += `<g fill="${s.fill || C.white}">${g}</g>`;
    }
    const cls = (A.class || '').split(' ').filter(c => c !== 'px' && c !== 'vt').join(' ');
    return `<g${cls ? ` class="${cls}"` : ''}>${out}</g>`;
  });
}
const glyphDefs = used => [...used].map(id => `<path id="${id}" d="${GLY[id.slice(0, 2)].glyphs[String.fromCodePoint(+id.slice(2))]}"/>`).join('');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const BASE_CSS = `
.blink{animation:blink 1.1s steps(1,end) infinite}
@keyframes blink{0%{opacity:1}50%{opacity:0}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}.cover{display:none}.alt{display:none}}`;

const DEFS = `
<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" opacity=".22"/></pattern>
<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="${C.line}" stroke-width="1" opacity=".45"/></pattern>`;

function svg(w, h, body, css = '', title = '') {
  const used = new Set();
  const paths = textToPaths(body, used);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${BASE_CSS}${css}</style>
<defs>${DEFS}${glyphDefs(used)}</defs>
${paths}
</svg>`;
}

// stepped-corner "8-bit" box
function pixelBox(x, y, w, h, { fill = C.deep, stroke = C.green, t = 4, shadow = true } = {}) {
  const box = (X, Y, f) => `<path d="M${X + t} ${Y}h${w - 2 * t}v${t}h${t}v${h - 2 * t}h-${t}v${t}h-${w - 2 * t}v-${t}h-${t}v-${h - 2 * t}h${t}z" fill="${f}"/>`;
  let s = '';
  if (shadow) s += box(x + 6, y + 6, '#000000aa');
  s += box(x, y, stroke);
  const i = t;
  s += `<path d="M${x + 2 * i} ${y + i}h${w - 4 * i}v${i}h${i}v${h - 4 * i}h-${i}v${i}h-${w - 4 * i}v-${i}h-${i}v-${h - 4 * i}h${i}z" fill="${fill}"/>`;
  return s;
}

// draw ASCII bitmap: '#' = color, other chars mapped by palette
function bitmap(rows, x, y, px, color, map = {}) {
  let s = '';
  rows.forEach((r, j) => {
    let i = 0;
    while (i < r.length) {
      const ch = r[i];
      if (ch === '.' || ch === ' ') { i++; continue; }
      let k = i; while (k < r.length && r[k] === ch) k++;
      const col = ch === '#' ? color : (map[ch] || color);
      s += `<rect x="${x + i * px}" y="${y + j * px}" width="${(k - i) * px}" height="${px}" fill="${col}"/>`;
      i = k;
    }
  });
  return `<g shape-rendering="crispEdges">${s}</g>`;
}

const PIX = {
  play: ['#....', '##...', '###..', '####.', '###..', '##...', '#....'],
  down: ['#######', '.#####.', '..###..', '...#...'],
  heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  star: ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '##.....##'],
  check: ['......##', '.....##.', '#...##..', '##.##...', '.###....', '..#.....'],
  trophy: ['############', '#.########.#', '#.########.#', '#.########.#', '.#.######.#.', '..########..', '...######...', '.....##.....', '.....##.....', '....####....', '...######...', '..########..'],
  map: ['....####....', '...######...', '..###..###..', '..##....##..', '..###..###..', '...######...', '...######...', '....####....', '.....##.....', '.....##.....', '..########..', '.##########.'],
  thermo: ['.....##.....', '....#..#....', '....#..#.##.', '....#..#....', '....####.##.', '....####....', '....####.##.', '...######...', '..########..', '..########..', '...######...', '....####....'],
  bolt: ['......####..', '.....####...', '....####....', '...####.....', '..########..', '.########...', '.....####...', '....####....', '...####.....', '..###.......', '.##.........', '#...........'],
  sword: ['.........###', '........####', '.......####.', '......####..', '.....####...', '#...####....', '##.####.....', '.#####......', '..###.......', '.##.##......', '##...##.....', '#.....#.....'],
  chest: ['..########..', '.#........#.', '#..........#', '############', '#....##....#', '#....##....#', '############', '#..........#', '#..........#', '#..........#', '############', '............'],
  chart: ['...........#', '..........##', '.........#.#', '##......#..#', '#.#....#...#', '#..#..#....#', '#...##.....#', '#..........#', '#.##.##.##.#', '#.##.##.##.#', '#.##.##.##.#', '############'],
  globe: ['....####....', '..##.##.##..', '.#..#..#..#.', '.#..#..#..#.', '############', '#...#..#...#', '#...#..#...#', '############', '.#..#..#..#.', '.#..#..#..#.', '..##.##.##..', '....####....'],
  flame: ['.....#......', '.....##.....', '....###.....', '....####....', '...#####.#..', '..#######...', '.####o####..', '.###ooo###..', '###oooyo###.', '###ooyyo###.', '.##ooyyoo##.', '..########..'],
  snake: ['............', '.##########.', '############', '##.####.#.##', '#...##.#.#.#', '##.####.#.##', '############', '####....####', '###......###', '............'],
  fish: ['............', '............', '..........#.', '.###....###.', '#####..####.', '##.########.', '##########.#', '##########..', '#####..####.', '.###....###.', '..........#.', '............'],
  mail: ['############', '##........##', '#.#......#.#', '#..#....#..#', '#...#..#...#', '#....##.....', '#..........#', '############'],
};

function vectorIcon(slug, x, y, size, color) {
  const ic = ICONS[slug];
  if (!ic) return '';
  const s = size / 24;
  return `<path transform="translate(${x} ${y}) scale(${s})" d="${ic.path}" fill="${color || '#' + ic.hex}" fill-rule="evenodd"/>`;
}

function sprite(x, y, px, { rows = SPRITE.rows } = {}) {
  let s = '';
  rows.forEach((r, j) => {
    let i = 0;
    while (i < r.length) {
      const ch = r[i];
      if (ch === '.') { i++; continue; }
      let k = i; while (k < r.length && r[k] === ch) k++;
      const col = SPRITE.palette[ch.charCodeAt(0) - 97];
      s += `<rect x="${(x + i * px).toFixed(1)}" y="${(y + j * px).toFixed(1)}" width="${((k - i) * px + 0.05).toFixed(2)}" height="${(px + 0.05).toFixed(2)}" fill="${col}"/>`;
      i = k;
    }
  });
  return `<g shape-rendering="crispEdges">${s}</g>`;
}

// ---------------------------------------------------------------- AVATAR MODES
// Layers are drawn in sprite pixel coordinates (56 x 71) and mapped by avatar().
const OUTLINE = SPRITE.palette.indexOf('#030a14');
const isBody = (x, y) => { const r = SPRITE.rows[y]; if (!r || x < 0 || x >= r.length) return false; const c = r[x]; return c !== '.' && c.charCodeAt(0) - 97 !== OUTLINE; };
const isAny = (x, y) => { const r = SPRITE.rows[y]; return !!r && x >= 0 && x < r.length && r[x] !== '.'; };
const JAG = [0, 1, 1, 0, -1, 0, 1, 0];

// a layer = Map("x,y" -> color)
function layer() { const m = new Map(); m.put = (x, y, c) => m.set(`${x},${y}`, c); return m; }
function stamp(L, x0, y0, rows, pal) {
  rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && pal[ch]) L.put(x0 + i, y0 + j, pal[ch]); }));
}

function demonLayers() {
  const front = layer(), back = layer(), back2 = layer();
  const K = '#070b08', K2 = '#12301b', RIM = '#0f7a33', G = '#00ff00', L = '#eaffea', W = '#e8ffe8';
  for (let y = 13; y <= 40; y++) {
    const b = 32 + JAG[y % JAG.length];
    for (let x = b; x < 56; x++) {
      if (!isBody(x, y) || (y >= 37 && x >= 40)) continue;
      let c = (x + 2 * y) % 7 === 0 ? K2 : K;
      if (x === b) c = G;
      else if (!isBody(x + 1, y)) c = RIM;
      front.put(x, y, c);
    }
  }
  // cracks spreading into the human half
  [[31, 19], [30, 20], [30, 21], [29, 22], [31, 28], [30, 29], [29, 29], [28, 30], [31, 38], [30, 39], [31, 15], [30, 14]].forEach(([x, y]) => isBody(x, y) && front.put(x, y, G));
  // glowing slanted eye
  stamp(front, 34, 23, ['......g', '...gggg', 'gglllg.', '.gggg..'], { g: G, l: L });
  // jagged grin
  stamp(front, 31, 33, ['............gg', '..........ggwg', 'gggggggggggwwg', 'gwkwkwkwkwkwg.', 'gkwkwkwkwkwg..', '.gggggggggg...'], { g: G, w: W, k: '#000000' });
  // horn
  stamp(front, 39, 0, ['.......g', '......gk', '......gk', '.....gkk', '.....gk.', '....gkk.', '....gk..', '...gkk..', '...gkk..', '..gkkk..', '..gkkk..', '.gkkkk..'], { g: G, k: K });
  // flickering aura (two frames) behind the silhouette
  for (let x = 14; x < 56; x++) {
    let top = -1; for (let y = 0; y < 45; y++) if (isAny(x, y)) { top = y; break; }
    if (top < 0) continue;
    const h1 = 1 + ((x * 7) % 4), h2 = 1 + ((x * 5 + 2) % 4);
    for (let k = 1; k <= h1; k++) back.put(x, top - k, k === h1 ? '#0a5c24' : '#0f9e3a');
    for (let k = 1; k <= h2; k++) back2.put(x, top - k, k === h2 ? '#0a5c24' : '#0f9e3a');
  }
  for (let y = 8; y < 44; y++) {
    let right = -1; for (let x = 55; x >= 28; x--) if (isAny(x, y)) { right = x; break; }
    if (right < 0) continue;
    const h1 = (y * 3) % 3 + 1, h2 = (y * 5 + 1) % 3 + 1;
    for (let k = 1; k <= h1; k++) back.put(right + k, y, '#0f9e3a');
    for (let k = 1; k <= h2; k++) back2.put(right + k, y, '#0f9e3a');
  }
  // chain across the body
  const chain = layer();
  for (let i = 0; i < 15; i++) {
    const x = -2 + i * 4, y = 64 - Math.round(i * 1.1);
    if (i % 2) stamp(chain, x, y, ['.###.', '#...#', '.###.'], { '#': G });
    else stamp(chain, x, y, ['.###.', '#.#.#', '.###.'], { '#': '#0fbf45' });
  }
  return { front, back, back2, chain };
}

function angelLayers() {
  const front = layer(), wing = layer(), halo = layer();
  const P = '#dfe9f7', P2 = '#c4d3ee', SH = '#9fb2dc', EDGE = '#7088c2', C1 = '#5fd4ff', WH = '#ffffff';
  for (let y = 18; y <= 40; y++) {
    const b = 31 + JAG[(y + 3) % JAG.length];
    for (let x = 0; x <= b; x++) {
      if (!isBody(x, y) || (y >= 39 && x <= 24)) continue;
      let c = (x * 2 + y) % 6 === 0 ? P2 : P;
      if (x === b) c = EDGE;
      else if (!isBody(x - 1, y)) c = SH;
      front.put(x, y, c);
    }
  }
  stamp(front, 22, 22, ['.bbbbbbb'], { b: EDGE });
  stamp(front, 23, 24, ['.cccc.', 'cwwwwc', '.cccc.'], { c: C1, w: WH });
  stamp(front, 21, 31, ['ss..', '.ss.'], { s: '#c8a2c8' });
  [[26, 28], [26, 29], [25, 30], [26, 31], [26, 32]].forEach(([x, y]) => front.put(x, y, EDGE));
  stamp(front, 24, 35, ['b.....', '.bbbbb'], { b: EDGE });
  [[22, 18], [23, 17], [24, 17]].forEach(([x, y]) => isBody(x, y) && front.put(x, y, '#e9c46a')); // little gold filigree
  // halo
  stamp(halo, 21, 0, ['....############....', '..##............##..', '....############....'], { '#': '#f4f8ff' });
  stamp(halo, 21, 3, ['.....##########.....'], { '#': '#6f84bd' });
  // wing (left, behind the body) - layered feathers, inspired by pixel angel wings
  stamp(wing, -2, 21, [
    'oo....................',
    'oWo...................',
    'oWWoo.................',
    '.oWaWoo...............',
    '.oWaaWWoo.............',
    '..oWaaaWWoo...........',
    '..oWaaaaaWWoo.........',
    '...oaaaaaaaaWWoo......',
    '...oaabaaaaaaaaWWoo...',
    '....oabbaaaaaaaaaaWo..',
    '....oabbbaaaaaaaaaaWo.',
    '.....obbcbbaaaaaaaaaWo',
    '.....oobcbbbbaaaaaaaWo',
    '......obcbcbbbbaaaaaWo',
    '......oocbcbcbbbbaaaao',
    '.......ocbcbcbbbbbbaao',
    '.......oocccbcbcbbbbbo',
    '........occcccbcbcbbbo',
    '........oocccccbcbcbbo',
    '.........occ.occcbcbco',
    '.........oo..oocccbcco',
    '..............occ.occo',
    '..............oo...ooo'], { o: '#1a2350', W: '#ffffff', a: P, b: '#b4c6ea', c: '#7f95cf' });
  return { front, wing, halo };
}

const DEMON = demonLayers(), ANGEL = angelLayers();
const ANGEL_C = '#a9c4ff';

// Mode timeline (seconds)
const PHASES = [['h', 2.4], ['g', 0.35], ['d', 3.4], ['g', 0.35], ['h', 1.2], ['g', 0.35], ['a', 3.4], ['g', 0.35]];
const CYCLE = PHASES.reduce((a, p) => a + p[1], 0);
function modeCss() {
  const vis = mode => {
    let t = 0, k = [];
    for (const [m, d] of PHASES) { k.push(`${(t / CYCLE * 100).toFixed(2)}%{opacity:${mode.includes(m) ? 1 : 0}}`); t += d; }
    return `@keyframes M${mode}{${k.join('')}100%{opacity:${mode.includes(PHASES[PHASES.length - 1][0]) ? 1 : 0}}}.M${mode}{opacity:${mode.includes('h') ? 1 : 0};animation:M${mode} ${CYCLE}s steps(1,end) infinite}`;
  };
  // jitter only during glitch phases
  let t = 0, j = [];
  for (const [m, d] of PHASES) {
    const a = t / CYCLE * 100;
    if (m === 'g') j.push(`${a.toFixed(2)}%{transform:translate(-6px,0)}${((t + d / 3) / CYCLE * 100).toFixed(2)}%{transform:translate(5px,-2px)}${((t + 2 * d / 3) / CYCLE * 100).toFixed(2)}%{transform:translate(-2px,2px)}`);
    else j.push(`${a.toFixed(2)}%{transform:translate(0,0)}`);
    t += d;
  }
  return ['h', 'd', 'a', 'g', 'hg'].map(vis).join('') +
    `@keyframes JIT{${j.join('')}100%{transform:translate(0,0)}}.JIT{animation:JIT ${CYCLE}s steps(1,end) infinite}
@keyframes FL{0%{opacity:1}50%{opacity:0}}.FL1{animation:FL .5s steps(1,end) infinite}.FL2{animation:FL .5s steps(1,end) -.25s infinite}
@keyframes RISE{0%{transform:translateY(0);opacity:1}100%{transform:translateY(-40px);opacity:0}}.RISE{animation:RISE 1.6s linear infinite}
@keyframes TW{0%,100%{opacity:.15}50%{opacity:1}}.TW{animation:TW 1.4s steps(3,end) infinite}
@keyframes HB{0%{transform:translateY(0)}50%{transform:translateY(-3px)}}.HB{animation:HB 1.2s steps(1,end) infinite}`;
}

function drawLayer(L, map) {
  let s = '';
  for (const [k, c] of L) { const [x, y] = k.split(',').map(Number); const r = map(x, y); if (r) s += `<rect x="${r[0].toFixed(1)}" y="${r[1].toFixed(1)}" width="${(r[2] + 0.05).toFixed(2)}" height="${(r[2] + 0.05).toFixed(2)}" fill="${c}"/>`; }
  return `<g shape-rendering="crispEdges">${s}</g>`;
}

// x,y = where sprite pixel (cx0,cy0) lands; crop = [cx0, cy0, cw, ch]
function avatar(x, y, px, crop = [0, 0, SPRITE.w, SPRITE.h], { wing = true } = {}) {
  const [cx0, cy0, cw, ch] = crop;
  const map = (sx, sy) => (sx < cx0 - 22 || sy < cy0 - 8 || sx >= cx0 + cw + 8 || sy >= cy0 + ch) ? null : [x + (sx - cx0) * px, y + (sy - cy0) * px, px];
  const rows = SPRITE.rows.slice(cy0, cy0 + ch).map(r => r.slice(cx0, cx0 + cw));
  const sparkles = [[-4, 10], [8, 4], [50, 14], [54, 34], [2, 40], [46, 2]].map(([sx, sy], i) => {
    const r = map(sx, sy); if (!r) return '';
    return `<g class="TW" style="animation-delay:-${i * 0.37}s" fill="#dff3ff"><rect x="${r[0]}" y="${r[1] - px}" width="${px}" height="${px * 3}"/><rect x="${r[0] - px}" y="${r[1]}" width="${px * 3}" height="${px}"/></g>`;
  }).join('');
  const particles = [[36, 10], [44, 18], [48, 30], [40, 4], [52, 24], [30, 2]].map(([sx, sy], i) => {
    const r = map(sx, sy); if (!r) return '';
    return `<rect class="RISE" style="animation-delay:-${(i * 0.27).toFixed(2)}s" x="${r[0]}" y="${r[1]}" width="${px}" height="${px}" fill="${C.green}"/>`;
  }).join('');
  const glitchBars = [[8, 6, 24], [20, 3, 40], [38, 2, 18], [52, 4, 30]].map(([sy, h, w], i) => {
    const r = map(cx0 + (i * 9) % 20, cy0 + Math.min(sy, ch - 4)); if (!r) return '';
    return `<rect x="${r[0]}" y="${r[1]}" width="${w * px}" height="${h * px}" fill="${i % 2 ? '#a9c4ff' : C.green}" opacity=".75"/>`;
  }).join('');
  return `
<g class="Md"><g class="FL1">${drawLayer(DEMON.back, map)}</g><g class="FL2">${drawLayer(DEMON.back2, map)}</g></g>
${wing ? `<g class="Ma"><g class="HB">${drawLayer(ANGEL.wing, map)}</g>${sparkles}</g>` : ''}
<g class="JIT">${sprite(x, y, px, { rows })}
<g class="Md">${drawLayer(DEMON.front, map)}${drawLayer(DEMON.chain, map)}${particles}</g>
<g class="Ma">${drawLayer(ANGEL.front, map)}<g class="HB">${drawLayer(ANGEL.halo, map)}</g></g>
<g class="Mg">${glitchBars}</g></g>`;
}

function wrap(text, maxChars) {
  const words = text.split(' '); const lines = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) { lines.push(cur.trim()); cur = w; } else cur += ' ' + w;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}

// ---------------------------------------------------------------- HEADER
function header() {
  const W = 840, H = 400;
  const lines = cfg.typing;
  const slot = 4.5, T = lines.length * slot; // seconds per line / cycle
  const tx = 24 + 2 * 10.4, ty = 262, fs_ = 26, cw = fs_ * 0.4;
  let css = '', typing = '';
  lines.forEach((ln, i) => {
    const tw = wVT(ln, fs_);
    const a = (i * slot) / T * 100, b = ((i + 1) * slot) / T * 100, typed = ((i * slot + Math.min(1.8, ln.length * 0.06)) / T) * 100;
    css += `@keyframes v${i}{0%{opacity:${i === 0 ? 1 : 0}}${i === 0 ? '' : `${a.toFixed(2)}%{opacity:1}`}${b.toFixed(2)}%{opacity:0}100%{opacity:0}}
.l${i}{opacity:${i === 0 ? 1 : 0};animation:v${i} ${T}s steps(1,end) infinite}
@keyframes c${i}{0%{transform:translateX(0)}${a.toFixed(2)}%{transform:translateX(0);animation-timing-function:steps(${ln.length},end)}${typed.toFixed(2)}%{transform:translateX(${tw}px)}100%{transform:translateX(${tw}px)}}
.k${i}{animation:c${i} ${T}s linear infinite}`;
    typing += `<g class="l${i}${i ? ' alt' : ''}"><clipPath id="tc${i}"><rect x="${tx}" y="${ty - 24}" width="${tw + 16}" height="32"/></clipPath>
<text x="${tx}" y="${ty}" class="vt" font-size="${fs_}" fill="${C.text}">${esc(ln)}</text>
<g clip-path="url(#tc${i})"><g class="k${i}"><rect class="cover" x="${tx}" y="${ty - 24}" width="${tw + 16}" height="32" fill="${C.bg}"/><rect class="cover" x="${tx + 2}" y="${ty - 19}" width="${cw}" height="22" fill="${C.green}"/></g></g></g>`;
  });

  // ticker
  const tick = cfg.statusLog.map(s => `>  ${s}`).join('     |     ') + '     |     ';
  const tickW = wVT(tick, 20);
  css += `@keyframes tk{to{transform:translateX(-${tickW}px)}}.tk{animation:tk ${Math.round(tickW / 40)}s linear infinite}
@keyframes bob{0%{transform:translateY(0)}50%{transform:translateY(-4px)}}.bob{animation:bob 1.2s steps(1,end) infinite}` + modeCss();

  // avatar frame
  const fx = 566, fy = 70, fw = 244, fh = 282, px = 4;
  const spW = SPRITE.w * px, spH = SPRITE.h * px;
  const spX = fx + (fw - spW) / 2, spY = fy + fh - spH + 8;

  const body = `
<rect width="${W}" height="${H}" fill="${C.bg}"/>
<rect width="${W}" height="${H}" fill="url(#grid)"/>
<rect width="${W}" height="48" fill="#081426"/><rect y="47" width="${W}" height="1" fill="${C.line}"/>
<text x="24" y="31" class="px" font-size="14" fill="${C.green}">&gt;_</text>
<text x="66" y="31" class="px" font-size="14" fill="${C.white}">VENZ_LOG</text>
<text x="${W - 24}" y="31" text-anchor="end" class="vt" font-size="22" fill="${C.gray}">${esc(cfg.username)} // ${esc(cfg.location)}</text>

<rect x="24" y="78" width="8" height="8" fill="${C.green}" class="blink"/>
<text x="42" y="87" class="px" font-size="10" fill="${C.green}">SYSTEM READY</text>

<text x="28" y="158" class="px" font-size="48" fill="#1f2937">${esc(cfg.handle)}</text>
<text x="24" y="154" class="px" font-size="48" fill="${C.white}">${esc(cfg.handle)}</text>
<text x="28" y="216" class="px" font-size="34" fill="${C.greenDim}">${esc(cfg.title)}</text>
<text x="24" y="212" class="px" font-size="34" fill="${C.green}">${esc(cfg.title)}</text>

<text x="24" y="${ty}" class="vt" font-size="${fs_}" fill="${C.green}">&gt;</text>
${typing}

<g class="blink">${bitmap(PIX.play, 24, 304, 2.4, C.yellow)}<text x="44" y="320" class="px" font-size="11" fill="${C.yellow}">PRESS START</text></g>
<text x="210" y="320" class="vt" font-size="20" fill="${C.grayDark}">scroll down to begin the adventure</text>

<g class="Mhg"><rect x="${fx - 10}" y="${fy + 8}" width="${fw}" height="${fh}" fill="none" stroke="${C.green}" stroke-width="2" opacity=".35" transform="rotate(4 ${fx + fw / 2} ${fy + fh / 2})"/></g>
<g class="Md"><rect x="${fx - 10}" y="${fy + 8}" width="${fw}" height="${fh}" fill="none" stroke="${C.green}" stroke-width="3" opacity=".8" transform="rotate(4 ${fx + fw / 2} ${fy + fh / 2})"/></g>
<g class="Ma"><rect x="${fx - 10}" y="${fy + 8}" width="${fw}" height="${fh}" fill="none" stroke="${ANGEL_C}" stroke-width="3" opacity=".8" transform="rotate(-4 ${fx + fw / 2} ${fy + fh / 2})"/></g>
<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="${C.panel}"/>
<g class="Md">${[0, 1, 2, 3, 4].map(i => `<rect x="${fx + 20 + i * 18}" y="${fy + 10 + i * 18}" width="${fw - 40 - i * 36}" height="${fh - 20 - i * 36}" fill="${C.green}" opacity=".06"/>`).join('')}<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="#04150b" opacity=".55"/></g>
<g class="Ma"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="#0b1035"/>${[0, 1, 2, 3, 4].map(i => `<rect x="${fx + 20 + i * 18}" y="${fy + 10 + i * 18}" width="${fw - 40 - i * 36}" height="${fh - 20 - i * 36}" fill="#dfe9f7" opacity=".05"/>`).join('')}</g>
<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="url(#grid)"/>
<clipPath id="fr"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}"/></clipPath>
<g clip-path="url(#fr)"><g class="bob">${avatar(spX, spY, px)}</g>
<rect x="${fx}" y="${fy + fh - 34}" width="${fw}" height="34" fill="${C.deep}" opacity=".88"/>
<g class="Mhg"><text x="${fx + 12}" y="${fy + fh - 12}" class="px" font-size="9" fill="${C.white}">P1 ${esc(cfg.name.toUpperCase())}</text>
${[0, 1, 2].map(i => bitmap(PIX.heart, fx + fw - 70 + i * 20, fy + fh - 24, 2.2, C.red)).join('')}</g>
<g class="Md"><text x="${fx + 12}" y="${fy + fh - 12}" class="px" font-size="9" fill="${C.green}">DEMON MODE</text><text x="${fx + fw - 12}" y="${fy + fh - 11}" text-anchor="end" class="vt" font-size="18" fill="${C.green}">ATK +999</text></g>
<g class="Ma"><text x="${fx + 12}" y="${fy + fh - 12}" class="px" font-size="9" fill="${ANGEL_C}">ANGEL MODE</text><text x="${fx + fw - 12}" y="${fy + fh - 11}" text-anchor="end" class="vt" font-size="18" fill="${ANGEL_C}">DEF +999</text></g>
</g>
<g class="Mhg"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="none" stroke="${C.green}" stroke-width="3"/><rect x="${fx - 2}" y="${fy - 14}" width="96" height="20" fill="${C.green}"/></g>
<g class="Md"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="none" stroke="${C.green}" stroke-width="4"/><rect x="${fx - 2}" y="${fy - 14}" width="96" height="20" fill="${C.green}"/></g>
<g class="Ma"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="none" stroke="${ANGEL_C}" stroke-width="4"/><rect x="${fx - 2}" y="${fy - 14}" width="96" height="20" fill="${ANGEL_C}"/></g>
<text x="${fx + 8}" y="${fy}" class="px" font-size="9" fill="${C.deep}">PLAYER 1</text>

<rect y="${H - 36}" width="${W}" height="36" fill="${C.deep}"/><rect y="${H - 36}" width="${W}" height="1" fill="${C.green}" opacity=".5"/>
<clipPath id="tkc"><rect x="150" y="${H - 36}" width="${W - 150}" height="36"/></clipPath>
<g clip-path="url(#tkc)"><g class="tk"><text x="160" y="${H - 12}" class="vt" font-size="20" fill="${C.gray}">${esc(tick + tick)}</text></g></g>
<rect x="0" y="${H - 35}" width="150" height="35" fill="${C.deep}"/>
<text x="16" y="${H - 13}" class="px" font-size="10" fill="${C.green}">STATUS LOG:</text>
<rect width="${W}" height="${H}" fill="url(#scan)" pointer-events="none"/>`;
  return svg(W, H, body, css, `${cfg.handle} - ${cfg.title} - ${cfg.typing.join(' / ')}`);
}

// ---------------------------------------------------------------- SECTION TITLE
function sectionTitle(label, title, sub, icon) {
  const W = 840, H = 96;
  const body = `
<rect x="0" y="14" width="8" height="8" fill="${C.green}" class="blink"/>
<text x="16" y="23" class="px" font-size="9" fill="${C.green}">${esc(label)}</text>
<text x="3" y="58" class="px" font-size="22" fill="${C.greenDim}">${esc(title)}</text>
<text x="0" y="55" class="px" font-size="22" fill="${C.white}">${esc(title)}</text>
<text x="0" y="84" class="vt" font-size="21" fill="${C.gray}">${esc(sub)}</text>
${icon ? bitmap(PIX[icon], W - 56, 22, 4, C.green, { o: C.yellow, y: C.white }) : ''}
${Array.from({ length: 52 }, (_, i) => `<rect x="${i * 16}" y="${H - 3}" width="8" height="3" fill="${C.line}"/>`).join('')}`;
  return svg(W, H, body, '', `${title} - ${sub}`);
}

// ---------------------------------------------------------------- DIALOGUE
function dialogue() {
  const W = 840, fs_ = 23, lh = 30, tx = 176, maxChars = Math.floor((W - tx - 40) / (fs_ * 0.4));
  const lines = cfg.dialogue.flatMap((p, i) => wrap(p, maxChars).map((t, j) => ({ t, first: j === 0, para: i })));
  const H = Math.max(210, 74 + lines.length * lh + 34);
  let css = '', txt = '', at = 0.3;
  lines.forEach((l, i) => {
    const y = 74 + i * lh, tw = wVT(l.t, fs_) + 4, dur = Math.max(0.35, l.t.length * 0.028);
    css += `@keyframes d${i}{from{transform:translateX(0)}to{transform:translateX(${tw}px)}}.d${i}{animation:d${i} ${dur.toFixed(2)}s steps(${l.t.length},end) ${at.toFixed(2)}s both}`;
    const isOpen = l.t.includes('[ OPEN TO WORK ]');
    const content = isOpen ? esc(l.t).replace('[ OPEN TO WORK ]', `<tspan fill="${C.green}">[ OPEN TO WORK ]</tspan>`) : esc(l.t);
    txt += `${l.first ? `<text x="${tx - 18}" y="${y}" class="vt" font-size="${fs_}" fill="${C.green}">&gt;</text>` : ''}
<text x="${tx}" y="${y}" class="vt" font-size="${fs_}" fill="${l.para === 0 ? C.yellow : C.text}">${content}</text>
<clipPath id="dc${i}"><rect x="${tx - 2}" y="${y - 20}" width="${tw + 4}" height="28"/></clipPath>
<g clip-path="url(#dc${i})"><rect class="cover d${i}" x="${tx - 2}" y="${y - 20}" width="${tw + 4}" height="28" fill="${C.deep}"/></g>`;
    at += dur + 0.15;
  });
  // portrait: head crop of sprite
  const head = SPRITE.rows.slice(0, 40).map(r => r.slice(6, 50));
  const pw = 44 * 2.4, ph = 40 * 2.4;
  const body = `
${pixelBox(0, 18, W - 8, H - 26, { fill: C.deep, stroke: C.green })}
<rect x="8" y="26" width="${W - 24}" height="${H - 42}" fill="url(#scan)" opacity=".6"/>
<rect x="24" y="4" width="200" height="26" fill="${C.green}"/>
<text x="36" y="23" class="px" font-size="10" fill="${C.deep}">NPC DIALOGUE</text>
<rect x="28" y="52" width="${pw + 16}" height="${ph + 16}" fill="${C.panel}" stroke="${C.green}" stroke-width="2"/>
<clipPath id="pc"><rect x="30" y="54" width="${pw + 12}" height="${ph + 12}"/></clipPath><g clip-path="url(#pc)">${avatar(36, 60, 2.4, [6, 0, 44, 40], { wing: false })}</g>
<text x="${28 + (pw + 16) / 2}" y="${52 + ph + 40}" text-anchor="middle" class="px" font-size="9" fill="${C.yellow}">${esc(cfg.name.toUpperCase())}</text>
${txt}
<g class="blink">${bitmap(PIX.down, W - 48, H - 32, 3, C.green)}</g>`;
  return svg(W, H, body, css + modeCss(), cfg.dialogue.join(' '));
}

// ---------------------------------------------------------------- SOCIAL BUTTON
function socialButton(s) {
  const W = 200, H = 52;
  const icon = s.icon === 'globe' ? bitmap(PIX.globe, 20, 14, 2, C.green) : vectorIcon(s.icon, 20, 14, 24);
  const body = `${pixelBox(0, 0, W - 6, H - 6, { fill: C.panel, stroke: C.green })}
${icon}
<text x="56" y="31" class="px" font-size="10" fill="${C.white}">${esc(s.label)}</text>`;
  return svg(W, H, body, '', s.label);
}

// ---------------------------------------------------------------- QUEST CARD
function questCard(q) {
  const W = 410, H = 288;
  const desc = wrap(q.desc, 46);
  let chipX = 22; const chips = q.tags.map(t => {
    const w = wVT(t, 17) + 16; const s = `<rect x="${chipX}" y="${H - 72}" width="${w}" height="24" fill="${C.greenDim}" stroke="${C.green}" stroke-width="1.5"/><text x="${chipX + 8}" y="${H - 54}" class="vt" font-size="17" fill="${C.green}">${esc(t)}</text>`;
    chipX += w + 8; return s;
  }).join('');
  const body = `${pixelBox(0, 0, W - 8, H - 8, { fill: C.deep, stroke: C.green })}
<rect x="8" y="8" width="${W - 24}" height="${H - 24}" fill="url(#scan)" opacity=".5"/>
<text x="22" y="34" class="px" font-size="9" fill="${C.green}">QUEST ${esc(q.id)}</text>
<rect x="${W - 128}" y="20" width="100" height="20" fill="${C.greenDim}"/>
${bitmap(PIX.check, W - 122, 25, 1.6, C.green)}
<text x="${W - 104}" y="34" class="px" font-size="8" fill="${C.green}">CLEARED</text>
<rect x="22" y="50" width="56" height="56" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>
${bitmap(PIX[q.icon] || PIX.star, 26, 54, 4, C.yellow)}
<text x="92" y="74" class="px" font-size="13" fill="${C.white}">${esc(q.title)}</text>
<text x="92" y="98" class="vt" font-size="18" fill="${C.yellow}" textLength="${Math.min(wVT(q.subtitle, 18), W - 116)}" lengthAdjust="spacingAndGlyphs">${esc(q.subtitle)}</text>
${desc.slice(0, 4).map((l, i) => `<text x="22" y="${132 + i * 20}" class="vt" font-size="19" fill="${C.gray}">${esc(l)}</text>`).join('')}
${chips}
${bitmap(PIX.play, 22, H - 34, 2, C.yellow)}
<text x="38" y="${H - 23}" class="px" font-size="9" fill="${C.yellow}">VIEW QUEST</text>
<text x="${W - 24}" y="${H - 23}" text-anchor="end" class="vt" font-size="17" fill="${C.grayDark}">github/${esc(q.repo)}</text>`;
  return svg(W, H, body, '', `Quest ${q.id}: ${q.title} - ${q.subtitle}. ${q.desc}`);
}

// ---------------------------------------------------------------- INVENTORY
function inventory() {
  const W = 840, slot = 58, gapX = 12, cell = slot + gapX, labelH = 22;
  const groups = cfg.inventory;
  let y = 0, body = '';
  const drawGroup = (g, x0, y0) => {
    const rare = g.rarity === 'legendary';
    const col = rare ? C.yellow : C.green;
    let s = `<rect x="${x0}" y="${y0 + 2}" width="8" height="8" fill="${col}"/><text x="${x0 + 16}" y="${y0 + 11}" class="px" font-size="9" fill="${col}">${esc(g.title)}</text>`;
    g.items.forEach(([slug, label], i) => {
      const x = x0 + i * cell, yy = y0 + 24;
      s += `<rect x="${x}" y="${yy}" width="${slot}" height="${slot}" fill="${C.panel}"/>
<rect x="${x + 1.5}" y="${yy + 1.5}" width="${slot - 3}" height="${slot - 3}" fill="none" stroke="${col}" stroke-width="3" opacity="${rare ? 1 : .7}"/>
<rect x="${x + 4}" y="${yy + 4}" width="6" height="6" fill="${col}" opacity=".5"/>
${vectorIcon(slug, x + 15, yy + 15, 28)}
<text x="${x + slot / 2}" y="${yy + slot + labelH - 4}" text-anchor="middle" class="vt" font-size="17" fill="${C.text}">${esc(label)}</text>`;
    });
    return s;
  };
  const rowH = 24 + slot + labelH + 22;
  // first group full width, the rest two per row
  body += drawGroup(groups[0], 24, 24); y = 24 + rowH;
  for (let i = 1; i < groups.length; i += 2) {
    body += drawGroup(groups[i], 24, y);
    if (groups[i + 1]) body += drawGroup(groups[i + 1], 24 + Math.max(groups[i].items.length, 4) * cell + 40, y);
    y += rowH;
  }
  const chipRow = (title, items, col, filled) => {
    let s = `<rect x="24" y="${y + 2}" width="8" height="8" fill="${col}"/><text x="40" y="${y + 11}" class="px" font-size="9" fill="${col}">${esc(title)}</text>`;
    let x = 24, yy = y + 24;
    items.forEach(t => {
      const w = wVT(t, 19) + 22;
      if (x + w > W - 24) { x = 24; yy += 36; }
      s += `<rect x="${x}" y="${yy}" width="${w}" height="28" fill="${filled ? C.greenDim : C.panel}" stroke="${col}" stroke-width="2"/><text x="${x + 11}" y="${yy + 20}" class="vt" font-size="19" fill="${C.text}">${esc(t)}</text>`;
      x += w + 10;
    });
    y = yy + 28 + 26;
    return s;
  };
  body += chipRow('ABILITIES', cfg.abilities, C.blue, false);
  body += chipRow('PASSIVE SKILLS', cfg.passives, C.green, true);
  const H = y + 10;
  const legend = `<rect x="${W - 260}" y="26" width="10" height="10" fill="${C.yellow}"/><text x="${W - 244}" y="36" class="vt" font-size="18" fill="${C.gray}">LEGENDARY</text>
<rect x="${W - 150}" y="26" width="10" height="10" fill="${C.green}"/><text x="${W - 134}" y="36" class="vt" font-size="18" fill="${C.gray}">RARE</text>`;
  const frame = pixelBox(0, 0, W - 8, H, { fill: C.deep, stroke: C.line, shadow: false });
  return svg(W, H + 8, frame + legend + body, '', 'Skill inventory: ' + groups.map(g => g.items.map(i => i[1]).join(', ')).join('; '));
}

// ---------------------------------------------------------------- STATS
async function fetchStats() {
  if (MOCK) {
    const days = []; const now = Date.now(); let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 364; i >= 0; i--) {
      const busy = (i > 20 && i < 70) || (i > 150 && i < 185) || i < 8; // a few project sprints
      const n = rnd() < (busy ? 0.55 : 0.08) ? 1 + Math.floor(rnd() * (busy ? 7 : 3)) : 0;
      days.push({ date: new Date(now - i * 864e5).toISOString().slice(0, 10), contributionCount: n });
    }
    return {
      login: cfg.username, repos: 14, stars: 9, followers: 12, commits: 94, prs: 4, issues: 2, total: days.reduce((a, d) => a + d.contributionCount, 0), days,
      langs: [['PHP', 'Hack', 41], ['Blade', 'Blade', 22], ['JavaScript', 'JS', 14], ['Kotlin', 'Kotlin', 9], ['C++', 'C++', 8], ['Python', 'Py', 6]].map(([n, , p]) => ({ name: n, pct: p, color: { PHP: '#4F5D95', Blade: '#f7523f', JavaScript: '#f1e05a', Kotlin: '#A97BFF', 'C++': '#f34b7d', Python: '#3572A5' }[n] })),
    };
  }
  const token = process.env.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN not set (use --mock for a local preview)');
  const query = `query($login:String!){user(login:$login){login followers{totalCount}
repositories(ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,first:100,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{stargazerCount languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}
contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST', headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-builder' },
    body: JSON.stringify({ query, variables: { login: process.env.GH_USER || cfg.username } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(JSON.stringify(json.errors || json));
  const u = json.data.user, cc = u.contributionsCollection;
  const ex = new Set(cfg.stats.excludeLanguages || []);
  const bytes = {};
  for (const r of u.repositories.nodes) for (const e of r.languages.edges) {
    if (ex.has(e.node.name)) continue;
    bytes[e.node.name] ??= { size: 0, color: e.node.color || C.gray }; bytes[e.node.name].size += e.size;
  }
  const totalB = Object.values(bytes).reduce((a, b) => a + b.size, 0) || 1;
  const langs = Object.entries(bytes).sort((a, b) => b[1].size - a[1].size).slice(0, cfg.stats.topLanguages || 6)
    .map(([name, v]) => ({ name, color: v.color, pct: Math.round(v.size / totalB * 1000) / 10 }));
  return {
    login: u.login, repos: u.repositories.totalCount, stars: u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0),
    followers: u.followers.totalCount, commits: cc.totalCommitContributions, prs: cc.totalPullRequestContributions, issues: cc.totalIssueContributions,
    total: cc.contributionCalendar.totalContributions, days: cc.contributionCalendar.weeks.flatMap(w => w.contributionDays), langs,
  };
}

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) { run = d.contributionCount > 0 ? run + 1 : 0; longest = Math.max(longest, run); }
  let cur = 0, i = days.length - 1;
  if (i >= 0 && days[i].contributionCount === 0) i--; // today may still be empty
  for (; i >= 0 && days[i].contributionCount > 0; i--) cur++;
  return { cur, longest };
}

function statsCard(st) {
  const W = 840, H = 330;
  const { cur, longest } = streaks(st.days);
  const level = Math.max(1, Math.floor(Math.sqrt(st.total / 5)));
  const lo = 5 * level ** 2, hi = 5 * (level + 1) ** 2;
  const prog = Math.min(1, Math.max(0, (st.total - lo) / (hi - lo)));
  const seg = (x, y, n, filled, col, w = 14, h = 14) => Array.from({ length: n }, (_, i) => `<rect x="${x + i * (w + 3)}" y="${y}" width="${w}" height="${h}" fill="${i < filled ? col : C.panel}"/>`).join('');
  const row = (label, val, y, col = C.white) => `<text x="40" y="${y}" class="vt" font-size="21" fill="${C.gray}">${esc(label)}</text>
<text x="300" y="${y}" class="vt" font-size="21" fill="${C.gray}">${'.'.repeat(0)}</text>
<text x="390" y="${y}" text-anchor="end" class="px" font-size="11" fill="${col}">${esc(val)}</text>`;
  const year = new Date().getUTCFullYear();
  const langRows = st.langs.map((l, i) => {
    const y = 152 + i * 28;
    const filled = Math.max(1, Math.round(l.pct / 100 * 16));
    return `<text x="452" y="${y + 11}" class="vt" font-size="19" fill="${C.text}">${esc(l.name.slice(0, 11))}</text>
${seg(552, y - 1, 16, filled, l.color || C.green, 11, 12)}
<text x="${W - 34}" y="${y + 11}" text-anchor="end" class="vt" font-size="19" fill="${C.gray}">${l.pct}%</text>`;
  }).join('');
  const body = `${pixelBox(0, 0, W - 8, H - 8, { fill: C.deep, stroke: C.green })}
<rect x="8" y="8" width="${W - 24}" height="${H - 24}" fill="url(#scan)" opacity=".5"/>
<text x="40" y="44" class="px" font-size="11" fill="${C.green}">CHARACTER SHEET</text>
<text x="40" y="78" class="px" font-size="18" fill="${C.white}">LV.${String(level).padStart(2, '0')}</text>
<text x="140" y="78" class="vt" font-size="22" fill="${C.yellow}">${esc(cfg.className)}</text>
${seg(40, 92, 20, Math.round(prog * 20), C.green, 14, 12)}
<text x="40" y="126" class="vt" font-size="18" fill="${C.grayDark}">XP ${st.total} / ${hi} to LV.${String(level + 1).padStart(2, '0')}</text>
${row(`CONTRIBUTIONS (1Y)`, st.total, 162, C.green)}
${row('COMMITS (1Y)', st.commits, 190)}
${row('PULL REQUESTS', st.prs, 218)}
${row('PUBLIC REPOS', st.repos, 246)}
${row('STARS EARNED', st.stars, 274, C.yellow)}
<rect x="424" y="30" width="2" height="${H - 68}" fill="${C.line}"/>
${bitmap(PIX.flame, 452, 30, 3, C.red, { o: '#ff9f1c', y: C.yellow })}
<text x="500" y="46" class="px" font-size="11" fill="${C.white}">STREAK</text>
<text x="500" y="70" class="vt" font-size="21" fill="${C.gray}">current <tspan fill="${C.green}" class="px" font-size="13">${cur}</tspan> days   best <tspan fill="${C.yellow}" class="px" font-size="13">${longest}</tspan></text>
<text x="452" y="122" class="px" font-size="11" fill="${C.green}">SKILL MASTERY</text>
<text x="${W - 34}" y="122" text-anchor="end" class="vt" font-size="17" fill="${C.grayDark}">by code size</text>
${langRows}
<text x="40" y="${H - 26}" class="vt" font-size="16" fill="${C.grayDark}">auto-updated daily // ${year}</text>`;
  return svg(W, H, body, '', `Level ${level} ${cfg.className}. ${st.total} contributions in the last year, ${st.commits} commits, current streak ${cur} days, longest ${longest}. Top languages: ${st.langs.map(l => `${l.name} ${l.pct}%`).join(', ')}`);
}

// ---------------------------------------------------------------- FOOTER
function footer() {
  const W = 840, H = 120;
  const css = `@keyframes sel{0%{opacity:1}50%{opacity:0}}.sel{animation:sel .8s steps(1,end) infinite}`;
  const body = `
<text x="${W / 2}" y="40" text-anchor="middle" class="px" font-size="16" fill="${C.white}">THANKS FOR PLAYING!</text>
<text x="${W / 2 - 110}" y="76" class="px" font-size="11" fill="${C.gray}">CONTINUE?</text>
<g class="sel">${bitmap(PIX.play, W / 2 + 20, 66, 2, C.green)}</g>
<text x="${W / 2 + 36}" y="76" class="px" font-size="11" fill="${C.green}">YES</text>
<text x="${W / 2 + 90}" y="76" class="px" font-size="11" fill="${C.grayDark}">NO</text>
<text x="${W / 2}" y="106" text-anchor="middle" class="vt" font-size="19" fill="${C.grayDark}">(c) ${new Date().getUTCFullYear()} ${esc(cfg.handle)} // INSERT COIN TO COLLABORATE</text>`;
  return svg(W, H, body, css, 'Thanks for playing!');
}

// ---------------------------------------------------------------- ARCADE: shared helpers
const pct = (t, T) => (t / T * 100).toFixed(3) + '%';

// contribution calendar -> grid cells (col = week, row = weekday)
function calendarCells(days) {
  const d = days.slice(-371);
  const first = new Date(d[0].date + 'T00:00:00Z').getUTCDay();
  const cells = d.map((x, i) => ({ date: x.date, n: x.contributionCount, col: Math.floor((i + first) / 7), row: (i + first) % 7 }));
  return { cells, cols: cells[cells.length - 1].col + 1 };
}

// draw a bitmap at (0,0) with no fill -> reusable via <use fill="...">
function defBitmap(id, rows, px) {
  let s = '';
  rows.forEach((r, j) => {
    let i = 0;
    while (i < r.length) {
      if (r[i] !== '#') { i++; continue; }
      let k = i; while (k < r.length && r[k] === '#') k++;
      s += `<rect x="${i * px}" y="${j * px}" width="${(k - i) * px}" height="${px}"/>`;
      i = k;
    }
  });
  return `<g id="${id}" shape-rendering="crispEdges">${s}</g>`;
}
// multi-colour bitmap definition (palette map)
function defBitmapPal(id, rows, px, pal) {
  let s = '';
  rows.forEach((r, j) => {
    let i = 0;
    while (i < r.length) {
      const ch = r[i];
      if (ch === '.' || !pal[ch]) { i++; continue; }
      let k = i; while (k < r.length && r[k] === ch) k++;
      s += `<rect x="${i * px}" y="${j * px}" width="${(k - i) * px}" height="${px}" fill="${pal[ch]}"/>`;
      i = k;
    }
  });
  return `<g id="${id}" shape-rendering="crispEdges">${s}</g>`;
}
const use = (id, x, y, extra = '') => `<use href="#${id}" xlink:href="#${id}" x="${x}" y="${y}"${extra}/>`;

// ---------------------------------------------------------------- ARCADE: CONTRIBUTION INVADERS
const ALIENS = [
  null,
  [['..####..', '.######.', '##.##.##', '########', '.#.##.#.', '#......#'], ['..####..', '.######.', '##.##.##', '########', '..#..#..', '.#....#.']],
  [['#..##..#', '.######.', '##.##.##', '########', '#.#..#.#', '..#..#..'], ['.#.##.#.', '########', '##.##.##', '########', '.#....#.', '#......#']],
  [['#......#', '.#.##.#.', '.######.', '##.##.##', '########', '.##..##.'], ['.#....#.', '..####..', '.######.', '##.##.##', '########', '#.#..#.#']],
  [['..####..', '########', '#.#.#.#.', '########', '.##..##.', '#......#'], ['..####..', '########', '.#.#.#.#', '########', '.##..##.', '.#....#.']],
];
const ALIEN_C = [null, '#0e9a3e', '#2bd55a', '#9dff9d', C.yellow];
const SHIP = ['......#......', '.....###.....', '....#####....', '.###########.', '#############', '##.#######.##', '#...#####...#'];
const BOOM = ['#...#...#', '.#..#..#.', '..#...#..', '##.....##', '..#...#..', '.#..#..#.', '#...#...#'];

function invaders(st) {
  const W = 840, H = 330;
  const { cells, cols } = calendarCells(st.days);
  const max = Math.max(1, ...cells.map(c => c.n));
  const lvl = n => n === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(n / max * 4)));
  const cs = Math.min(14, Math.floor(770 / cols)), gx = Math.round((W - cols * cs) / 2), gy = 70;
  const AP = 1.5; // alien pixel size -> 12 x 9
  const cx = c => gx + c.col * cs + cs / 2, cy = c => gy + c.row * cs + cs / 2;

  // kill order: column by column, bottom alien first
  const targets = cells.filter(c => c.n > 0).sort((a, b) => a.col - b.col || b.row - a.row);
  const n = targets.length;
  const dt = n ? Math.min(0.3, Math.max(0.12, 45 / n)) : 0.3;
  const INTRO = 1.4, OUTRO = 3.2;
  const T = INTRO + n * dt + OUTRO;
  const shipY = 262, shipX0 = W / 2;

  let css = `@keyframes FA{0%{opacity:1}50%{opacity:0}}.FA{animation:FA 1s steps(1,end) infinite}.FB{animation:FA 1s steps(1,end) -.5s infinite}`;
  let aliens = '', dots = '';
  targets.forEach((c, i) => {
    c.hit = INTRO + (i + 1) * dt;
    css += `@keyframes k${i}{0%{opacity:1}${pct(c.hit, T)}{opacity:0}100%{opacity:0}}.k${i}{animation:k${i} ${T}s steps(1,end) infinite}`;
  });
  for (const c of cells) {
    if (c.n === 0) { dots += `<rect x="${cx(c) - 1.5}" y="${cy(c) - 1.5}" width="3" height="3" fill="${C.line}"/>`; continue; }
  }
  const byLvl = { A: '', B: '' };
  targets.forEach((c, i) => {
    const L = lvl(c.n), x = (cx(c) - 6).toFixed(1), y = (cy(c) - 4.5).toFixed(1);
    byLvl.A += use(`al${L}a`, x, y, ` fill="${ALIEN_C[L]}" class="k${i}"`);
    byLvl.B += use(`al${L}b`, x, y, ` fill="${ALIEN_C[L]}" class="k${i}"`);
  });
  aliens = `<g class="FA">${byLvl.A}</g><g class="FB">${byLvl.B}</g>`;

  // ship / bullet / explosion timelines
  const sk = [`0%{transform:translateX(${shipX0}px)}`, `${pct(INTRO, T)}{transform:translateX(${shipX0}px)}`];
  const bk = ['0%{opacity:0}'], ek = ['0%{opacity:0}'];
  let prevX = shipX0;
  targets.forEach((c, i) => {
    const s = INTRO + i * dt, f = s + dt * 0.4, h = INTRO + (i + 1) * dt, x = cx(c);
    sk.push(`${pct(s, T)}{transform:translateX(${prevX.toFixed(1)}px)}`, `${pct(f, T)}{transform:translateX(${x.toFixed(1)}px)}`);
    bk.push(`${pct(f - 0.002, T)}{opacity:0;transform:translate(${x.toFixed(1)}px,${shipY - 6}px)}`,
      `${pct(f, T)}{opacity:1;transform:translate(${x.toFixed(1)}px,${shipY - 6}px)}`,
      `${pct(h - 0.002, T)}{opacity:1;transform:translate(${x.toFixed(1)}px,${(cy(c) + 4).toFixed(1)}px)}`,
      `${pct(h, T)}{opacity:0;transform:translate(${x.toFixed(1)}px,${(cy(c) + 4).toFixed(1)}px)}`);
    const e1 = Math.min(h + Math.max(dt * 0.8, 0.15), T - 0.01);
    ek.push(`${pct(h - 0.002, T)}{opacity:0;transform:translate(${x.toFixed(1)}px,${cy(c).toFixed(1)}px)}`,
      `${pct(h, T)}{opacity:1;transform:translate(${x.toFixed(1)}px,${cy(c).toFixed(1)}px)}`,
      `${pct(e1, T)}{opacity:1;transform:translate(${x.toFixed(1)}px,${cy(c).toFixed(1)}px)}`,
      `${pct(e1 + 0.002, T)}{opacity:0;transform:translate(${x.toFixed(1)}px,${cy(c).toFixed(1)}px)}`);
    prevX = x;
  });
  sk.push(`${pct(T - OUTRO + 0.6, T)}{transform:translateX(${prevX.toFixed(1)}px)}`, `${pct(T - 0.3, T)}{transform:translateX(${shipX0}px)}`, `100%{transform:translateX(${shipX0}px)}`);
  bk.push('100%{opacity:0}'); ek.push('100%{opacity:0}');
  css += `@keyframes SHIP{${sk.join('')}}.SHIP{animation:SHIP ${T}s linear infinite}
@keyframes BUL{${bk.join('')}}.BUL{opacity:0;animation:BUL ${T}s linear infinite}
@keyframes EXP{${ek.join('')}}.EXP{opacity:0;animation:EXP ${T}s linear infinite}
@keyframes RDY{0%{opacity:1}${pct(INTRO, T)}{opacity:0}100%{opacity:0}}.RDY{animation:RDY ${T}s steps(1,end) infinite}
@keyframes CLR{0%{opacity:0}${pct(T - OUTRO + 0.4, T)}{opacity:1}${pct(T - 0.2, T)}{opacity:0}100%{opacity:0}}.CLR{opacity:0;animation:CLR ${T}s steps(1,end) infinite}`;

  // legend thresholds per level
  const lo = l => Math.floor((l - 1) / 4 * max) + 1;
  const legend = [1, 2, 3, 4].filter(l => l === 1 || lo(l) > lo(l - 1)).map((l, i) => {
    const x = 250 + i * 92;
    return `${use(`al${l}a`, x, 300, ` fill="${ALIEN_C[l]}"`)}<text x="${x + 18}" y="${309}" class="vt" font-size="18" fill="${C.gray}">${lo(l)}+</text>`;
  }).join('');
  const best = Math.max(0, ...cells.map(c => c.n));
  const defs = [1, 2, 3, 4].map(l => defBitmap(`al${l}a`, ALIENS[l][0], AP) + defBitmap(`al${l}b`, ALIENS[l][1], AP)).join('') +
    defBitmap('ship', SHIP, 2) + defBitmap('boom', BOOM, 2);

  const body = `<defs>${defs}</defs>
${pixelBox(0, 0, W - 8, H - 8, { fill: C.deep, stroke: C.green })}
<rect x="8" y="8" width="${W - 24}" height="${H - 24}" fill="url(#scan)" opacity=".5"/>
${Array.from({ length: 40 }, (_, i) => `<rect x="${(i * 97) % 800 + 16}" y="${(i * 53) % 230 + 50}" width="2" height="2" fill="#ffffff" opacity="${0.15 + (i % 4) * 0.1}"/>`).join('')}
<text x="26" y="34" class="px" font-size="9" fill="${C.green}">SCORE</text>
<text x="26" y="52" class="px" font-size="12" fill="${C.white}">${String(st.total).padStart(6, '0')}</text>
<text x="${W / 2 - 4}" y="34" text-anchor="middle" class="px" font-size="9" fill="${C.green}">BEST DAY</text>
<text x="${W / 2 - 4}" y="52" text-anchor="middle" class="px" font-size="12" fill="${C.white}">${String(best).padStart(3, '0')}</text>
<text x="${W - 34}" y="34" text-anchor="end" class="px" font-size="9" fill="${C.green}">WAVE</text>
<text x="${W - 34}" y="52" text-anchor="end" class="px" font-size="12" fill="${C.white}">${new Date().getUTCFullYear()}</text>
${dots}
${aliens}
<g class="EXP"><use href="#boom" xlink:href="#boom" x="-9" y="-7" fill="${C.yellow}"/></g>
<g class="BUL"><rect x="-1.5" y="-8" width="3" height="10" fill="${C.white}"/></g>
<g class="SHIP"><use href="#ship" xlink:href="#ship" x="-13" y="${shipY}" fill="${C.green}"/></g>
<rect x="16" y="282" width="${W - 40}" height="2" fill="${C.green}"/>
<text x="26" y="310" class="px" font-size="9" fill="${C.gray}">LIVES</text>
${[0, 1, 2].map(i => `<use href="#ship" xlink:href="#ship" x="${80 + i * 34}" y="${297}" fill="${C.green}" transform="scale(1)"/>`).join('')}
${legend}
<text x="${W - 34}" y="310" text-anchor="end" class="px" font-size="9" fill="${C.gray}">ALIENS ${String(n).padStart(3, '0')}</text>
<g class="RDY"><rect x="${W / 2 - 150}" y="170" width="292" height="44" fill="${C.deep}"/><text x="${W / 2 - 4}" y="200" text-anchor="middle" class="px" font-size="14" fill="${C.yellow}">PLAYER 1  READY</text></g>
<g class="CLR"><rect x="${W / 2 - 200}" y="140" width="392" height="84" fill="${C.deep}" stroke="${C.green}" stroke-width="3"/>
<text x="${W / 2 - 4}" y="176" text-anchor="middle" class="px" font-size="16" fill="${C.green}">WAVE CLEARED!</text>
<text x="${W / 2 - 4}" y="206" text-anchor="middle" class="vt" font-size="22" fill="${C.text}">${st.total} contributions destroyed</text></g>`;
  return svg(W, H, body, css, `Contribution Invaders: ${n} active days of the last year shown as aliens, ${st.total} contributions in total.`);
}

// ---------------------------------------------------------------- ARCADE: PLATFORMER (WORLD 2026)
const HERO_PAL = { h: '#16110e', H: '#4a3628', s: '#d8a074', S: '#a8744e', e: '#16110e', n: '#22325c', w: '#e5e7eb', g: '#8a90a0', p: '#141414', b: '#5a3a22' };
const HERO_TOP = ['...hhhhhh...', '..hhhhhhhh..', '.hhhHHhhhhh.', '.hhhhhhhhhhh', '.hhshhhhshhh', '.hsessssesh.', '..sssssssS..', '...ssSSss...', '..gnnnnnng..', '.gnnnwnnnng.', '.snnnnnnnns.', '.snnnnnnnns.', '..pppppppp..'];
const HERO_A = [...HERO_TOP, '..ppp..ppp..', '..pp....pp..', '.bbb....bbb.'];
const HERO_B = [...HERO_TOP, '....pppp....', '....pppp....', '...bbbbbb...'];
const COIN_A = ['.####.', '##..##', '#.##.#', '#.##.#', '##..##', '.####.'];
const COIN_B = ['..##..', '.#..#.', '.#..#.', '.#..#.', '.#..#.', '..##..'];
const FLAG = ['##########', '###....###', '##.#..#.##', '##......##', '##.####.##', '###....###', '##########'];

function platformer(st) {
  const W = 840, H = 340, TILE = 16, CW = 32, BASE = 280, HP = 2;
  const { cells, cols } = calendarCells(st.days);
  const weeks = Array.from({ length: cols }, (_, c) => {
    const cs = cells.filter(x => x.col === c);
    return { total: cs.reduce((a, x) => a + x.n, 0), active: cs.filter(x => x.n > 0).length, date: cs[0].date };
  });
  const max = Math.max(1, ...weeks.map(w => w.total));
  weeks.forEach((w, i) => {
    w.lvl = w.total === 0 ? 0 : Math.min(4, Math.max(1, Math.ceil(w.total / max * 4)));
    w.top = BASE - w.lvl * TILE;
  });
  weeks.forEach((w, i) => { w.pit = w.total === 0 && i > 0 && i < cols - 1 && weeks[i - 1].total > 0 && weeks[i + 1].total > 0; });
  const LEAD = 3; // flat columns before week 0
  const wx = i => (i + LEAD) * CW;
  const worldW = (cols + LEAD + 7) * CW;
  const poleCol = cols + 2;
  const heroW = 12 * HP, heroH = 16 * HP;

  // ---------- path of the hero: stops [time, x, y]
  const INTRO = 1.6, dt = 0.3, OUTRO = 3.6;
  const stops = [];
  let t = INTRO;
  const pos = (i, top) => [wx(i) + (CW - heroW) / 2, top - heroH];
  stops.push([0, ...pos(-LEAD, BASE)], [INTRO, ...pos(-1, BASE)]);
  const colTop = i => i < 0 ? BASE : i >= cols ? BASE : weeks[i].top;
  const arrive = [];
  let i = 0, prevTop = BASE, prevX = pos(-1, BASE)[0];
  while (i < cols) {
    const w = weeks[i];
    let next = i, span = 1;
    if (w.pit) { next = i + 1; span = 2; }
    const top = colTop(next);
    const [x1, y1] = pos(next, top);
    const y0 = prevTop - heroH, t0 = t, t1 = t + dt * span;
    if (top !== prevTop || span > 1) {
      const up = top < prevTop;
      const peak = span > 1 ? Math.min(prevTop, top) - heroH - 40 : up ? top - heroH - 18 : prevTop - heroH - 6;
      for (const u of [0.2, 0.4, 0.6, 0.8]) {
        const x = prevX + (x1 - prevX) * u;
        const lin = y0 + (y1 - y0) * u;
        const arc = lin - (lin - peak) * 4 * u * (1 - u) * 1.0;
        stops.push([t0 + (t1 - t0) * u, x, Math.min(arc, lin)]);
      }
    }
    stops.push([t1, x1, y1]);
    arrive[i] = t0 + dt * 0.5; if (span > 1) arrive[next] = t1;
    t = t1; prevTop = top; prevX = x1; i = next + 1;
  }
  // walk to the flag pole
  const poleX = wx(poleCol) + CW / 2;
  const tPole = t + dt * 2.5;
  stops.push([tPole, poleX - heroW - 2, BASE - heroH]);
  const T = tPole + OUTRO;
  stops.push([T - 0.01, poleX - heroW - 2, BASE - heroH]);

  // camera follows the hero
  const camX = x => Math.max(0, Math.min(worldW - W, x - 300));
  const kf = (name, fn) => `@keyframes ${name}{${stops.map(([tt, x, y]) => `${pct(tt, T)}{transform:${fn(x, y)}}`).join('')}100%{transform:${fn(stops[0][1], stops[0][2])}}}`;
  let css = kf('HERO', (x, y) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`) + `.HERO{animation:HERO ${T}s linear infinite}` +
    kf('CAM', x => `translateX(${(-camX(x)).toFixed(1)}px)`) + `.CAM{animation:CAM ${T}s linear infinite}` +
    kf('PAR', x => `translateX(${(-camX(x) * 0.35).toFixed(1)}px)`) + `.PAR{animation:PAR ${T}s linear infinite}` +
    `@keyframes WK{0%{opacity:1}50%{opacity:0}}.WA{animation:WK .3s steps(1,end) infinite}.WB{animation:WK .3s steps(1,end) -.15s infinite}
.CA{animation:WK .6s steps(1,end) infinite}.CB{animation:WK .6s steps(1,end) -.3s infinite}
@keyframes INT{0%{opacity:1}${pct(INTRO - 0.2, T)}{opacity:0}100%{opacity:0}}.INT{animation:INT ${T}s steps(1,end) infinite}
@keyframes FLG{0%{transform:translateY(0)}${pct(tPole, T)}{transform:translateY(0)}${pct(tPole + 1, T)}{transform:translateY(118px)}100%{transform:translateY(118px)}}.FLG{animation:FLG ${T}s linear infinite}
@keyframes WIN{0%{opacity:0}${pct(tPole + 0.9, T)}{opacity:1}${pct(T - 0.15, T)}{opacity:0}100%{opacity:0}}.WIN{opacity:0;animation:WIN ${T}s steps(1,end) infinite}`;

  // ---------- world
  let ground = '', coins = '', months = '', qblocks = '';
  const gTop = BASE;
  // lead-in & tail floors
  ground += `<rect x="0" y="${gTop}" width="${LEAD * CW}" height="${H - gTop}" fill="url(#brick)"/><rect x="0" y="${gTop}" width="${LEAD * CW}" height="4" fill="${C.green}"/>`;
  ground += `<rect x="${wx(cols)}" y="${gTop}" width="${worldW - wx(cols)}" height="${H - gTop}" fill="url(#brick)"/><rect x="${wx(cols)}" y="${gTop}" width="${worldW - wx(cols)}" height="4" fill="${C.green}"/>`;
  let lastMonth = '';
  weeks.forEach((w, i) => {
    const x = wx(i);
    if (!w.pit) {
      ground += `<rect x="${x}" y="${w.top}" width="${CW}" height="${H - w.top}" fill="url(#brick)"/><rect x="${x}" y="${w.top}" width="${CW}" height="4" fill="${w.lvl ? C.green : '#0b7a2e'}"/>`;
      if (w.lvl >= 3) ground += `<rect x="${x}" y="${w.top}" width="2" height="${(w.lvl) * TILE}" fill="#000" opacity=".25"/>`;
    } else {
      ground += `<rect x="${x}" y="${gTop + 6}" width="${CW}" height="${H - gTop}" fill="#000"/>`;
    }
    // coins: one per active day (max 3) above the column
    const k = Math.min(3, w.active);
    if (k && arrive[i] !== undefined) {
      const coinT = arrive[i];
      css += `@keyframes c${i}{0%{opacity:1}${pct(coinT, T)}{opacity:0}100%{opacity:0}}.c${i}{animation:c${i} ${T}s steps(1,end) infinite}`;
      let g = '';
      for (let j = 0; j < k; j++) {
        const cy = w.top - 22 - j * 16, cx = x + CW / 2 - 6;
        g += `<g class="CA">${use('coinA', cx, cy, ` fill="${C.yellow}"`)}</g><g class="CB">${use('coinB', cx, cy, ` fill="${C.yellow}"`)}</g>`;
      }
      coins += `<g class="c${i}">${g}</g>`;
    }
    // ? blocks over the biggest weeks
    if (w.lvl === 4) qblocks += `<g transform="translate(${x + 8} ${w.top - 96})">${use('qblock', 0, 0)}</g>`;
    const m = new Date(w.date + 'T00:00:00Z').toLocaleString('en', { month: 'short', timeZone: 'UTC' }).toUpperCase();
    if (m !== lastMonth) { months += `<rect x="${x}" y="${H - 22}" width="2" height="8" fill="${C.green}"/><text x="${x + 5}" y="${H - 12}" class="vt" font-size="16" fill="${C.text}">${m}</text>`; lastMonth = m; }
  });
  // flag pole + castle
  const pole = `<rect x="${poleX - 2}" y="${gTop - 150}" width="4" height="150" fill="${C.text}"/><rect x="${poleX - 5}" y="${gTop - 158}" width="10" height="10" fill="${C.yellow}"/>
<g class="FLG">${use('flag', poleX - 22, gTop - 146, '')}</g>
<g transform="translate(${poleX + 60} ${gTop - 80})"><rect width="96" height="80" fill="url(#brick)"/><rect x="0" y="-16" width="16" height="16" fill="url(#brick)"/><rect x="32" y="-16" width="16" height="16" fill="url(#brick)"/><rect x="64" y="-16" width="16" height="16" fill="url(#brick)"/><rect x="80" y="-16" width="16" height="16" fill="url(#brick)"/><rect x="36" y="40" width="24" height="40" fill="#000"/><rect x="40" y="16" width="16" height="12" fill="${C.yellow}" opacity=".85"/></g>`;
  // parallax hills & stars
  const hills = Array.from({ length: 14 }, (_, k) => {
    const hx = k * 150 - 40, hh = 40 + (k * 37) % 50;
    let s = '';
    for (let r = 0; r < hh; r += 8) { const w = 24 + r * 2.4; s += `<rect x="${hx - w / 2}" y="${BASE - hh + r}" width="${w}" height="8" fill="#0f2a46"/>`; }
    return s;
  }).join('');
  const stars = Array.from({ length: 50 }, (_, k) => `<rect x="${(k * 131) % (W * 2)}" y="${(k * 61) % 150 + 40}" width="2" height="2" fill="#fff" opacity="${0.15 + (k % 5) * 0.12}"/>`).join('');

  const defs = defBitmapPal('heroA', HERO_A, HP, HERO_PAL) + defBitmapPal('heroB', HERO_B, HP, HERO_PAL) +
    defBitmap('coinA', COIN_A, 2) + defBitmap('coinB', COIN_B, 2) + defBitmapPal('flag', FLAG.map(r => r.replace(/#/g, 'g').replace(/\./g, 'd')), 2, { g: C.green, d: C.deep }) +
    `<g id="qblock" shape-rendering="crispEdges"><rect width="16" height="16" fill="${C.yellow}"/><rect width="16" height="2" fill="#fff3a0"/><rect y="14" width="16" height="2" fill="#a8861a"/>
<rect x="6" y="3" width="4" height="2" fill="#7a5c00"/><rect x="10" y="5" width="2" height="2" fill="#7a5c00"/><rect x="8" y="7" width="2" height="2" fill="#7a5c00"/><rect x="7" y="11" width="2" height="2" fill="#7a5c00"/></g>
<pattern id="brick" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#123a24"/><rect width="16" height="1" fill="#0a2416"/><rect y="8" width="16" height="1" fill="#0a2416"/><rect x="0" width="1" height="8" fill="#0a2416"/><rect x="8" y="8" width="1" height="8" fill="#0a2416"/><rect x="1" y="1" width="6" height="1" fill="#1f5a37"/><rect x="9" y="9" width="6" height="1" fill="#1f5a37"/></pattern>`;

  const body = `<defs>${defs}</defs>
<clipPath id="vp"><rect x="8" y="8" width="${W - 24}" height="${H - 24}"/></clipPath>
${pixelBox(0, 0, W - 8, H - 8, { fill: '#071226', stroke: C.green })}
<g clip-path="url(#vp)">
<g class="PAR">${stars}${hills}</g>
<g class="CAM">${ground}${months}${qblocks}${coins}${pole}
<g class="HERO"><g class="WA">${use('heroA', 0, 0)}</g><g class="WB">${use('heroB', 0, 0)}</g></g></g>
</g>
<rect x="8" y="8" width="${W - 24}" height="42" fill="${C.deep}" opacity=".7"/>
<text x="26" y="26" class="px" font-size="9" fill="${C.green}">${esc(cfg.name.toUpperCase())}</text>
<text x="26" y="42" class="px" font-size="10" fill="${C.white}">${String(st.total * 100).padStart(6, '0')}</text>
${use('coinA', 230, 22, ` fill="${C.yellow}"`)}<text x="248" y="34" class="px" font-size="10" fill="${C.white}">x${String(st.days.filter(d => d.contributionCount > 0).length).padStart(2, '0')}</text>
<text x="470" y="26" class="px" font-size="9" fill="${C.green}">WORLD</text>
<text x="470" y="42" class="px" font-size="10" fill="${C.white}">${new Date().getUTCFullYear()}</text>
<text x="${W - 34}" y="26" text-anchor="end" class="px" font-size="9" fill="${C.green}">TIME</text>
<text x="${W - 34}" y="42" text-anchor="end" class="px" font-size="10" fill="${C.white}">365</text>
<g class="INT"><rect x="8" y="8" width="${W - 24}" height="${H - 24}" fill="#000"/>
<text x="${W / 2 - 4}" y="${H / 2 - 20}" text-anchor="middle" class="px" font-size="16" fill="${C.white}">WORLD ${new Date().getUTCFullYear()}</text>
<g transform="translate(${W / 2 - 50} ${H / 2})">${use('heroA', 0, 0)}</g><text x="${W / 2 - 14}" y="${H / 2 + 22}" class="px" font-size="12" fill="${C.white}">x 3</text>
<text x="${W / 2 - 4}" y="${H / 2 + 70}" text-anchor="middle" class="vt" font-size="19" fill="${C.gray}">1 column = 1 week of commits. Higher = busier week. Gaps = weeks off.</text></g>
<g class="WIN"><rect x="${W / 2 - 190}" y="96" width="372" height="76" fill="${C.deep}" stroke="${C.green}" stroke-width="3"/>
<text x="${W / 2 - 4}" y="130" text-anchor="middle" class="px" font-size="16" fill="${C.green}">STAGE CLEAR!</text>
<text x="${W / 2 - 4}" y="158" text-anchor="middle" class="vt" font-size="21" fill="${C.text}">${weeks.filter(w => w.total).length} active weeks / ${st.total} contributions</text></g>`;
  return svg(W, H, body, css, `Platformer: Novendri runs through ${cols} weeks of contributions, ${st.total} contributions in the last year.`);
}

// ---------------------------------------------------------------- BOSS QUEST (wide card with a live YOLO aquarium)
const FISH = ['...ddddddddd...', '.ddbbbbbbbbbbd.', 'dddbdbdbdbbbbeb', 'dbdbbbbbbbbbbbb', '.ddlllllllllld.', '...ddddddddd...'];
const FISH_PAL = { d: '#2e2418', b: '#7a6440', l: '#c9b183', e: '#ffffff' };
const DEAD_PAL = { d: '#5a5448', b: '#a39a86', l: '#d8d0bf', e: '#ff4d4d' };

function bossQuestCard(q) {
  const W = 840, H = 330;
  const TX = 430, TY = 48, TW = W - TX - 30, TH = 214; // tank
  const SAND = TY + TH - 18;
  const FP = 3, fw = 15 * FP, fh = 6 * FP;
  let css = '';

  // ---- left: quest info
  const desc = wrap(q.desc, 50);
  let chipX = 24; const chips = q.tags.map(t => {
    const w = wVT(t, 17) + 16; const s = `<rect x="${chipX}" y="${H - 84}" width="${w}" height="24" fill="${C.greenDim}" stroke="${C.green}" stroke-width="1.5"/><text x="${chipX + 8}" y="${H - 66}" class="vt" font-size="17" fill="${C.green}">${esc(t)}</text>`;
    chipX += w + 8; return s;
  }).join('');

  // ---- right: aquarium
  const water = [0, 1, 2, 3, 4, 5].map(i => `<rect x="${TX}" y="${TY + i * (TH / 6)}" width="${TW}" height="${TH / 6 + 1}" fill="${['#0b3b5c', '#0a3554', '#09304c', '#082a44', '#07253d', '#062036'][i]}"/>`).join('');
  const sand = Array.from({ length: Math.ceil(TW / 6) }, (_, i) => `<rect x="${TX + i * 6}" y="${SAND + ((i * 7) % 3) * 2}" width="6" height="${TY + TH - SAND}" fill="${i % 3 ? '#8a7448' : '#a08a5a'}"/>`).join('');
  // seaweed, two frames
  const weed = (x, h, f) => Array.from({ length: h }, (_, k) => `<rect x="${x + ((k + f) % 4 < 2 ? 0 : 3)}" y="${SAND - (k + 1) * 6}" width="5" height="6" fill="${k % 2 ? '#1f9e4a' : '#15803a'}"/>`).join('');
  const weeds = [[TX + 16, 9], [TX + 30, 6], [TX + TW - 40, 11], [TX + TW - 24, 7], [TX + 180, 5]];
  css += `@keyframes WF{0%{opacity:1}50%{opacity:0}}.W1{animation:WF 1.6s steps(1,end) infinite}.W2{animation:WF 1.6s steps(1,end) -.8s infinite}`;
  const weedSvg = `<g class="W1">${weeds.map(([x, h]) => weed(x, h, 0)).join('')}</g><g class="W2">${weeds.map(([x, h]) => weed(x, h, 2)).join('')}</g>`;
  // bubbles
  css += `@keyframes BB{0%{transform:translateY(0);opacity:0}10%{opacity:.8}90%{opacity:.8}100%{transform:translateY(-${TH - 40}px);opacity:0}}`;
  const bubbles = [[TX + 60, 0], [TX + 64, 1.3], [TX + 250, 0.6], [TX + 330, 2.1], [TX + 140, 3]].map(([x, d], i) =>
    `<rect x="${x}" y="${SAND - 6}" width="${4 + (i % 2) * 2}" height="${4 + (i % 2) * 2}" fill="none" stroke="#9fe7ff" stroke-width="1.5" style="animation:BB ${3.2 + i * 0.4}s linear -${d}s infinite"/>`).join('');

  // live fish with YOLO boxes
  const lanes = [
    { y: TY + 112, x0: TX + 40, x1: TX + TW - 60, d: 9, ph: 0, conf: '0.94' },
    { y: TY + 148, x0: TX + 60, x1: TX + TW - 45, d: 12, ph: 5, conf: '0.91' },
    { y: TY + 183, x0: TX + 34, x1: TX + TW - 70, d: 10, ph: 2.5, conf: '0.97' },
  ];
  let fish = '';
  lanes.forEach((L, i) => {
    css += `@keyframes S${i}{0%{transform:translate(${L.x0}px,${L.y}px)}25%{transform:translate(${(L.x0 + L.x1) / 2}px,${L.y - 3}px)}49%{transform:translate(${L.x1}px,${L.y}px)}51%{transform:translate(${L.x1}px,${L.y}px)}75%{transform:translate(${(L.x0 + L.x1) / 2}px,${L.y + 3}px)}99%{transform:translate(${L.x0}px,${L.y}px)}100%{transform:translate(${L.x0}px,${L.y}px)}}
.S${i}{animation:S${i} ${L.d}s ease-in-out -${L.ph}s infinite}
@keyframes F${i}{0%{transform:scaleX(1)}50%{transform:scaleX(-1)}}.F${i}{animation:F${i} ${L.d}s steps(1,end) -${L.ph}s infinite}`;
    const label = `ikan_hidup ${L.conf}`, lw = wVT(label, 15) + 8;
    fish += `<g class="S${i}"><g class="F${i}">${use('fishL', -fw / 2, -fh / 2)}</g>
<rect x="${-fw / 2 - 5}" y="${-fh / 2 - 5}" width="${fw + 10}" height="${fh + 10}" fill="none" stroke="${C.green}" stroke-width="2"/>
<rect x="${-fw / 2 - 5}" y="${-fh / 2 - 19}" width="${lw}" height="14" fill="${C.green}"/>
<text x="${-fw / 2 - 1}" y="${-fh / 2 - 8}" class="vt" font-size="15" fill="${C.deep}">${label}</text></g>`;
  });
  // dead fish drifting at the surface
  css += `@keyframes DF{0%{transform:translate(${TX + 250}px,${TY + 46}px)}50%{transform:translate(${TX + 200}px,${TY + 48}px)}100%{transform:translate(${TX + 250}px,${TY + 46}px)}}.DF{animation:DF 11s ease-in-out infinite}`;
  const dl = 'ikan_mati 0.88', dlw = wVT(dl, 15) + 8;
  fish += `<g class="DF"><g transform="scale(1 -1)">${use('fishD', -fw / 2, -fh / 2)}</g>
<rect x="${-fw / 2 - 5}" y="${-fh / 2 - 5}" width="${fw + 10}" height="${fh + 10}" fill="none" stroke="${C.red}" stroke-width="2"/>
<rect x="${-fw / 2 - 5}" y="${fh / 2 + 5}" width="${dlw}" height="14" fill="${C.red}"/>
<text x="${-fw / 2 - 1}" y="${fh / 2 + 16}" class="vt" font-size="15" fill="#fff">${dl}</text></g>`;

  // camera HUD
  css += `@keyframes SC{0%{transform:translateY(0)}100%{transform:translateY(${TH - 4}px)}}.SC{animation:SC 2.8s linear infinite}`;
  const br = (x, y, sx, sy) => `<path d="M${x} ${y + sy * 14}V${y}H${x + sx * 14}" fill="none" stroke="${C.green}" stroke-width="3" transform=""/>`;
  const hud = `${br(TX + 6, TY + 6, 1, 1)}${br(TX + TW - 6, TY + 6, -1, 1)}${br(TX + 6, TY + TH - 6, 1, -1)}${br(TX + TW - 6, TY + TH - 6, -1, -1)}
<g class="SC"><rect x="${TX}" y="${TY}" width="${TW}" height="2" fill="${C.green}" opacity=".45"/><rect x="${TX}" y="${TY - 10}" width="${TW}" height="10" fill="${C.green}" opacity=".06"/></g>
<rect x="${TX + 24}" y="${TY + 12}" width="8" height="8" fill="${C.red}" class="blink"/>
<text x="${TX + 38}" y="${TY + 21}" class="vt" font-size="16" fill="${C.text}">REC  CAM-01 // YOLO NCNN</text>
<rect x="${TX + TW - 150}" y="${TY + 8}" width="138" height="20" fill="${C.deep}" opacity=".85"/>
<text x="${TX + TW - 142}" y="${TY + 23}" class="vt" font-size="17" fill="${C.green}">HIDUP 03</text>
<text x="${TX + TW - 70}" y="${TY + 23}" class="vt" font-size="17" fill="${C.red}">MATI 01</text>`;

  // sensor panel with cycling values
  const sets = [['27.4', '7.1', '6.8', '12'], ['27.6', '7.2', '6.6', '14'], ['27.3', '7.0', '6.9', '11']];
  css += sets.map((_, i) => `@keyframes V${i}{0%{opacity:${i === 0 ? 1 : 0}}${i ? `${(i / 3 * 100).toFixed(2)}%{opacity:1}` : ''}${((i + 1) / 3 * 100).toFixed(2)}%{opacity:0}100%{opacity:0}}.V${i}{opacity:${i === 0 ? 1 : 0};animation:V${i} 7.5s steps(1,end) infinite}`).join('');
  const sensors = [['SUHU', '°C'], ['pH', ''], ['DO', 'mg/L'], ['NTU', '']];
  const sw = TW / 4;
  const sensorSvg = sensors.map(([k], j) => {
    const x = TX + j * sw;
    return `<rect x="${x + 2}" y="${TY + TH + 8}" width="${sw - 4}" height="44" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>
<text x="${x + 10}" y="${TY + TH + 24}" class="px" font-size="7" fill="${C.gray}">${k}</text>`;
  }).join('') + sets.map((vals, i) => `<g class="V${i}">${vals.map((v, j) => `<text x="${TX + j * sw + 10}" y="${TY + TH + 45}" class="px" font-size="11" fill="${j === 3 ? C.blue : C.white}">${v}<tspan class="vt" font-size="15" fill="${C.gray}">${sensors[j][1] ? ' ' + sensors[j][1] : j === 3 ? ' JERNIH' : ''}</tspan></text>`).join('')}</g>`).join('');

  const defs = defBitmapPal('fishL', FISH, FP, FISH_PAL) + defBitmapPal('fishD', FISH, FP, DEAD_PAL);
  const body = `<defs>${defs}<clipPath id="tank"><rect x="${TX}" y="${TY}" width="${TW}" height="${TH}"/></clipPath></defs>
${pixelBox(0, 0, W - 8, H - 8, { fill: C.deep, stroke: C.yellow })}
<rect x="8" y="8" width="${W - 24}" height="${H - 24}" fill="url(#scan)" opacity=".45"/>
<rect x="22" y="20" width="132" height="20" fill="${C.yellow}"/>
<text x="30" y="35" class="px" font-size="9" fill="${C.deep}">BOSS QUEST</text>
<text x="166" y="35" class="px" font-size="9" fill="${C.green}">QUEST ${esc(q.id)}</text>
<g class="blink"><text x="${TX - 18}" y="35" text-anchor="end" class="px" font-size="9" fill="${C.yellow}">S-RANK</text></g>
<rect x="24" y="56" width="56" height="56" fill="${C.panel}" stroke="${C.line}" stroke-width="2"/>
${bitmap(PIX.fish, 28, 60, 4, C.yellow)}
<text x="94" y="82" class="px" font-size="16" fill="${C.white}">${esc(q.title)}</text>
<text x="94" y="106" class="vt" font-size="19" fill="${C.yellow}">${esc(q.subtitle)}</text>
${desc.slice(0, 6).map((l, i) => `<text x="24" y="${142 + i * 21}" class="vt" font-size="19" fill="${C.gray}">${esc(l)}</text>`).join('')}
${chips}
${bitmap(PIX.play, 24, H - 46, 2, C.yellow)}
<text x="40" y="${H - 35}" class="px" font-size="9" fill="${C.yellow}">VIEW QUEST</text>
<text x="${TX - 22}" y="${H - 35}" text-anchor="end" class="vt" font-size="17" fill="${C.grayDark}">github/${esc(q.repo)}</text>
<g clip-path="url(#tank)">${water}${weedSvg}${sand}${bubbles}${fish}</g>
<rect x="${TX}" y="${TY}" width="${TW}" height="${TH}" fill="url(#scan)" opacity=".35"/>
${hud}
<rect x="${TX}" y="${TY}" width="${TW}" height="${TH}" fill="none" stroke="${C.green}" stroke-width="3"/>
${sensorSvg}`;
  return svg(W, H, body, css, `Boss quest ${q.id}: ${q.title} - ${q.subtitle}. ${q.desc}`);
}

// ---------------------------------------------------------------- BUILD
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const write = (f, s) => { fs.writeFileSync(path.join(OUT, f), s); console.log(`  ${f.padEnd(26)} ${(s.length / 1024).toFixed(1)} KB`); };
  write('header.svg', header());
  write('title-profile.svg', sectionTitle('NPC FOUND', 'PLAYER PROFILE', 'Press A to talk. Who is this traveler?', 'chest'));
  write('title-stats.svg', sectionTitle('SYSTEM ONLINE', 'PLAYER STATS', 'Live statistics, refreshed every day by GitHub Actions.', 'chart'));
  write('title-inventory.svg', sectionTitle('SYSTEM ONLINE', 'SKILL INVENTORY', 'Equipped items, abilities and passive skills.', 'sword'));
  write('title-quests.svg', sectionTitle('SYSTEM ONLINE', 'ACTIVE QUESTS', 'Mission logs of completed projects. Click a card to open it.', 'trophy'));
  write('title-arcade.svg', sectionTitle('INSERT COIN', 'ARCADE ZONE', 'Three minigames played on my real contribution graph.', 'snake'));
  write('dialogue.svg', dialogue());
  write('inventory.svg', inventory());
  cfg.socials.forEach(s => write(`btn-${s.label.toLowerCase()}.svg`, socialButton(s)));
  cfg.quests.forEach(q => write(`quest-${q.id}.svg`, q.boss ? bossQuestCard(q) : questCard(q)));
  write('footer.svg', footer());
  try {
    const st = await fetchStats();
    write('stats.svg', statsCard(st));
    write('invaders.svg', invaders(st));
    write('platformer.svg', platformer(st));
  } catch (e) {
    console.warn('! stats skipped:', e.message);
    if (!fs.existsSync(path.join(OUT, 'stats.svg'))) write('stats.svg', svg(840, 80, `<text x="20" y="48" class="px" font-size="12" fill="${C.gray}">STATS LOADING... (run the workflow)</text>`, '', 'Stats loading'));
  }
}
main();
