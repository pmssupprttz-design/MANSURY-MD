const { num } = require('../util');
const C = 'OWNER';
const tmp = require('os').tmpdir();
const fs = require('fs');

module.exports = [
  { name: 'setcmd', category: C, owner: true, run: async (c) => {
      const sha = c.quoted?.message?.stickerMessage?.fileSha256;
      const cmd = (c.args[0] || '').toLowerCase().replace(/^\W+/, '');
      if (!sha || !cmd) return c.reply(`Reply to a *sticker* with: *${c.prefix}setcmd <command>*  (e.g. ${c.prefix}setcmd menu)`);
      const reg = require('./index'); if (!reg.map.has(cmd)) return c.reply('❌ No such command.');
      c.st.stickercmds[Buffer.from(sha).toString('base64')] = [cmd, ...c.args.slice(1)].join(' '); c.db.save(c.botNum);
      await c.reply(`✅ That sticker now runs *${c.prefix}${cmd}*`);
  } },
  { name: 'delcmd', category: C, owner: true, run: async (c) => {
      const sha = c.quoted?.message?.stickerMessage?.fileSha256; if (!sha) return c.reply('Reply to the sticker.');
      delete c.st.stickercmds[Buffer.from(sha).toString('base64')]; c.db.save(c.botNum); await c.reply('✅ Removed.');
  } },
  { name: 'listcmd', category: C, owner: true, run: (c) => { const v = Object.values(c.st.stickercmds); return c.reply(v.length ? '🎴 *Sticker commands*\n' + v.map((x) => '• ' + x).join('\n') : 'No sticker commands set.'); } },
  { name: 'autoreply', category: C, owner: true, run: async (c) => {
      const [sub, ...r] = c.text.split(/\s+/);
      if (sub === 'add') { const [t, ...rep] = r.join(' ').split('|'); if (!t?.trim() || !rep.length) return c.reply(`Usage: *${c.prefix}autoreply add trigger | reply*`); c.st.autoreply.push({ t: t.trim().toLowerCase(), r: rep.join('|').trim() }); c.db.save(c.botNum); return c.reply('✅ Added.'); }
      if (sub === 'del') { c.st.autoreply = c.st.autoreply.filter((x) => x.t !== r.join(' ').toLowerCase()); c.db.save(c.botNum); return c.reply('✅ Removed.'); }
      if (sub === 'list') return c.reply(c.st.autoreply.length ? c.st.autoreply.map((x) => `• ${x.t} → ${x.r}`).join('\n') : 'No auto-replies.');
      await c.reply(`Usage: *${c.prefix}autoreply add trigger | reply* · del <trigger> · list\n_(exact-match, any chat)_`);
  } },
  { name: 'away', category: C, owner: true, run: async (c) => {
      const v = (c.args[0] || '').toLowerCase();
      if (v === 'off') { c.st.away.on = false; c.db.save(c.botNum); return c.reply('✅ Away mode off.'); }
      if (v === 'on') { c.st.away = { on: true, msg: c.args.slice(1).join(' '), seen: {} }; c.db.save(c.botNum); return c.reply('🌙 Away mode ON. People who DM you get one auto-reply (max once per 6h each).'); }
      await c.reply(`Usage: *${c.prefix}away on <message>* | *${c.prefix}away off*  — now: ${c.st.away.on ? 'ON' : 'OFF'}`);
  } },
  { name: 'chatbot', category: C, owner: true, run: async (c) => {
      const v = (c.args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(v)) return c.reply(`Usage: *${c.prefix}chatbot on|off*  — now: ${c.st.chatbot ? 'ON' : 'OFF'}\n(AI replies to private chats; needs GEMINI_API_KEY or AI_API_KEY in .env)`);
      if (v === 'on' && !require('./ai').hasAI()) return c.reply('❌ Set GEMINI_API_KEY (or AI_API_KEY) in .env first.');
      c.st.chatbot = v === 'on'; c.db.save(c.botNum); await c.reply(`🤖 Chatbot *${v.toUpperCase()}*`);
  } },
  { name: 'ghost', category: C, owner: true, run: async (c) => {
      const v = (c.args[0] || '').toLowerCase(); if (!['on', 'off'].includes(v)) return c.reply(`Usage: *${c.prefix}ghost on|off* — hides your read receipts and online status\nNow: ${c.st.ghost ? 'ON' : 'OFF'}`);
      await c.sock.updateReadReceiptsPrivacy(v === 'on' ? 'none' : 'all'); await c.sock.updateOnlinePrivacy(v === 'on' ? 'match_last_seen' : 'all').catch(() => {});
      c.st.ghost = v === 'on'; c.db.save(c.botNum); await c.reply(`👻 Ghost mode *${v.toUpperCase()}*`);
  } },
  { name: 'schedule', category: C, owner: true, run: async (c) => {
      const m = /^(\d+)([smhd])$/.exec(c.args[0] || ''); const t = c.args.slice(1).join(' ');
      if (!m || !t) return c.reply(`Usage: *${c.prefix}schedule 30m message text* — sends it in this chat later (lost if the bot restarts)`);
      const ms = Number(m[1]) * { s: 1, m: 60, h: 3600, d: 86400 }[m[2]] * 1000; if (ms > 86400000 * 3) return c.reply('Max 3 days.');
      setTimeout(() => c.sock.sendMessage(c.jid, { text: t }).catch(() => {}), ms); await c.reply(`✅ Scheduled in ${m[1]}${m[2]}.`);
  } },
  { name: 'aza', category: C, run: async (c) => {
      if (c.args[0] === 'set') { if (!c.isPrivileged) return c.reply('❌ Owner only.'); c.st.aza = c.args.slice(1).join(' '); c.db.save(c.botNum); return c.reply('✅ Payment details saved.'); }
      await c.reply(c.st.aza ? `💳 *Payment details*\n\n${c.st.aza}` : `No payment details set. Owner: ${c.prefix}aza set <details>`);
  } },
  { name: 'cleartmp', category: C, owner: true, run: async (c) => {
      let n = 0; for (const f of fs.readdirSync(tmp)) if (/^md[io]-/.test(f)) { fs.rmSync(`${tmp}/${f}`, { force: true }); n++; }
      await c.reply(`🧹 Cleared ${n} temp files.`);
  } },
  { name: 'checkidch', category: C, owner: true, run: async (c) => {
      const code = (c.text.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/) || [])[1]; if (!code) return c.reply('Give a channel link.');
      const r = await c.sock.newsletterMetadata('invite', code); await c.reply(`📢 *${r.name}*\n🆔 ${r.id}\n👥 Subscribers: ${r.subscribers ?? '-'}`);
  } },
  { name: 'savecontact', category: 'TOOLS', run: async (c) => {
      const t = c.getTarget(); const name = c.args.filter((a) => !/^[@\d+]/.test(a)).join(' ') || 'Contact';
      if (!t) return c.reply(`Usage: *${c.prefix}savecontact @user Name* (or reply)`);
      const n = num(t); const vcard = `BEGIN:VCARD\nVERSION:3.0\nFN:${name}\nTEL;type=CELL;waid=${n}:+${n}\nEND:VCARD`;
      await c.sock.sendMessage(c.jid, { contacts: { displayName: name, contacts: [{ vcard }] } }, { quoted: c.msg });
  } },
];
