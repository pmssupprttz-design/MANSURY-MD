// Anti-ban layer: makes the bot behave like a careful human.
//  • per-chat spacing + a global messages/minute cap (queued, never dropped)
//  • "typing…" before text replies
//  • per-user command cooldown + flood mute
// Nothing can *guarantee* a WhatsApp account is never banned (Baileys is unofficial),
// but bulk/fast/identical sending is what triggers bans, and this removes it.
const { generateMessageID } = require('@whiskeysockets/baileys');
const { sleep } = require('./util');

// ids of messages sent by the bot itself (so a reply the bot sends is never mistaken for the owner typing)
const botSent = new Set();
const isBotSent = (id) => botSent.has(id);
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

function install(sock, getSt) {
  const orig = sock.sendMessage.bind(sock);
  const chatNext = new Map();
  const stamps = [];

  sock.sendMessage = async (jid, content = {}, opts = {}) => {
    const mid = opts.messageId || generateMessageID();
    botSent.add(mid); if (botSent.size > 5000) botSent.delete(botSent.values().next().value);
    opts = { ...opts, messageId: mid };
    const cfg = getSt()?.antiban;
    if (!cfg?.enabled) return orig(jid, content, opts);

    const light = !!(content.react || content.delete || content.edit);
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 60000) stamps.shift();

    let wait = Math.max(0, (chatNext.get(jid) || 0) - now);
    if (!light && stamps.length >= cfg.perMinute) wait = Math.max(wait, 60000 - (now - stamps[0]) + rnd(300, 900));
    // reserve the slot synchronously so concurrent sends queue up in order
    chatNext.set(jid, now + wait + (light ? rnd(250, 500) : rnd(700, 1500)));
    if (!light) stamps.push(now + wait);
    if (chatNext.size > 500) chatNext.delete(chatNext.keys().next().value);

    if (wait) await sleep(wait);
    if (cfg.typing && !light && typeof content.text === 'string' && content.text) {
      try {
        await sock.sendPresenceUpdate('composing', jid);
        await sleep(Math.min(2200, 250 + content.text.length * 6));
        await sock.sendPresenceUpdate('paused', jid);
      } catch {}
    }
    return orig(jid, content, opts);
  };
}

// command gate: returns null if allowed, or a string ('mute' | 'cooldown') if blocked
const hist = new Map(); // id -> { times:[], mutedUntil }
function gate(cfg, id) {
  if (!cfg?.enabled) return null;
  const now = Date.now();
  const h = hist.get(id) || { times: [], mutedUntil: 0 };
  hist.set(id, h);
  if (h.mutedUntil > now) return 'mute';
  h.times = h.times.filter((t) => now - t < 10000);
  if (h.times.length >= 8) { h.mutedUntil = now + 60000; return 'flood'; }
  if (h.times.length && now - h.times[h.times.length - 1] < cfg.cooldown * 1000) return 'cooldown';
  h.times.push(now);
  if (hist.size > 2000) hist.delete(hist.keys().next().value);
  return null;
}

module.exports = { install, gate, isBotSent };
