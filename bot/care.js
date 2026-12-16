// Customer-care engine: answers customers on WhatsApp from the business profile / FAQs / optional AI,
// and tells the owner (and staff) when a human is needed.
const { num } = require('./util');

const SW = /\b(habari|mambo|vipi|shikamoo|naomba|nataka|bei|huduma|tafadhali|asante|samahani|msaada|sawa|poa|unaweza|mnafanya|mpo|wapi|saa|lini|gharama|malipo|lipa|nipigie|mtu|jambo|hodi|niaje|nina|ningependa|karibu)\b/i;
const GREET = /^\s*(hi|hello|hey|hola|good\s*(morning|afternoon|evening)|habari|mambo|vipi|salaam|salama|shikamoo|hodi|niaje|sasa|jambo|menu|start)\b/i;
const HUMAN = /(human|agent|real person|staff|manager|owner|representative|complain|complaint|mtu|mhudumu|msimamizi|mwakilishi|nipigie|call me|speak to|naomba kuongea|malalamiko|boss|mkurugenzi)/i;
const INTENTS = [
  ['services', /(service|services|huduma|mnafanya|mnatoa|what do you (do|sell|offer)|bidhaa|products?|offer)/i],
  ['prices', /(price|prices|cost|how much|pricing|bei|gharama|kiasi gani|shilingi|tsh)/i],
  ['location', /(where|location|address|located|wapi|mahali|eneo|anwani|directions|ofisi|office)/i],
  ['hours', /(hours|opening|closing|open|close|saa ngapi|mnafungua|mnafunga|muda wa kazi|working time)/i],
  ['contact', /(contact|phone|call|namba|simu|mawasiliano|email|reach you)/i],
  ['payment', /(payment|pay|mpesa|m-pesa|tigo|airtel|halopesa|bank|malipo|lipa|akaunti|account)/i],
];
const MENU_KEYS = ['', 'services', 'prices', 'location+hours', 'contact', 'payment'];
const hist = new Map(); // customer -> [{role,content}] for the AI

const T = {
  sw: {
    greet: (b) => `Karibu *${b}*! 👋\nMimi ni msaidizi wa huduma kwa wateja.\n\nChagua namba au andika swali lako:\n1️⃣ Huduma zetu\n2️⃣ Bei\n3️⃣ Mahali & saa za kazi\n4️⃣ Mawasiliano\n5️⃣ Malipo\n0️⃣ Ongea na mhudumu`,
    esc: 'Asante! 🙏 Nimemjulisha mhudumu wetu, atakujibu hivi karibuni.',
    escAgain: 'Ujumbe wako umefika ✅ — mhudumu atakujibu hivi karibuni.',
    media: 'Nimepokea ✅ Mhudumu wetu ataangalia na kukujibu hivi karibuni.',
    h: { services: 'Huduma zetu', prices: 'Bei', location: 'Mahali', hours: 'Saa za kazi', contact: 'Mawasiliano', payment: 'Malipo' },
    more: '\n\n_Andika *menu* kuona machaguo, au *0* kuongea na mhudumu._',
    fallback: 'Samahani, sijaelewa vizuri. 🙏 Nimemjulisha mhudumu wetu — atakujibu hivi karibuni.',
  },
  en: {
    greet: (b) => `Welcome to *${b}*! 👋\nI'm the customer-care assistant.\n\nReply with a number or type your question:\n1️⃣ Our services\n2️⃣ Prices\n3️⃣ Location & opening hours\n4️⃣ Contact\n5️⃣ Payment\n0️⃣ Talk to a person`,
    esc: 'Thank you! 🙏 I have notified our team and they will reply to you shortly.',
    escAgain: 'Your message has been received ✅ — our team will reply shortly.',
    media: 'Received ✅ Our team will check it and reply shortly.',
    h: { services: 'Our services', prices: 'Prices', location: 'Location', hours: 'Opening hours', contact: 'Contact', payment: 'Payment' },
    more: '\n\n_Type *menu* for options, or *0* to talk to a person._',
    fallback: "Sorry, I didn't quite get that. 🙏 I've notified our team and they'll reply shortly.",
  },
};

const field = (biz, k) => ({ services: biz.services, prices: biz.prices, location: biz.location, hours: biz.hours, contact: biz.contact, payment: biz.payment }[k] || '').trim();

function infoText(biz, keys, lang) {
  const t = T[lang]; const parts = [];
  for (const k of keys.split('+')) { const v = field(biz, k); if (v) parts.push(`*${t.h[k]}*\n${v}`); }
  return parts.length ? `${parts.join('\n\n')}${t.more}` : null;
}

// Pure text routing: returns { text } | { escalate:true, text? } | { ai:true }
function route(st, text, lang, awaitingMenu) {
  const biz = st.biz, care = st.care, t = text.trim(), low = t.toLowerCase();
  if (/^0$/.test(t) || HUMAN.test(low)) return { escalate: true, why: 'asked for a person' };
  if (awaitingMenu && /^[1-5]$/.test(t)) {
    const r = infoText(biz, MENU_KEYS[+t], lang);
    return r ? { text: r } : { escalate: true, why: 'asked for ' + MENU_KEYS[+t] + ' (not set)' };
  }
  if (GREET.test(low) && low.length < 30) return { text: (biz.greeting ? biz.greeting : T[lang].greet(biz.name)), menu: true };
  // owner-defined FAQs first
  let best = null;
  for (const f of care.faqs) {
    const hits = f.k.split(',').map((x) => x.trim().toLowerCase()).filter(Boolean).filter((w) => low.includes(w)).length;
    if (hits && (!best || hits > best.hits)) best = { hits, a: f.a };
  }
  if (best) return { text: best.a + T[lang].more };
  const intents = INTENTS.filter(([, re]) => re.test(low)).map(([k]) => k);
  if (intents.length) {
    const out = intents.slice(0, 2).map((k) => infoText(biz, k, lang)).filter(Boolean);
    if (out.length) return { text: out.map((x) => x.replace(T[lang].more, '')).join('\n\n') + T[lang].more };
    return { escalate: true, why: 'asked about ' + intents[0] + ' (not set)' };
  }
  return { ai: true };
}

function bizPrompt(biz) {
  return `You are the customer-care assistant of "${biz.name}" on WhatsApp.\nBUSINESS INFO:\nAbout: ${biz.about}\nServices:\n${biz.services}\nLocation: ${biz.location || '-'}\nHours: ${biz.hours || '-'}\nContact: ${biz.contact || '-'}\nPayment: ${biz.payment || '-'}\nPrices: ${biz.prices || '-'}\nWebsite: ${biz.website || '-'}\n\nRULES: Reply briefly, politely, in the customer's language (Swahili or English). Use ONLY the info above. Never invent prices, availability, delivery times or promises. If the answer is not in the info, or the customer wants a person / has a complaint, reply with exactly: [ESCALATE]`;
}

async function answer(st, text, { lang, awaitingMenu, key } = {}) {
  lang ||= SW.test(text) ? 'sw' : 'en';
  const r = route(st, text, lang, awaitingMenu);
  if (r.ai) {
    const ai = require('./commands/ai');
    if (ai.hasAI()) {
      try {
        const h = hist.get(key) || [];
        const out = await ai.chatWith(bizPrompt(st.biz), h.slice(-6), text);
        if (out && !/\[ESCALATE\]/i.test(out)) {
          h.push({ role: 'user', content: text }, { role: 'assistant', content: out }); hist.set(key, h.slice(-10));
          if (hist.size > 300) hist.delete(hist.keys().next().value);
          return { lang, text: out };
        }
      } catch (e) { console.log('[care-ai]', e.message); }
    }
    return { lang, escalate: true, why: 'could not answer', text: T[lang].fallback };
  }
  return { lang, ...r };
}

// ───────── live handler (called for customer DMs) ─────────
async function handle(ctx) {
  const { sock, st, db, msg, jid, body, ids, pushName, m } = ctx;
  const care = st.care;
  const key = ids.find((i) => /^\d{7,15}$/.test(i)) || ids[0];
  if (care.staff.includes(key) || /^BAE5/i.test(msg.key.id || '')) return false;
  if ((care.pause[jid] || 0) > Date.now()) return false; // a human is chatting — stay quiet

  const rec = (care.customers[key] ||= { name: pushName, first: Date.now(), msgs: 0, lang: null });
  const isNew = rec.msgs === 0;
  rec.name = pushName || rec.name; rec.jid = jid; rec.last = Date.now(); rec.msgs++;
  const keys = Object.keys(care.customers);
  if (keys.length > 500) delete care.customers[keys.sort((a, b) => care.customers[a].last - care.customers[b].last)[0]];

  const now = Date.now();
  if (!rec.hour || now - rec.hour.t > 3600000) rec.hour = { t: now, n: 0 };
  if (++rec.hour.n > care.maxPerHour) { db.save(ctx.botNum); return true; } // flood guard: stay silent

  const link = /^\d{7,15}$/.test(key) ? `wa.me/${key}` : jid;
  const who = `${rec.name || 'Customer'} (${link})`;
  const owner = (text, extra) => notify(sock, ctx, text, extra);
  const hasMedia = !body && Object.keys(m).some((k) => /^(image|video|audio|document|sticker)Message$/.test(k));

  if (hasMedia || !body) {
    const lang = rec.lang || 'sw';
    await ctx.reply(T[lang].media);
    openTicket(care, key, jid, rec.name, '[media]');
    await notify(sock, ctx, `🔔 *Customer sent a file*\n👤 ${who}`, { forward: msg });
    db.save(ctx.botNum); return true;
  }

  const asked = st.prefix && body.startsWith(st.prefix) ? 'menu' : body; // customers don't use bot commands → show the service menu
  const res = await answer(st, asked, { lang: rec.lang, awaitingMenu: rec.menuAt && now - rec.menuAt < 600000, key });
  rec.lang = res.lang; rec.menuAt = res.menu ? now : (rec.menuAt && now - rec.menuAt < 600000 ? rec.menuAt : 0);

  if (res.escalate) {
    const open = care.tickets.find((t) => t.key === key && t.status === 'open');
    const t = open || openTicket(care, key, jid, rec.name, body);
    if (open) { open.last = now; open.text = body; }
    const reply = res.text || (open ? T[res.lang].escAgain : (st.biz.fallback || T[res.lang].esc));
    await ctx.reply(reply);
    if (!open || now - (open.notified || 0) > 600000) {
      t.notified = now;
      await owner(`🔔 *Customer needs you* — ticket #${t.id}\n👤 ${who}\n💬 ${body.slice(0, 300)}\n⚠️ ${res.why || 'needs a person'}\n\n↩️ *.reply ${key} <message>*   ✅ *.done ${t.id}*`);
    }
  } else {
    await ctx.reply(res.text);
    if (care.notify === 'all' || (care.notify === 'new' && isNew)) await owner(`${isNew ? '🆕 *New customer*' : '💬 *Customer message*'}\n👤 ${who}\n"${body.slice(0, 200)}"\n\n_I answered automatically._ ↩️ *.reply ${key} <message>*`);
  }
  if (care.tickets.length > 200) care.tickets.splice(0, care.tickets.length - 200);
  db.save(ctx.botNum);
  return true;
}

function openTicket(care, key, jid, name, text) {
  const t = { id: care.nextId++, key, jid, name, text: String(text).slice(0, 300), at: Date.now(), last: Date.now(), status: 'open' };
  care.tickets.push(t); return t;
}
async function notify(sock, ctx, text, extra) {
  const targets = [ctx.botJid, ...ctx.st.care.staff.map((n) => n + '@s.whatsapp.net')];
  for (const to of targets) {
    try { await sock.sendMessage(to, { text }); if (extra?.forward) await sock.sendMessage(to, { forward: extra.forward }); }
    catch (e) { console.log('[care-notify]', e.message); }
  }
}

module.exports = { handle, answer, route, openTicket, T };
