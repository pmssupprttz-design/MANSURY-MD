const { jidNormalizedUser } = require('@whiskeysockets/baileys');
const db = require('./db');
const { num, sleep } = require('./util');
const { groupCache } = require('./messageHandler');

const TZ = process.env.TIMEZONE || 'Africa/Dar_es_Salaam';
const hhmm = () => new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const pj = (p) => (typeof p === 'string' ? p : p.id || p.phoneNumber);

function attach(sock) {
  const botNum = () => num(jidNormalizedUser(sock.user?.id || ''));

  sock.ev.on('group-participants.update', async ({ id, participants, action }) => {
    try {
      groupCache.delete(id);
      const st = db.get(botNum());
      const g = st.groups[id]; if (!g) return;
      const jids = participants.map(pj).filter(Boolean);
      const meta = await sock.groupMetadata(id).catch(() => null);
      const me = meta?.participants.find((p) => num(p.id) === botNum() || (sock.user?.lid && num(p.id) === num(sock.user.lid)));
      const botAdmin = !!me?.admin;

      if (action === 'add') {
        // group-banned or fake numbers are removed straight away (needs bot admin)
        const allow = (g.antifakenumber || '').split(',').map((s) => s.trim()).filter(Boolean);
        const bad = jids.filter((j) => (g.banned || []).includes(num(j)) || (allow.length && !allow.some((p) => num(j).startsWith(p))));
        if (bad.length && botAdmin) {
          for (const j of bad) { await sock.groupParticipantsUpdate(id, [j], 'remove').catch(() => {}); await sleep(1200); }
        }
        if (g.welcome) for (const j of jids.filter((x) => !bad.includes(x))) {
          await sock.sendMessage(id, { text: (g.welcomeMsg || '👋 Welcome @user to *{group}*!').replace('@user', '@' + num(j)).replace('{group}', meta?.subject || 'the group'), mentions: [j] });
        }
      }
      if (action === 'remove' && g.goodbye) for (const j of jids) {
        await sock.sendMessage(id, { text: (g.goodbyeMsg || '👋 Goodbye @user, we will miss you.').replace('@user', '@' + num(j)).replace('{group}', meta?.subject || 'the group'), mentions: [j] });
      }
      if (g.adminalerts && (action === 'promote' || action === 'demote')) {
        await sock.sendMessage(id, { text: `🔔 *Admin alert*\n${jids.map((j) => '@' + num(j)).join(', ')} ${action === 'promote' ? 'is now an admin' : 'is no longer an admin'}.`, mentions: jids });
      }
    } catch (e) { console.log('[group-participants]', e.message); }
  });

  sock.ev.on('call', async (calls) => {
    try {
      if (!db.get(botNum()).anticall) return;
      for (const c of calls) if (c.status === 'offer') {
        await sock.rejectCall(c.id, c.from);
        await sock.sendMessage(c.from, { text: '📵 Calls are not allowed. Please send a message instead.' });
      }
    } catch (e) { console.log('[anticall]', e.message); }
  });

  // autobio every 5 minutes
  const bio = setInterval(async () => {
    try { if (sock.user && db.get(botNum()).autobio) await sock.updateProfileStatus(`MANSURY-MD • online • ${new Date().toLocaleTimeString('en-GB', { timeZone: TZ })}`); } catch {}
  }, 5 * 60 * 1000);

  // scheduled lock / unlock (lockat / unlockat), checked every 30s
  let lastMinute = '';
  const sched = setInterval(async () => {
    try {
      if (!sock.user) return;
      const now = hhmm(); if (now === lastMinute) return; lastMinute = now;
      const st = db.get(botNum());
      for (const [id, g] of Object.entries(st.groups)) {
        if (g.lockAt === now) { await sock.groupSettingUpdate(id, 'announcement').catch(() => {}); await sock.sendMessage(id, { text: '🔒 Group closed (scheduled). Only admins can send messages.' }).catch(() => {}); await sleep(1500); }
        if (g.unlockAt === now) { await sock.groupSettingUpdate(id, 'not_announcement').catch(() => {}); await sock.sendMessage(id, { text: '🔓 Group opened (scheduled). Everyone can send messages.' }).catch(() => {}); await sleep(1500); }
      }
    } catch {}
  }, 30000);

  return () => { clearInterval(bio); clearInterval(sched); };
}
module.exports = { attach };
