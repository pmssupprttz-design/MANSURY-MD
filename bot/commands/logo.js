const sharp = require('sharp');
const { escXml } = require('../util');
const FONT = "DejaVu Sans, Inter, Arial, sans-serif";

// name: [bgFrom, bgTo, textFrom, textTo, strokeColor, glowColor]
const STYLES = {
  neon: ['#05010f', '#1a0533', '#ff3df2', '#00e5ff', '#ffffff', '#ff3df2'],
  fire: ['#120400', '#3a0d00', '#fff200', '#ff3b00', '#7a1500', '#ff6a00'],
  ice: ['#031526', '#0b3a5c', '#ffffff', '#7fdcff', '#bdeaff', '#4fc3f7'],
  snow: ['#0a1a2e', '#1f3a5c', '#ffffff', '#cfe9ff', '#ffffff', '#ffffff'],
  metallic: ['#101010', '#2b2b2b', '#f5f5f5', '#8c8c8c', '#4a4a4a', '#bbbbbb'],
  glitch: ['#000000', '#0a0a14', '#00ffe1', '#ff0055', '#ffffff', '#00ffe1'],
  hacker: ['#000000', '#001a00', '#00ff41', '#00b82e', '#003b0f', '#00ff41'],
  matrix: ['#000000', '#00200a', '#b6ffb6', '#00ff41', '#003b0f', '#00ff41'],
  blackpink: ['#000000', '#1a0010', '#ff4fa3', '#ffd1e8', '#ff4fa3', '#ff4fa3'],
  devil: ['#0a0000', '#2a0000', '#ff1a1a', '#8b0000', '#000000', '#ff0000'],
  purple: ['#0d0221', '#2a0a5e', '#e0aaff', '#9d4edd', '#5a189a', '#c77dff'],
  thunder: ['#02040f', '#0b1030', '#fff8b0', '#ffd400', '#3b3b00', '#ffee58'],
  light: ['#0a0a0a', '#222222', '#ffffff', '#fff3b0', '#ffffff', '#fff3b0'],
  glow: ['#020617', '#0f172a', '#e0f2fe', '#38bdf8', '#0ea5e9', '#38bdf8'],
  sand: ['#3b2a14', '#7a5a2b', '#ffe9b8', '#e0b36a', '#5a3d12', '#ffd27a'],
  leaves: ['#021a06', '#0b3d14', '#d4ff9a', '#4cc94c', '#0b3d14', '#7dff7d'],
  '1917': ['#1a1208', '#3a2a14', '#e8d9b0', '#b59a5a', '#2a1d0a', '#e8d9b0'],
  arena: ['#0b0f1a', '#1c2a4a', '#ffffff', '#ffb703', '#023047', '#ffb703'],
  impressive: ['#0f0c29', '#302b63', '#ffffff', '#f093fb', '#24243e', '#f5576c'],
  grafiti: ['#111111', '#2a2a2a', '#ffee00', '#ff2e63', '#000000', '#ffee00'],
  avenger: ['#050816', '#0a1a3f', '#e8eefc', '#d4af37', '#8b0000', '#d4af37'],
  marvel: ['#e62429', '#8b0d11', '#ffffff', '#ffffff', '#000000', '#000000'],
  slice: ['#14001f', '#3b0764', '#ffffff', '#f472b6', '#ffffff', '#f472b6'],
  gitch1: ['#000', '#101018', '#ff00c8', '#00f0ff', '#ffffff', '#ff00c8'],
  glitch2: ['#050505', '#151515', '#ffffff', '#ff2a2a', '#00d9ff', '#ff2a2a'],
};

// extra palettes: gfx … gfx12 are generated from a hue wheel
const hsl = (h, sat, l) => { h /= 360; const f = (n) => { const k = (n + h * 12) % 12, a = sat * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return '#' + [f(0), f(8), f(4)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join(''); };
for (let i = 0; i < 12; i++) {
  const h = (i * 30 + 200) % 360;
  STYLES[i ? 'gfx' + (i + 1) : 'gfx'] = [hsl(h, 0.6, 0.06), hsl(h, 0.55, 0.16), hsl((h + 40) % 360, 1, 0.9), hsl((h + 20) % 360, 0.95, 0.55), hsl(h, 0.8, 0.25), hsl(h, 1, 0.6)];
}
STYLES.spongebob = ['#fff3a0', '#ffd400', '#fff200', '#ffa500', '#6b4b00', '#ffd400'];
STYLES.steal = ['#0b0b0b', '#1f1f1f', '#d9d9d9', '#6e6e6e', '#000000', '#9aa0a6'];
STYLES.brandlogo = ['#ffffff', '#e8eef7', '#0a4fd6', '#0a2a7a', '#ffffff', '#0a4fd6'];

async function logo(text, [b1, b2, t1, t2, stroke, glow]) {
  const t = escXml(text.slice(0, 22));
  const size = Math.max(48, Math.min(150, Math.floor(1500 / Math.max(6, t.length))));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="400" viewBox="0 0 1000 400">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${b1}"/><stop offset="1" stop-color="${b2}"/></linearGradient>
<linearGradient id="tx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${t1}"/><stop offset="1" stop-color="${t2}"/></linearGradient>
<filter id="g" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="9" result="b"/><feFlood flood-color="${glow}" flood-opacity="0.9"/><feComposite in2="b" operator="in" result="c"/><feMerge><feMergeNode in="c"/><feMergeNode in="c"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="1000" height="400" fill="url(#bg)"/>
<g opacity="0.12" stroke="#fff"><path d="M0 100H1000M0 200H1000M0 300H1000M250 0V400M500 0V400M750 0V400"/></g>
<text x="500" y="${200 + size * 0.34}" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="${size}" fill="url(#tx)" stroke="${stroke}" stroke-width="3" paint-order="stroke" filter="url(#g)" letter-spacing="3">${t}</text>
<text x="985" y="385" text-anchor="end" font-family="${FONT}" font-size="16" fill="#ffffff" opacity="0.35">MANSURY-MD</text>
</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

// Unicode "fancy" text styles
const range = (up, lo, dg) => (s) => [...s].map((ch) => {
  const c = ch.codePointAt(0);
  if (c >= 65 && c <= 90 && up) return String.fromCodePoint(up + c - 65);
  if (c >= 97 && c <= 122 && lo) return String.fromCodePoint(lo + c - 97);
  if (c >= 48 && c <= 57 && dg) return String.fromCodePoint(dg + c - 48);
  return ch;
}).join('');
const FANCY = {
  bold: range(0x1d400, 0x1d41a, 0x1d7ce), italic: range(0x1d434, 0x1d44e), bolditalic: range(0x1d468, 0x1d482),
  script: range(0x1d4d0, 0x1d4ea), gothic: range(0x1d56c, 0x1d586), double: range(0x1d538, 0x1d552, 0x1d7d8),
  mono: range(0x1d670, 0x1d68a, 0x1d7f6), sans: range(0x1d5a0, 0x1d5ba, 0x1d7e2), circled: range(0x24b6, 0x24d0, null),
};

module.exports = [
  ...Object.entries(STYLES).map(([name, st]) => ({
    name, category: 'LOGO MAKER',
    run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}${name} <text>*`);
      await c.sock.sendMessage(c.jid, { image: await logo(c.text, st), caption: `✨ ${name} logo` }, { quoted: c.msg });
    },
  })),
  { name: 'fancy', category: 'LOGO MAKER', run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}fancy <text>*`);
      await c.reply(Object.entries(FANCY).map(([n, f]) => `*${n}:* ${f(c.text)}`).join('\n\n'));
  } },
];
module.exports.FANCY = FANCY;
