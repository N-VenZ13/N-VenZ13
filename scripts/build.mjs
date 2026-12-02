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

const b64 = f => fs.readFileSync(path.join(ROOT, 'assets/fonts', f)).toString('base64');
const FONT_CSS = `@font-face{font-family:'Press Start 2P';src:url(data:font/woff2;base64,${b64('press-start-2p.woff2')}) format('woff2')}
@font-face{font-family:VT323;src:url(data:font/woff2;base64,${b64('vt323.woff2')}) format('woff2')}`;

function fontCss(src) {
  const [px, vt] = FONT_CSS.split('\n');
  return (src.includes('class="px') ? px : '') + (src.includes('class="vt') ? vt : '');
}
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const BASE_CSS = `
.px{font-family:${PX}}.vt{font-family:${VT}}
.blink{animation:blink 1.1s steps(1,end) infinite}
@keyframes blink{0%{opacity:1}50%{opacity:0}}
@media (prefers-reduced-motion: reduce){*{animation:none!important}.cover{display:none}.alt{display:none}}`;

const DEFS = `
<pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="2" fill="#000" opacity=".22"/></pattern>
<pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="${C.line}" stroke-width="1" opacity=".45"/></pattern>`;

function svg(w, h, body, css = '', title = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${fontCss(body + css)}${BASE_CSS}${css}</style>
<defs>${DEFS}</defs>
${body}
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
@keyframes bob{0%{transform:translateY(0)}50%{transform:translateY(-4px)}}.bob{animation:bob 1.2s steps(1,end) infinite}`;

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

<rect x="${fx - 10}" y="${fy + 8}" width="${fw}" height="${fh}" fill="none" stroke="${C.green}" stroke-width="2" opacity=".35" transform="rotate(4 ${fx + fw / 2} ${fy + fh / 2})"/>
<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="${C.panel}"/>
<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="url(#grid)"/>
<clipPath id="fr"><rect x="${fx}" y="${fy}" width="${fw}" height="${fh}"/></clipPath>
<g clip-path="url(#fr)"><g class="bob">${sprite(spX, spY, px)}</g>
<rect x="${fx}" y="${fy + fh - 34}" width="${fw}" height="34" fill="${C.deep}" opacity=".85"/>
<text x="${fx + 12}" y="${fy + fh - 12}" class="px" font-size="9" fill="${C.white}">P1 ${esc(cfg.name.toUpperCase())}</text>
${[0, 1, 2].map(i => bitmap(PIX.heart, fx + fw - 70 + i * 20, fy + fh - 24, 2.2, C.red)).join('')}
</g>
<rect x="${fx}" y="${fy}" width="${fw}" height="${fh}" fill="none" stroke="${C.green}" stroke-width="3"/>
<rect x="${fx - 2}" y="${fy - 14}" width="96" height="20" fill="${C.green}"/>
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
${sprite(36, 60, 2.4, { rows: head })}
<text x="${28 + (pw + 16) / 2}" y="${52 + ph + 40}" text-anchor="middle" class="px" font-size="9" fill="${C.yellow}">${esc(cfg.name.toUpperCase())}</text>
${txt}
<g class="blink">${bitmap(PIX.down, W - 48, H - 32, 3, C.green)}</g>`;
  return svg(W, H, body, css, cfg.dialogue.join(' '));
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
    const days = []; const now = Date.now();
    for (let i = 364; i >= 0; i--) days.push({ date: new Date(now - i * 864e5).toISOString().slice(0, 10), contributionCount: (i % 7 === 3 || i < 6) ? 0 + (i < 6 ? 2 : 0) : (i * 7919) % 5 });
    return {
      login: cfg.username, repos: 14, stars: 9, followers: 12, commits: 412, prs: 18, issues: 6, total: days.reduce((a, d) => a + d.contributionCount, 0), days,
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

// ---------------------------------------------------------------- BUILD
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const write = (f, s) => { fs.writeFileSync(path.join(OUT, f), s); console.log(`  ${f.padEnd(26)} ${(s.length / 1024).toFixed(1)} KB`); };
  write('header.svg', header());
  write('title-profile.svg', sectionTitle('NPC FOUND', 'PLAYER PROFILE', 'Press A to talk. Who is this traveler?', 'chest'));
  write('title-stats.svg', sectionTitle('SYSTEM ONLINE', 'PLAYER STATS', 'Live statistics, refreshed every day by GitHub Actions.', 'chart'));
  write('title-inventory.svg', sectionTitle('SYSTEM ONLINE', 'SKILL INVENTORY', 'Equipped items, abilities and passive skills.', 'sword'));
  write('title-quests.svg', sectionTitle('SYSTEM ONLINE', 'ACTIVE QUESTS', 'Mission logs of completed projects. Click a card to open it.', 'trophy'));
  write('title-snake.svg', sectionTitle('MINIGAME', 'SNAKE.EXE', 'A snake eating my contribution graph.', 'snake'));
  write('dialogue.svg', dialogue());
  write('inventory.svg', inventory());
  cfg.socials.forEach(s => write(`btn-${s.label.toLowerCase()}.svg`, socialButton(s)));
  cfg.quests.forEach(q => write(`quest-${q.id}.svg`, questCard(q)));
  write('footer.svg', footer());
  try {
    write('stats.svg', statsCard(await fetchStats()));
  } catch (e) {
    console.warn('! stats skipped:', e.message);
    if (!fs.existsSync(path.join(OUT, 'stats.svg'))) write('stats.svg', svg(840, 80, `<text x="20" y="48" class="px" font-size="12" fill="${C.gray}">STATS LOADING... (run the workflow)</text>`, '', 'Stats loading'));
  }
}
main();
