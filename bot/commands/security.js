const { jidNormalizedUser } = require('@whiskeysockets/baileys');
const { num } = require('../util');
const C = 'OWNER', G = 'GROUP';
const jidOf = (c) => { const t = c.getTarget(); return t ? jidNormalizedUser(t) : null; };
const DUR = { m: 60, h: 3600, d: 86400, w: 604800 };
const fmt = (ms) => new Date(ms).toLocaleString('en-GB', { timeZone: process.env.TIMEZONE || 'Africa/Dar_es_Salaam' });
const A = { group: true, admin: true, botAdmin: true };

const gToggle = (name, key, note = '') => ({ name, category: G, group: true, admin: true, run: async (c) => {
  const g = c.db.group(c.st, c.jid); const v = (c.args[0] || '').toLowerCase();
  if (!['on', 'off'].includes(v)) return c.reply(`Usage: *${c.prefix}${name} on|off*\nCurrent: *${g[key] ? 'ON' : 'OFF'}*${note}\n_Bot must be admin to delete messages._`);
  g[key] = v === 'on'; c.db.save(c.botNum); await c.reply(`✅ *${name}* is now *${v.toUpperCase()}* for this group.`);
} });

module.exports = [
  // ── bot-level ban ──
  { name: 'ban', category: C, owner: true, run: async (c) => {
      const j = jidOf(c);
      if (!j) return c.reply(`Usage: *${c.prefix}ban @user [time] [reason]*\nTime is optional: 30m, 12h, 7d, 2w (no time = permanent)\nExample: ${c.prefix}ban @user 7d spamming`);
      const n = num(j);
      if (c.ids.includes(n) || n === c.botNum || c.st.sudo.includes(n)) return c.reply('❌ You cannot ban yourself, the bot, or a sudo user.');
      const rest = c.args.filter((a) => !a.startsWith('@') && !/^\d{7,}$/.test(a));
      const d = /^(\d+)([mhdw])$/i.exec(rest[0] || '');
      const until = d ? Date.now() + Number(d[1]) * DUR[d[2].toLowerCase()] * 1000 : null;
      const reason = (d ? rest.slice(1) : rest).join(' ');
      c.st.bans[n] = { reason, until, by: num(c.sender), at: Date.now() }; c.db.save(c.botNum);
      await c.reply(`🚫 @${n} is banned from using the bot${until ? ' until ' + fmt(until) : ' permanently'}.${reason ? '\nReason: ' + reason : ''}`, { mentions: [j] });
  } },
  { name: 'unban', category: C, owner: true, run: async (c) => {
      const j = jidOf(c); if (!j) return c.reply(`Usage: *${c.prefix}unban @user*`);
      if (!c.st.bans[num(j)]) return c.reply('That user is not banned.');
      delete c.st.bans[num(j)]; c.db.save(c.botNum); await c.reply(`✅ @${num(j)} unbanned.`, { mentions: [j] });
  } },
  { name: 'banlist', category: C, owner: true, run: async (c) => {
      const e = Object.entries(c.st.bans).filter(([, b]) => !b.until || b.until > Date.now());
      await c.reply(e.length ? `🚫 *Banned users (${e.length})*\n\n` + e.map(([n, b]) => `• ${n} — ${b.until ? 'until ' + fmt(b.until) : 'permanent'}${b.reason ? ' — ' + b.reason : ''}`).join('\n') : 'No banned users.');
  } },
  // ── group ban (kick + removed again if they rejoin) ──
  { name: 'gban', category: G, ...A, run: async (c) => {
      const j = jidOf(c); if (!j) return c.reply(`Usage: *${c.prefix}gban @user*  (removes them and keeps them out of this group)`);
      const n = num(j);
      if (n === c.botNum || c.ids.includes(n)) return c.reply('❌ You cannot ban yourself or the bot.');
      const p = c.info.participants.find((x) => [x.id, x.phoneNumber, x.lid].filter(Boolean).map(num).includes(n));
      if (p?.admin) return c.reply('❌ That user is an admin — demote them first.');
      const g = c.db.group(c.st, c.jid); if (!g.banned.includes(n)) g.banned.push(n); c.db.save(c.botNum);
      if (p) await c.sock.groupParticipantsUpdate(c.jid, [p.id], 'remove').catch(() => {});
      await c.reply(`🚫 @${n} is banned from this group.`, { mentions: [j] });
  } },
  { name: 'ungban', category: G, group: true, admin: true, run: async (c) => {
      const j = jidOf(c); if (!j) return c.reply(`Usage: *${c.prefix}ungban @user* or number`);
      const g = c.db.group(c.st, c.jid); g.banned = g.banned.filter((x) => x !== num(j)); c.db.save(c.botNum); await c.reply('✅ Group ban removed.');
  } },
  { name: 'gbanlist', category: G, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); await c.reply(g.banned.length ? '🚫 *Group-banned*\n' + g.banned.map((n) => '• ' + n).join('\n') : 'No group-banned users.');
  } },
  // ── anti-ban control ──
  { name: 'antiban', category: C, owner: true, run: async (c) => {
      const a = c.st.antiban; const [sub, val] = c.args.map((x) => x.toLowerCase());
      if (sub === 'on' || sub === 'off') { a.enabled = sub === 'on'; c.db.save(c.botNum); return c.reply(`🛡 Anti-ban is now *${sub.toUpperCase()}*`); }
      if (sub === 'limit' && +val >= 5 && +val <= 60) { a.perMinute = +val; c.db.save(c.botNum); return c.reply(`🛡 Max *${val}* messages/minute.`); }
      if (sub === 'cooldown' && +val >= 0 && +val <= 30) { a.cooldown = +val; c.db.save(c.botNum); return c.reply(`🛡 Command cooldown: *${val}s* per user.`); }
      if (sub === 'typing' && ['on', 'off'].includes(val)) { a.typing = val === 'on'; c.db.save(c.botNum); return c.reply(`🛡 "Typing…" simulation *${val.toUpperCase()}*`); }
      await c.reply(`🛡 *Anti-ban*\n\nStatus: *${a.enabled ? 'ON' : 'OFF'}*\nMax messages/min: *${a.perMinute}*\nUser cooldown: *${a.cooldown}s*\nTyping simulation: *${a.typing ? 'ON' : 'OFF'}*\n\n_${c.prefix}antiban on|off_\n_${c.prefix}antiban limit 20_\n_${c.prefix}antiban cooldown 2_\n_${c.prefix}antiban typing on|off_\n\nTips: use a secondary number, do not mass-add people, do not send bulk/identical messages, and keep this ON.`);
  } },
  // ── more group protection ──
  gToggle('antispam', 'antispam', '\n(deletes flooding: more than 5 messages in 8 seconds)'),
  gToggle('antitag', 'antitag', '\n(deletes messages that tag 6+ people at once)'),
  gToggle('antigroupmention', 'antigroupmention'),
  gToggle('antichannelfwd', 'antichannelfwd', '\n(deletes forwarded channel posts)'),
  gToggle('antigroupstatus', 'antigroupstatus'),
  gToggle('antibot', 'antibot', '\n(detects older Baileys-based bots by message ID)'),
  gToggle('adminalerts', 'adminalerts', '\n(announces promotions / demotions)'),
  { name: 'slowmode', category: G, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); const n = c.args[0] === 'off' ? 0 : parseInt(c.args[0]);
      if (!(n >= 0 && n <= 3600)) return c.reply(`Usage: *${c.prefix}slowmode <seconds>|off*  (current: ${g.slowmode || 'off'})`);
      g.slowmode = n; c.db.save(c.botNum); await c.reply(n ? `🐢 Slow mode: 1 message per *${n}s* per member.` : '✅ Slow mode off.');
  } },
  { name: 'antifakenumber', category: G, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid);
      if (!c.args[0]) return c.reply(`Usage: *${c.prefix}antifakenumber 255,254,256* — only numbers starting with these country codes may join (others are removed).\nUse *off* to disable.\nCurrent: ${g.antifakenumber || 'off'}`);
      g.antifakenumber = c.args[0] === 'off' ? '' : c.args[0].replace(/[^0-9,]/g, ''); c.db.save(c.botNum); await c.reply(g.antifakenumber ? `✅ Only ${g.antifakenumber} numbers can join. (Bot must be admin.)` : '✅ Disabled.');
  } },
  ...[['lockat', 'lockAt', 'close'], ['unlockat', 'unlockAt', 'open']].map(([name, key, verb]) => ({ name, category: G, group: true, admin: true, run: async (c) => {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.args[0] || '')) return c.reply(`Usage: *${c.prefix}${name} 22:00* — ${verb}s the group every day at that time (${process.env.TIMEZONE || 'Africa/Dar_es_Salaam'}).`);
      c.db.group(c.st, c.jid)[key] = c.args[0]; c.db.save(c.botNum); await c.reply(`⏰ Group will ${verb} daily at *${c.args[0]}*.`);
  } })),
  { name: 'cancellock', category: G, group: true, admin: true, run: async (c) => { c.db.group(c.st, c.jid).lockAt = ''; c.db.save(c.botNum); await c.reply('✅ Scheduled close cancelled.'); } },
  { name: 'cancelunlock', category: G, group: true, admin: true, run: async (c) => { c.db.group(c.st, c.jid).unlockAt = ''; c.db.save(c.botNum); await c.reply('✅ Scheduled open cancelled.'); } },
  { name: 'gcset', category: G, group: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid), on = (b) => (b ? '✅' : '❌');
      await c.reply(`⚙️ *Group settings*\n\n${on(g.welcome)} welcome  ${on(g.goodbye)} goodbye\n${on(g.antilink)} antilink  ${on(g.antibadword)} antibadword\n${on(g.antispam)} antispam  ${on(g.antitag)} antitag\n${on(g.antigroupmention)} antigroupmention  ${on(g.antichannelfwd)} antichannelfwd\n${on(g.antigroupstatus)} antigroupstatus  ${on(g.antibot)} antibot\n${on(g.adminalerts)} adminalerts\n🐢 slowmode: ${g.slowmode || 'off'}\n📵 antifakenumber: ${g.antifakenumber || 'off'}\n⏰ lock: ${g.lockAt || '-'} · unlock: ${g.unlockAt || '-'}\n🚫 banned: ${g.banned.length} · 🔎 filters: ${Object.keys(g.filters).length}`);
  } },
  { name: 'filter', category: G, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); const [sub, ...r] = c.text.split(/\s+/);
      if (sub === 'add') { const [w, ...rep] = r.join(' ').split('|'); if (!w?.trim() || !rep.length) return c.reply(`Usage: *${c.prefix}filter add word | reply*`); g.filters[w.trim().toLowerCase()] = rep.join('|').trim(); c.db.save(c.botNum); return c.reply('✅ Filter added.'); }
      if (sub === 'del') { delete g.filters[r.join(' ').toLowerCase()]; c.db.save(c.botNum); return c.reply('✅ Filter removed.'); }
      if (sub === 'list') return c.reply(Object.keys(g.filters).length ? '🔎 ' + Object.keys(g.filters).join(', ') : 'No filters.');
      await c.reply(`Usage: *${c.prefix}filter add word | reply*  ·  del <word>  ·  list`);
  } },
];
