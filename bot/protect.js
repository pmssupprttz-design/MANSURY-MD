const { getContentType } = require('@whiskeysockets/baileys');
const { num } = require('./util');
const { addWarning } = require('./warnings');

const flood = new Map();   // jid|sender -> timestamps
const lastMsg = new Map(); // jid|sender -> last time (slowmode)

// Returns true when the message was removed / handled.
async function protect(ctx) {
  const { sock, msg, m, jid, body, sender, st, db, botNum } = ctx;
  const g = db.group(st, jid);
  if (!(g.antilink || g.antibadword || g.antispam || g.antitag || g.antigroupmention ||
    g.antichannelfwd || g.antigroupstatus || g.antibot || g.slowmode)) return false;

  const t = getContentType(m); const ci = m[t]?.contextInfo;
  const key = jid + '|' + num(sender);
  const now = Date.now();
  let reason = null, silent = false;
  let linkViolation = false;

  if (g.antilink && /(https?:\/\/|chat\.whatsapp\.com\/|www\.)\S+/i.test(body)) {
    reason = 'links are not allowed here';
    linkViolation = true;
  }
  else if (g.antibadword && g.badwords.some((w) => w && new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(body))) reason = 'that word is not allowed here';
  else if (g.antitag && (ci?.mentionedJid?.length || 0) >= 6) reason = 'mass tagging is not allowed';
  else if (g.antigroupmention && (ci?.groupMentions?.length || m.groupMentionedMessage)) reason = 'group mentions are not allowed';
  else if (g.antichannelfwd && ci?.forwardedNewsletterMessageInfo) reason = 'forwarding channel posts is not allowed';
  else if (g.antigroupstatus && m.groupStatusMentionMessage) reason = 'group status mentions are not allowed';
  else if (g.antibot && /^BAE5[0-9A-F]{12}$/i.test(msg.key.id || '')) reason = 'bots are not allowed here';
  else if (g.antispam) {
    const a = (flood.get(key) || []).filter((x) => now - x < 8000); a.push(now); flood.set(key, a);
    if (a.length > 5) { reason = 'please do not flood the chat'; silent = a.length > 6; }
  }
  if (!reason && g.slowmode) {
    const last = lastMsg.get(key) || 0;
    if (now - last < g.slowmode * 1000) { reason = `slow mode is on (${g.slowmode}s)`; silent = true; }
    else lastMsg.set(key, now);
  }
  if (flood.size > 3000) flood.delete(flood.keys().next().value);
  if (lastMsg.size > 3000) lastMsg.delete(lastMsg.keys().next().value);
  if (!reason) return false;

  let info;
  try {
    info = await ctx.group();
  } catch (err) {
    console.error('[PROTECT] Could not load group permissions:', err.message);
    return false;
  }
  if (info.isAdmin || !info.isBotAdmin) return false;

  try {
    await sock.sendMessage(jid, { delete: msg.key });
  } catch (err) {
    console.error('[PROTECT] Could not delete violating message:', err.message);
    return false;
  }

  if (linkViolation) {
    const warning = addWarning(g, sender);
    db.save(botNum);
    if (warning.reached) {
      let removalError;
      try {
        const result = await sock.groupParticipantsUpdate(jid, [sender], 'remove');
        const status = result?.[0]?.status;
        if (status && String(status) !== '200') throw new Error(`WhatsApp returned status ${status}`);
      } catch (err) {
        removalError = err;
      }
      if (removalError) {
        console.error('[PROTECT] Could not remove link offender:', removalError.message);
        await sock.sendMessage(jid, {
          text: `⚠️ @${warning.key} reached the link warning limit (${warning.limit}), but I could not remove them. Please check my group admin permissions.`,
          mentions: [sender],
        }).catch((sendErr) => console.error('[PROTECT] Could not report failed removal:', sendErr.message));
      } else {
        delete g.warns[warning.key];
        db.save(botNum);
        await sock.sendMessage(jid, {
          text: `🚫 @${warning.key} reached the link warning limit (${warning.limit}) and was removed.`,
          mentions: [sender],
        }).catch((sendErr) => console.error('[PROTECT] Could not report successful removal:', sendErr.message));
      }
    } else {
      await sock.sendMessage(jid, {
        text: `⚠️ @${warning.key}, links are not allowed. Warning ${warning.count}/${warning.limit}.`,
        mentions: [sender],
      });
    }
    return true;
  }

  if (!silent) {
    await sock.sendMessage(jid, { text: `⚠️ @${num(sender)}, ${reason}.`, mentions: [sender] })
      .catch((err) => console.error('[PROTECT] Could not send warning:', err.message));
  }
  return true;
}

module.exports = { protect };
