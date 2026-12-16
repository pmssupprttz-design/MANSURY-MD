const fs = require('fs');
const path = require('path');

const ORDER = [
  ['OWNER', '👑'], ['CUSTOMER CARE', '💼'], ['BOT', '💻'], ['GROUP', '👥'], ['AI', '🤖'], ['DOWNLOADER', '📥'],
  ['AUDIO', '🎚️'], ['CONVERTER', '🎨'], ['LOGO MAKER', '🔤'], ['TOOLS', '🛠️'],
  ['STALK', '🕵️'], ['GAMES', '🎮'], ['FUN', '🎯'], ['ANIME', '🌸'],
];

const list = [];
const map = new Map();

for (const f of fs.readdirSync(__dirname)) {
  if (f === 'index.js' || !f.endsWith('.js')) continue;
  for (const def of require(path.join(__dirname, f))) {
    if (!def.name || !def.category || !def.run) throw new Error(`Bad command in ${f}: ${def.name}`);
    list.push(def);
    for (const n of [def.name, ...(def.aliases || [])]) {
      if (map.has(n)) throw new Error(`Duplicate command name: ${n}`);
      map.set(n, def);
    }
  }
}

function menuText(prefix, header, only) {
  let out = header ? header + '\n\n' : '';
  for (const [cat, emoji] of ORDER) {
    if (only && cat.toLowerCase().replace(/ /g, '') !== only) continue;
    const items = list.filter((c) => c.category === cat);
    if (!items.length) continue;
    out += `╔═══════════════╗\n  ${emoji} *${cat}*\n╠───────────────╣\n`;
    for (const item of items) out += `║ ➣ *${prefix}${item.name}*\n`;
    out += `╚═══════════════╝\n\n`;
  }
  return out.trim();
}

module.exports = { list, map, menuText, ORDER };
