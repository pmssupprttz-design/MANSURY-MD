const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  Browsers,
  delay,
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const { handleMessage } = require('./messageHandler');
const { attach } = require('./events');
const antiban = require('./antiban');
const db = require('./db');
const auth = require('./authstate');
const master = require('./master');
const store = require('./store');
const BOT = process.env.BOT_NAME || 'MANSURY-MD';

const MAX_SESSIONS = parseInt(process.env.MAX_SESSIONS || '10', 10);
const logger = pino({ level: 'silent' });
const PENDING_NOTICES_KEY = 'meta:pending-inbox-notices';

// phone -> { sock, connected, connecting, codeSent, name, startedAt, retries }
const sessions = new Map();
let inboxNoticeChain = Promise.resolve();

const emit = (phone, event, data = {}) => {
  global.io?.to(phone).emit(event, { phone, ...data });
  if (['connected', 'connecting', 'disconnected', 'logged-out', 'pair-failed'].includes(event))
    global.io?.emit('sessions-changed');
  // callbacks used when a number is paired from inside WhatsApp (.pair command)
  const h = sessions.get(phone)?.hooks;
  try {
    if (event === 'pairing-code') h?.onCode?.(data.code);
    if (event === 'pair-failed') h?.onFail?.(data.message);
    if (event === 'connected') { h?.onConnected?.(data.name); const e = sessions.get(phone); if (e) e.hooks = null; }
  } catch {}
};

function cleanPhone(raw) {
  const p = String(raw || '').replace(/[^0-9]/g, '');
  if (p.length < 7 || p.length > 15)
    throw new Error('Invalid phone number. Use country code, e.g. 255712345678');
  return p;
}

function getStatus(phone) {
  const s = sessions.get(phone);
  if (!s) return { phone, connected: false, connecting: false, uptime: null };
  return {
    phone,
    connected: s.connected,
    connecting: s.connecting,
    name: s.name,
    uptime: s.startedAt ? Date.now() - s.startedAt : null,
  };
}

function scheduleReconnect(phone, entry, code) {
  if (entry.retryTimer) clearTimeout(entry.retryTimer);
  const retry = entry.retries++;
  const wait = code === DisconnectReason.restartRequired
    ? 1000
    : Math.min(300000, 2000 * 2 ** Math.min(retry, 8)) + Math.floor(Math.random() * 5000);
  entry.connecting = true;
  console.warn(`[BOT] ${phone} reconnecting in ${Math.ceil(wait / 1000)}s (attempt ${entry.retries})`);
  emit(phone, 'connecting', { retryIn: wait });
  entry.retryTimer = setTimeout(async () => {
    entry.retryTimer = null;
    if (sessions.get(phone) !== entry || entry.disconnecting) return;
    try {
      await startSession(phone);
    } catch (err) {
      entry.connecting = false;
      console.error(`[BOT] reconnect attempt for ${phone} failed:`, err.message);
      scheduleReconnect(phone, entry);
    }
  }, wait);
}

async function startSession(phone, { requestCode = false, hooks } = {}) {
  await db.load(phone); // settings must be ready before any message is handled
  const entry = sessions.get(phone) || { retries: 0, codeSent: false };
  if (hooks) entry.hooks = hooks;
  entry.authClose?.(); // the previous socket must not overwrite newer credentials
  const { state, saveCreds, close } = await auth.useStoreAuthState(phone);
  entry.authClose = close;
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    logger,
    printQRInTerminal: false,
    browser: Browsers.macOS('Chrome'),   // needed for pairing code to work
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, logger),
    },
    syncFullHistory: false,
    markOnlineOnConnect: false,
    generateHighQualityLinkPreview: false,
    getMessage: async () => undefined,
  });
  Object.assign(entry, { sock, connected: false, connecting: true });
  sessions.set(phone, entry);

  sock.ev.on('creds.update', saveCreds);
  const cleanup = attach(sock);
  antiban.install(sock, () => (sock.user ? db.get(sock.user.id.split(':')[0].split('@')[0]) : null));

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    // 'notify' = incoming, 'append' = messages you send from your own phone
    if (type !== 'notify' && type !== 'append') return;
    for (const msg of messages) {
      if (msg.message) await handleMessage(sock, msg, type);
    }
  });

  const sendCode = async () => {
    if (entry.sock !== sock || entry.codeSent || sock.authState.creds.registered) return;
    entry.codeSent = true;
    try {
      await delay(1500);
      const raw = await sock.requestPairingCode(phone);
      const code = raw?.match(/.{1,4}/g)?.join('-') || raw;
      console.log(`[BOT] Pairing code for ${phone}: ${code}`);
      emit(phone, 'pairing-code', { code });
    } catch (err) {
      console.error('[BOT] requestPairingCode failed:', err.message);
      emit(phone, 'pair-failed', { message: 'Could not get a pairing code: ' + err.message });
      await dropSession(phone, false);
    }
  };

  async function deliverPendingNotices(notices) {
    const pending = [];
    for (const notice of notices) {
      let delivered = false;
      for (const [senderPhone, session] of sessions) {
        if (!session.connected || !session.sock) continue;
        if (notice.to === senderPhone) continue;
        try {
          const destination = `${notice.to}@s.whatsapp.net`;
          await session.sock.sendMessage(destination, { text: notice.text });
          delivered = true;
          console.log(`[BOT] inbox notice delivered to +${notice.to}`);
          break;
        } catch (err) {
          console.error(`[BOT] inbox notice via +${senderPhone} failed:`, err.message);
        }
      }
      if (!delivered) pending.push(notice);
    }
    if (pending.length) await store.set(PENDING_NOTICES_KEY, JSON.stringify(pending));
    else await store.del(PENDING_NOTICES_KEY);
    if (pending.length) console.warn(`[BOT] ${pending.length} inbox notice(s) remain queued; configure OWNER_NUMBER as a separate WhatsApp number.`);
  }

  function enqueueInboxNotice(text, extraRecipients = []) {
    const operation = inboxNoticeChain.then(async () => {
      const raw = await store.get(PENDING_NOTICES_KEY);
      const pending = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(pending)) throw new Error('Stored inbox notices are not a list.');
      const recipients = new Set([...master.all(), ...master.fromEnv(), ...extraRecipients]);
      for (const to of recipients) pending.push({ to, text });
      if (pending.length) await store.set(PENDING_NOTICES_KEY, JSON.stringify(pending));
      await deliverPendingNotices(pending);
    });
    inboxNoticeChain = operation.catch((err) => console.error('[BOT] inbox notice queue failed:', err.message));
    return inboxNoticeChain;
  }

  function flushInboxNotices() {
    const operation = inboxNoticeChain.then(async () => {
      const raw = await store.get(PENDING_NOTICES_KEY);
      if (!raw) return;
      const pending = JSON.parse(raw);
      if (!Array.isArray(pending)) throw new Error('Stored inbox notices are not a list.');
      await deliverPendingNotices(pending);
    });
    inboxNoticeChain = operation.catch((err) => console.error('[BOT] inbox notice queue failed:', err.message));
    return inboxNoticeChain;
  }

  // fallback in case no qr event arrives
  if (requestCode) setTimeout(sendCode, 5000);

  sock.ev.on('connection.update', async (u) => {
    if (entry.sock !== sock) return; // stale socket
    const { connection, lastDisconnect, qr } = u;

    if (qr && requestCode) sendCode();

    if (connection === 'open') {
      entry.connected = true;
      entry.connecting = false;
      entry.retries = 0;
      entry.retryNotified = false;
      entry.startedAt = Date.now();
      entry.name = sock.user?.name || BOT;
      console.log(`[BOT] ✅ ${phone} connected`);
      try { await master.ensure(phone); }
      catch (err) { console.error('[BOT] could not set master number:', err.message); }
      await flushInboxNotices();
      emit(phone, 'connected', { name: entry.name });
      const connectedText = `🌌 *${BOT} session connected!*\nNumber: +${phone}\nBot is online. Send *.menu* to see all commands.`;
      await delay(2000);
      await enqueueInboxNotice(connectedText, [phone]);
      console.log('[BOT] connected notice sent or queued');
    }

    if (connection === 'close') {
      cleanup();
      entry.connected = false;
      entry.connecting = false;
      const code = lastDisconnect?.error?.output?.statusCode;
      const paired = !!sock.authState.creds.me;
      console.log(`[BOT] ${phone} closed. code=${code} paired=${paired}`);

      if (entry.disconnecting) return;

      if (code === DisconnectReason.loggedOut) {
        if (!entry.disconnectNotified && !entry.disconnecting) {
          entry.disconnectNotified = true;
          await enqueueInboxNotice(`⚠️ *${BOT} session disconnected*\nNumber: +${phone}\nReason: Logged out. Pair the number again to reconnect.`, [phone]);
        }
        await dropSession(phone, false);
        emit(phone, 'logged-out');
        return;
      }
      if (code === DisconnectReason.connectionReplaced) {
        if (!entry.disconnectNotified && !entry.disconnecting) {
          entry.disconnectNotified = true;
          await enqueueInboxNotice(`⚠️ *${BOT} session disconnected*\nNumber: +${phone}\nReason: Session opened elsewhere.`, [phone]);
        }
        sessions.delete(phone);
        emit(phone, 'disconnected', { reason: 'Session opened elsewhere' });
        return;
      }
      // not paired and not the post-pairing restart → pairing failed/expired
      if (!paired && code !== DisconnectReason.restartRequired) {
        emit(phone, 'pair-failed', { message: 'Pairing was not completed. Try again.' });
        await dropSession(phone, false);
        return;
      }
      if (entry.retries >= 11 && !entry.retryNotified) {
        entry.retryNotified = true;
        await enqueueInboxNotice(`⚠️ *${BOT} is still reconnecting*\nNumber: +${phone}\nThe session is temporarily offline. Reconnection attempts will continue automatically.`, [phone]);
      }
      scheduleReconnect(phone, entry, code);
    }
  });
}

async function dropSession(phone, logout) {
  const s = sessions.get(phone);
  sessions.delete(phone);
  if (s?.retryTimer) clearTimeout(s.retryTimer);
  s?.authClose?.();
  if (s?.sock) {
    try { logout ? await s.sock.logout() : s.sock.end(undefined); } catch {}
  }
  await auth.wipe(phone);
}

async function requestPair(rawPhone, hooks) {
  const phone = cleanPhone(rawPhone);
  const existing = sessions.get(phone);

  if (existing?.connected) return { phone, already: true };

  // A paired session on disk that isn't running: just start it.
  if (!existing && await auth.isPaired(phone)) {
    await startSession(phone);
    return { phone, already: true };
  }
  if (!existing && sessions.size >= MAX_SESSIONS) throw new Error(`This server is full (${MAX_SESSIONS} bots). Ask the owner to raise MAX_SESSIONS.`);
  // Anything else is stale/half-finished: wipe so WhatsApp issues a fresh code.
  await dropSession(phone, false);
  await startSession(phone, { requestCode: true, hooks });
  return { phone, started: true };
}

async function disconnect(rawPhone, { wipeData = false } = {}) {
  const phone = cleanPhone(rawPhone);
  const entry = sessions.get(phone);
  if (entry) entry.disconnecting = true;
  await dropSession(phone, true);
  if (!entry?.disconnectNotified) {
    if (entry) entry.disconnectNotified = true;
    await enqueueInboxNotice(`⚠️ *${BOT} session disconnected*\nNumber: +${phone}\nReason: Disconnected by you.`, [phone]);
  }
  await master.forget(phone);
  if (wipeData) await store.del('data:' + phone);
  emit(phone, 'disconnected', { reason: 'Disconnected by you' });
}

async function cancelPairing(rawPhone) {
  const phone = cleanPhone(rawPhone);
  const entry = sessions.get(phone);
  if (!entry || entry.connected || await auth.isPaired(phone))
    throw new Error('This number has an active paired session; use owner/master session management to disconnect it.');
  entry.disconnecting = true;
  await dropSession(phone, false);
  emit(phone, 'disconnected', { reason: 'Pairing cancelled' });
}

// On boot: resume fully-paired sessions only, delete half-finished ones
async function resumeAll() {
  await master.load();
  for (const phone of await auth.listPhones()) {
    if (await auth.isPaired(phone)) {
      console.log('[BOT] Resuming session', phone);
      startSession(phone).catch(console.error);
      await delay(1500 + Math.floor(Math.random() * 1500)); // stagger so many bots don't connect in the same second
    } else {
      await auth.wipe(phone);
    }
  }
}

// graceful shutdown: close sockets WITHOUT logging out so sessions survive restarts
async function shutdown() {
  for (const [, s] of sessions) { s.authClose?.(); try { s.sock?.end(undefined); } catch {} }
}

async function listAll() {
  const phones = await auth.listPhones();
  return Promise.all(phones.map(async (p) => ({ phone: p, paired: await auth.isPaired(p), ...getStatus(p) })));
}

module.exports = { listAll, requestPair, disconnect, cancelPairing, getStatus, resumeAll, shutdown, cleanPhone, activeCount: () => sessions.size };
