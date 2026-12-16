const os = require('os');
const registry = () => require('./index');
const { runtime } = require('../util');
const BOT = process.env.BOT_NAME || 'MANSURY-MD';
const C = 'BOT';

module.exports = [
  { name: 'owner', category: C, run: (c) => c.reply(`👑 *Owner*\nhttps://wa.me/${process.env.OWNER_NUMBER || c.botNum}`) },
  { name: 'ping', category: C, run: async (c) => {
      const ts = Number(c.msg.messageTimestamp?.low ?? c.msg.messageTimestamp ?? 0);
      const lat = ts ? Math.max(0, Date.now() - ts * 1000) : 0;
      await c.reply(`🏓 *Pong!* ${lat}ms`);
  } },
  { name: 'alive', category: C, run: (c) => c.reply(`🌌 *${BOT} is ALIVE!*\n\n⏱ Uptime: ${runtime(process.uptime())}\n📦 Commands: ${registry().list.length}\n🔣 Prefix: ${c.prefix || 'none'}\n🔒 Mode: ${c.st.mode}`) },
  { name: 'runtime', category: C, run: (c) => c.reply(`⏱ *Runtime:* ${runtime(process.uptime())}`) },
  { name: 'repo', category: C, run: (c) => c.reply(process.env.REPO_URL ? `📦 ${process.env.REPO_URL}` : `📦 ${BOT} — set REPO_URL in .env to show your repository link.`) },
  { name: 'menu', aliases: ['help', 'list', 'commands'], category: C, run: async (c) => {
      const r = registry();
      const head = `╔══════════════════╗\n   🌌 *${BOT}*\n╠──────────────────╣\n║ 👤 User: ${c.pushName}\n║ 🔣 Prefix: ${c.prefix || 'none'}\n║ 🔒 Mode: ${c.st.mode}\n║ ⏱ Runtime: ${runtime(process.uptime())}\n║ 📦 Commands: ${r.list.length}\n╚══════════════════╝`;
      const only = (c.args[0] || '').toLowerCase().replace(/ /g, '');
      const out = r.menuText(c.prefix, head, only);
      if (only && !out.includes('➣')) return c.reply(`Categories: ${r.ORDER.map(([n]) => n.toLowerCase().replace(/ /g, '')).join(', ')}\nUsage: ${c.prefix}menu group`);
      await c.reply(out + (only ? '' : `\n\n_Tip: ${c.prefix}menu group · ${c.prefix}menu tools · ..._`));
  } },
  { name: 'info', category: 'OWNER', owner: true, run: (c) => c.reply(`🌌 *${BOT}*\n\n🖥 Platform: ${os.platform()} ${os.arch()}\n⚙️ Node: ${process.version}\n💾 RAM: ${(process.memoryUsage().rss / 1048576).toFixed(0)} MB\n📦 Commands: ${registry().list.length}\n🔧 Library: Baileys`) },
];
