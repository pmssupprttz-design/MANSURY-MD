const { num } = require('../util');
const care = require('../care');
const C = 'CUSTOMER CARE';
const A = { category: C, owner: true, care: true };
const FIELDS = ['name', 'about', 'services', 'prices', 'location', 'hours', 'contact', 'payment', 'website', 'greeting', 'fallback'];
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago'; };
const phone = (s) => (s || '').replace(/\D/g, '');

module.exports = [
  { name: 'care', ...A, run: async (c) => {
      const cr = c.st.care, [sub, ...rest] = c.args.map((x) => x.toLowerCase());
      const save = () => c.db.save(c.botNum);
      if (sub === 'on' || sub === 'off') { cr.enabled = sub === 'on'; save(); return c.reply(`💼 Customer care is now *${sub.toUpperCase()}*.${sub === 'on' ? '\nCustomers who message this number will be answered automatically. Check your info with *' + c.prefix + 'biz* and test with *' + c.prefix + 'care test hello*.' : ''}`); }
      if (sub === 'notify' && ['all', 'new', 'esc'].includes(rest[0])) { cr.notify = rest[0]; save(); return c.reply(`🔔 Notifications: *${{ all: 'every customer message', new: 'new customers + when a person is needed', esc: 'only when a person is needed' }[rest[0]]}*`); }
      if (sub === 'staff') {
        const n = phone(rest[1]);
        if (rest[0] === 'add' && n.length >= 7) { if (!cr.staff.includes(n)) cr.staff.push(n); save(); return c.reply(`✅ ${n} will be notified and can use *${c.prefix}reply*, *${c.prefix}done*, *${c.prefix}tickets*.`); }
        if (rest[0] === 'del' && n) { cr.staff = cr.staff.filter((x) => x !== n); save(); return c.reply('✅ Removed.'); }
        return c.reply(cr.staff.length ? '👥 *Staff*\n' + cr.staff.map((x) => '• ' + x).join('\n') : `No staff added. Use: ${c.prefix}care staff add 2557xxxxxxxx`);
      }
      if (sub === 'resume') {
        const n = phone(rest[0]); const rec = cr.customers[n]; if (!rec) return c.reply('Unknown customer.');
        delete cr.pause[rec.jid]; save(); return c.reply('▶️ Auto-replies resumed for that customer.');
      }
      if (sub === 'takeover' && +rest[0] >= 0 && +rest[0] <= 48) { cr.takeoverHours = +rest[0]; save(); return c.reply(`⏸ When you reply to a customer yourself, the bot stays quiet in that chat for *${rest[0]}h*.`); }
      if (sub === 'test') {
        const q = c.args.slice(1).join(' '); if (!q) return c.reply(`Usage: *${c.prefix}care test <customer message>*`);
        const r = await care.answer(c.st, q, { awaitingMenu: false, key: 'test' });
        return c.reply(`🧪 *Test* (customer would see):\n\n${r.escalate ? (r.text || care.T[r.lang].esc) + `\n\n_→ and you would be notified (${r.why})_` : r.text}`);
      }
      const open = cr.tickets.filter((t) => t.status === 'open').length;
      await c.reply(`💼 *Customer care*\n\nStatus: *${cr.enabled ? 'ON' : 'OFF'}*\nNotifications: *${cr.notify}*\nAI answers: *${require('./ai').hasAI() ? 'ON' : 'off (set GEMINI_API_KEY)'}*\nCustomers: *${Object.keys(cr.customers).length}* · Open tickets: *${open}* · FAQs: *${cr.faqs.length}*\nStaff: ${cr.staff.length}\nTakeover pause: ${cr.takeoverHours}h\n\n*${c.prefix}care on|off*\n*${c.prefix}care notify all|new|esc*\n*${c.prefix}care staff add|del <number>*\n*${c.prefix}care test <message>*\n*${c.prefix}care resume <number>*\n*${c.prefix}care takeover <hours>*\n\nSetup: *${c.prefix}biz* · *${c.prefix}faq*\nWork: *${c.prefix}tickets* · *${c.prefix}reply* · *${c.prefix}done* · *${c.prefix}customers*`);
  } },
  { name: 'biz', aliases: ['business'], ...A, run: async (c) => {
      const b = c.st.biz;
      if (c.args[0] === 'set') {
        const f = (c.args[1] || '').toLowerCase(); const v = c.raw.replace(/^set\s+\S+[ \t]*/i, '');
        if (!FIELDS.includes(f)) return c.reply(`Fields: ${FIELDS.join(', ')}\nUsage: *${c.prefix}biz set hours Mon-Sat 8am-6pm*`);
        if (!v) return c.reply('Give the text. Use *clear* to empty a field.');
        b[f] = v.toLowerCase() === 'clear' ? '' : v; c.db.save(c.botNum); return c.reply(`✅ *${f}* saved.`);
      }
      const show = (k) => b[k] || '_not set_';
      await c.reply(`🏢 *${b.name}*\n\n📝 About: ${show('about')}\n\n🛠 Services:\n${show('services')}\n\n💰 Prices: ${show('prices')}\n📍 Location: ${show('location')}\n🕒 Hours: ${show('hours')}\n📞 Contact: ${show('contact')}\n💳 Payment: ${show('payment')}\n🌐 Website: ${show('website')}\n\n_Edit: ${c.prefix}biz set <field> <text>_\n_Fields: ${FIELDS.join(', ')}_\n_Multi-line (services/prices): send the text with line breaks after the field name._`);
  } },
  { name: 'faq', ...A, run: async (c) => {
      const f = c.st.care.faqs; const [sub] = c.args;
      if (sub === 'add') {
        const [k, ...a] = c.raw.replace(/^add\s*/i, '').split('|');
        if (!k?.trim() || !a.join('|').trim()) return c.reply(`Usage: *${c.prefix}faq add keyword1, keyword2 | answer*\nExample: ${c.prefix}faq add cctv, camera | We install CCTV cameras with a 1-year warranty. Contact us for a quote.`);
        f.push({ k: k.trim().toLowerCase(), a: a.join('|').trim() }); c.db.save(c.botNum); return c.reply(`✅ FAQ #${f.length} added.`);
      }
      if (sub === 'del') { const i = parseInt(c.args[1]) - 1; if (!f[i]) return c.reply('No such FAQ number.'); f.splice(i, 1); c.db.save(c.botNum); return c.reply('✅ Removed.'); }
      await c.reply(f.length ? '❓ *FAQs*\n\n' + f.map((x, i) => `${i + 1}. [${x.k}]\n   ${x.a}`).join('\n\n') + `\n\n_${c.prefix}faq add … | …  ·  ${c.prefix}faq del <n>_` : `No FAQs yet.\n${c.prefix}faq add price, bei | Our prices start from …`);
  } },
  { name: 'tickets', ...A, run: async (c) => {
      const open = c.st.care.tickets.filter((t) => t.status === 'open');
      await c.reply(open.length ? `🎫 *Open tickets (${open.length})*\n\n` + open.slice(-15).map((t) => `#${t.id} · ${t.name || 'Customer'} · ${t.key} · ${ago(t.last)}\n   "${t.text.slice(0, 80)}"`).join('\n\n') + `\n\n_${c.prefix}reply <number|#id> <text> · ${c.prefix}done <id>_` : '✅ No open tickets.');
  } },
  { name: 'done', ...A, run: async (c) => {
      const t = c.st.care.tickets.find((x) => x.id === parseInt((c.args[0] || '').replace('#', '')));
      if (!t) return c.reply(`Usage: *${c.prefix}done <ticket id>*`);
      t.status = 'done'; c.db.save(c.botNum); await c.reply(`✅ Ticket #${t.id} closed.`);
  } },
  { name: 'reply', ...A, run: async (c) => {
      const who = (c.args[0] || '').replace('#', ''); const text = c.raw.replace(/^\S+[ \t]*/, '');
      if (!who || !text) return c.reply(`Usage: *${c.prefix}reply <customer number | #ticket> <message>*`);
      const cr = c.st.care;
      const t = /^\d{1,5}$/.test(who) ? cr.tickets.find((x) => x.id === +who) : null;
      const key = t ? t.key : phone(who); const rec = cr.customers[key];
      const jid = t?.jid || rec?.jid || key + '@s.whatsapp.net';
      await c.sock.sendMessage(jid, { text });
      cr.pause[jid] = Date.now() + cr.takeoverHours * 3600000; // you are talking to them now
      for (const x of cr.tickets) if (x.key === key && x.status === 'open') x.status = 'done';
      c.db.save(c.botNum); await c.reply(`✅ Sent to ${key}. Auto-replies paused for them for ${cr.takeoverHours}h (*${c.prefix}care resume ${key}* to undo).`);
  } },
  { name: 'customers', ...A, run: async (c) => {
      const e = Object.entries(c.st.care.customers).sort((a, b) => b[1].last - a[1].last);
      await c.reply(e.length ? `👥 *Customers (${e.length})*\n\n` + e.slice(0, 20).map(([k, v]) => `• ${v.name || '-'} · ${k} · ${v.msgs} msg · ${ago(v.last)}`).join('\n') : 'No customers yet.');
  } },
];
