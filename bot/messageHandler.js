const { getContentType, jidNormalizedUser } = require('@whiskeysockets/baileys');
const db = require('./db');
const games = require('./games');
const registry = require('./commands');
const antiban = require('./antiban');
const { protect } = require('./protect');
const master = require('./master');
const careEngine = require('./care');
const { num, unwrap, mediaOf, download, rand, sleep } = require('./util');

const seen = new Set();
const cache = new Map();      // id -> msg (antidelete)
const groupCache = new Map(); // jid -> { at, meta }
const lastReact = new Map();  // jid -> time (autoreact throttle)
const REACTS = ['❤️', '🔥', '👍', '😂', '😮', '🙏', '✨', '💯'];
let statusChain = Promise.resolve();

function getBody(m) {
  if (!m) return '';
  const t = getContentType(m); const c = m[t];
  return (typeof m.conversation === 'string' && m.conversation) || c?.text || c?.caption ||
    m.buttonsResponseMessage?.selectedButtonId || m.listResponseMessage?.singleSelectReply?.selectedRowId ||
    m.templateButtonReplyMessage?.selectedId || '';
}
const isMember = (p, id) => [p.id, p.phoneNumber, p.lid, p.jid].filter(Boolean).map(num).includes(id);

async function getGroupMeta(sock, jid) {
  const hit = groupCache.get(jid);
  if (hit && Date.now() - hit.at < 20000) return hit.meta;
  const meta = await sock.groupMetadata(jid);
  groupCache.set(jid, { at: Date.now(), meta });
  return meta;
}
const friendly = (e) => /fetch failed|ENOTFOUND|ECONNREFUSED|timeout|aborted/i.test(e.message)
  ? 'the online service this command uses is unreachable right now — try again later.' : e.message;

async function handleMessage(sock, msg, upsertType = 'notify') {
  try {
    if (!msg.message || !msg.key?.remoteJid || !sock.user) return;
    const jid = msg.key.remoteJid;
    const botJid = jidNormalizedUser(sock.user.id);
    const botNum = num(botJid);
    const botLid = sock.user.lid ? num(sock.user.lid) : null;
    const st = db.get(botNum);
    const fromMe = !!msg.key.fromMe;

    if (jid === 'status@broadcast') {
      if ((st.autostatus || st.autoviewstatusreact) && !fromMe) {
        statusChain = statusChain.then(async () => {
          await sleep(2000 + Math.random() * 5000);
          const participant = msg.key.participant || msg.key.participantAlt || msg.key.participantPn || msg.participantPn || msg.key.remoteJidAlt;
          const statusKey = participant ? { ...msg.key, participant: jidNormalizedUser(participant) } : msg.key;
          if (st.autostatus) {
            if (!statusKey.id || !statusKey.participant) {
              console.error('[STATUS] view skipped: status message ID or sender is missing.');
            } else {
              try {
                await sock.readMessages([statusKey]);
                console.log('[STATUS] viewed a contact status');
              } catch (err) {
                console.error('[STATUS] mark viewed failed:', err.message);
              }
            }
          }
          if (st.autoviewstatusreact) {
            if (!statusKey.participant || !statusKey.id) {
              console.error('[STATUS] reaction skipped: status sender is missing.');
              return;
            }
            try {
              await sock.sendMessage('status@broadcast', {
                react: { text: st.statusReactEmoji || '❤️', key: msg.key },
              }, { statusJidList: [statusKey.participant] });
              console.log('[STATUS] reacted to a contact status');
            } catch (err) {
              console.error('[STATUS] reaction failed:', err.message);
            }
          }
        }).catch((err) => console.error('[STATUS] processing failed:', err.message));
      }
      return;
    }
    if (jid.endsWith('@newsletter')) return;

    const m = unwrap(msg.message);
    if (!m) return;

    if (msg.key.id) { cache.set(msg.key.id, msg); if (cache.size > 1500) cache.delete(cache.keys().next().value); }

    if (m.protocolMessage?.type === 0) {
      const orig = cache.get(m.protocolMessage.key?.id);
      if (st.antidelete && orig && !orig.key.fromMe) {
        try {
          const who = orig.key.participant || orig.key.remoteJid;
          await sock.sendMessage(botJid, { text: `🗑️ *Deleted message*\nFrom: @${num(who)}\nChat: ${orig.key.remoteJid}`, mentions: [who] });
          await sock.sendMessage(botJid, { forward: orig });
        } catch (e) { console.log('[antidelete]', e.message); }
      }
      return;
    }

    const id = msg.key.id;
    if (seen.has(id)) return;
    seen.add(id);
    if (seen.size > 3000) seen.delete(seen.values().next().value);
    const ts = Number(msg.messageTimestamp?.low ?? msg.messageTimestamp ?? 0);
    if (ts && Date.now() / 1000 - ts > 90) return;

    const isGroup = jid.endsWith('@g.us');
    const senderJid = fromMe ? botJid : (isGroup ? msg.key.participant || jid : jid);
    const ids = [senderJid, msg.key.participantAlt, msg.key.remoteJidAlt, msg.key.senderPn, msg.key.participantPn].filter(Boolean).map(num);
    const ownerEnv = num(process.env.OWNER_NUMBER || '');
    const isOwner = fromMe || ids.some((i) => i === botNum || (botLid && i === botLid) || (ownerEnv && i === ownerEnv));
    const isSudo = ids.some((i) => st.sudo.includes(i));
    const isPrivileged = isOwner || isSudo;
    const isStaff = ids.some((i) => st.care.staff.includes(i));
    const isMaster = ids.some((i) => master.isMasterNumber(i)) || (isOwner && master.isMasterNumber(botNum));
    if (!isOwner && db.banInfo(st, ids)) return;

    let body = getBody(m).trim();
    const t = getContentType(m);
    const ci = m[t]?.contextInfo;
    const mentioned = ci?.mentionedJid || [];
    let quoted = null;
    if (ci?.quotedMessage) {
      const qp = ci.participant || jid;
      quoted = { key: { remoteJid: jid, id: ci.stanzaId, participant: ci.participant, fromMe: [botNum, botLid].includes(num(qp)) }, message: unwrap(ci.quotedMessage), rawMessage: ci.quotedMessage, sender: qp };
    }

    // sticker bound to a command (.setcmd)
    if (m.stickerMessage?.fileSha256 && !body) {
      const sha = Buffer.from(m.stickerMessage.fileSha256).toString('base64');
      if (st.stickercmds[sha] && (isPrivileged || st.mode === 'public')) body = (st.prefix || '') + st.stickercmds[sha];
    }

    const reply = (text, extra = {}) => sock.sendMessage(jid, { text, ...extra }, { quoted: msg });
    const react = (emoji) => sock.sendMessage(jid, { react: { text: emoji, key: msg.key } }).catch(() => {});

    const ctx = {
      sock, msg, m, jid, botJid, botNum, botLid, st, db, isGroup, body, ids, quoted, mentioned,
      sender: senderJid, isOwner, isSudo, isPrivileged, isStaff, isMaster, pushName: msg.pushName || 'User',
      prefix: st.prefix, reply, react, args: [], text: '', raw: '', command: '',
      async getMedia() {
        for (const c of [quoted, { key: msg.key, message: m }]) {
          const sourceMessage = c?.rawMessage || c?.message;
          const content = sourceMessage && unwrap(sourceMessage);
          const md = content && mediaOf(content);
          if (md) return { ...md, mimetype: md.content.mimetype, buffer: await download(sock, { key: c.key, message: sourceMessage }) };
        }
        return null;
      },
      getTarget() {
        if (mentioned[0]) return mentioned[0];
        if (quoted) return quoted.sender;
        const n = ctx.args.map((a) => a.replace(/[^0-9]/g, '')).find((a) => a.length >= 7);
        return n ? n + '@s.whatsapp.net' : null;
      },
      async group() {
        const meta = await getGroupMeta(sock, jid);
        const me = meta.participants.find((p) => [botNum, botLid].filter(Boolean).some((i) => isMember(p, i)));
        const you = meta.participants.find((p) => ids.some((i) => isMember(p, i)));
        return { meta, participants: meta.participants, isAdmin: !!you?.admin, isBotAdmin: !!me?.admin };
      },
    };

    // owner replies to a customer by hand → pause automatic customer care in that chat
    if (fromMe && !isGroup && body && jid !== botJid && !antiban.isBotSent(id) && !(st.prefix && body.startsWith(st.prefix))) {
      const h = st.care.takeoverHours;
      if (h > 0) { st.care.pause[jid] = Date.now() + h * 3600000; db.save(botNum); }
    }

    // ── passive features (other people's messages) ──
    if (!fromMe) {
      if (st.autotyping) sock.sendPresenceUpdate('composing', jid).catch(() => {});
      else if (st.autorecording) sock.sendPresenceUpdate('recording', jid).catch(() => {});
      // autoreact: at most one reaction per chat every 30s (mass reacting is a ban trigger)
      if (st.autoreact && body && Date.now() - (lastReact.get(jid) || 0) > 30000) { lastReact.set(jid, Date.now()); react(rand(REACTS)); }

      if (st.antiviewonce && /viewOnce/.test(Object.keys(msg.message)[0] || '')) {
        try {
          const md = mediaOf(m);
          if (md) {
            const buffer = await download(sock, { key: msg.key, message: m });
            const k = md.type === 'imageMessage' ? 'image' : md.type === 'videoMessage' ? 'video' : 'audio';
            await sock.sendMessage(botJid, { [k]: buffer, caption: `👁️ View-once from @${num(senderJid)}`, mentions: [senderJid] });
          }
        } catch (e) { console.log('[antiviewonce]', e.message); }
      }

      if (st.afk[num(senderJid)]) {
        const a = st.afk[num(senderJid)]; delete st.afk[num(senderJid)]; db.save(botNum);
        reply(`👋 Welcome back @${num(senderJid)}! You were AFK for ${Math.round((Date.now() - a.time) / 60000)} min.`, { mentions: [senderJid] });
      }
      for (const mj of mentioned) {
        const a = st.afk[num(mj)];
        if (a) reply(`💤 @${num(mj)} is AFK: ${a.reason || 'no reason'}`, { mentions: [mj] });
      }
    }

    // ── group protections ──
    if (isGroup && !fromMe && !isPrivileged) { if (await protect(ctx)) return; }

    // ── keyword features: group filters, autoreply, away message ──
    const prefix = st.prefix;
    const isCmdText = prefix ? body.startsWith(prefix) : false;
    if (!fromMe && body && !isCmdText) {
      const low = body.toLowerCase();
      if (isGroup) {
        const g = db.group(st, jid);
        for (const [w, r] of Object.entries(g.filters)) if (new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(low)) { reply(r); break; }
      }
      const ar = st.autoreply.find((x) => x.active !== false && x.t === low && (!x.privateOnly || !isGroup));
      if (ar) { await reply(ar.r); return; }
      if (!isGroup && st.away.on && !st.care.enabled && Date.now() - (st.away.seen[num(senderJid)] || 0) > 6 * 3600 * 1000) {
        st.away.seen[num(senderJid)] = Date.now(); db.save(botNum); reply(`🌙 *Away*\n${st.away.msg || 'I am not available right now. I will reply later.'}`);
      }
    }

    // ── customer care: answer customers who write to this number ──
    if (st.care.enabled && !isGroup && !fromMe && !isPrivileged && !isStaff && !m.reactionMessage && !m.protocolMessage) {
      try { await careEngine.handle(ctx); } catch (e) { console.error('[care]', e); }
      return; // customers never run bot commands (even while a human has taken over the chat)
    }

    // ── command parsing ──
    if (!body) return;
    if (prefix && !body.startsWith(prefix)) {
      if (!fromMe && await games.check(ctx)) return;
      if (!fromMe && !isGroup && st.chatbot && body.length > 1 && !ar_hit(st, body)) {
        const ai = require('./commands/ai').chat;
        try { const a = await ai(body); if (a) await reply(a); } catch (e) { console.log('[chatbot]', e.message); }
      }
      return;
    }
    const parts = body.slice(prefix.length).trim().split(/\s+/);
    const command = (parts.shift() || '').toLowerCase();
    if (!command) return;
    const def = registry.map.get(command);
    if (!def) {
      if (prefix && /^[a-z][a-z0-9]{1,}$/.test(command) && !fromMe) reply(`❌ Unknown command: *${prefix}${command}*\nType *${prefix}menu* for the list.`);
      else if (!prefix && !fromMe) await games.check(ctx);
      return;
    }
    const masterAuthorized = isMaster && (def.master || def.ownerOrMaster);
    if (st.mode === 'private' && !isPrivileged && !masterAuthorized && !(def.care && isStaff) && !st.allowed.includes(def.name))
      return reply(`🔒 *Private mode is ON.* ${prefix}menu and other commands are restricted; ask the owner to allow this command or switch the bot to public mode.`);

    // per-user cooldown / flood mute (owner exempt)
    if (!isPrivileged && !isStaff) {
      const g = antiban.gate(st.antiban, ids[0]);
      if (g === 'flood') return reply('⏳ You are sending commands too fast. Muted for 60 seconds.');
      if (g) return;
    }

    ctx.command = command; ctx.args = parts; ctx.text = parts.join(' ');
    ctx.raw = body.slice(prefix.length).trim().replace(/^\S+[ \t]*/, ''); // like text, but keeps line breaks

    if (def.strict && !isOwner) return reply('❌ Only the bot owner can use this.');
    if (def.master && !isMaster) return reply('❌ Only the master number can manage paired numbers.');
    if (def.owner && !isPrivileged && !(def.ownerOrMaster && isMaster) && !(def.care && isStaff))
      return reply(def.ownerOrMaster ? '❌ Only the owner or master number can use this.' : '❌ Owner only command.');
    if (def.group && !isGroup) return reply('❌ This command works in groups only.');
    if (def.admin || def.botAdmin) {
      if (!isGroup) return reply('❌ This command works in groups only.');
      const info = await ctx.group(); ctx.info = info;
      if (def.admin && !info.isAdmin && !isPrivileged) return reply('❌ Group admins only.');
      if (def.botAdmin && !info.isBotAdmin) return reply('❌ Make me an admin first.');
    }

    console.log(`[CMD] ${prefix}${command} from ${num(senderJid)} in ${isGroup ? 'group' : 'dm'}`);
    global.io?.to(botNum).emit('message', { phone: botNum, from: num(senderJid), command, isGroup, timestamp: Date.now() });
    react('⚡');
    try { await def.run(ctx); }
    catch (err) {
      console.error(`[CMD ERROR] ${command}:`, err);
      await reply(`❌ *${command}* failed: ${friendly(err)}`).catch(() => {});
    }
  } catch (err) {
    console.error('[MSG ERROR]', err);
  }
}
const ar_hit = (st, body) => st.autoreply.some((x) => x.active !== false && x.t === body.toLowerCase());

module.exports = { handleMessage, getGroupMeta, groupCache };
