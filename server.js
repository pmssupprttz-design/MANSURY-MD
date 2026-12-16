require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const store = require('./bot/store');
const db = require('./bot/db');
const sessionAuth = require('./bot/sessionAuth');
const { requestPair, disconnect, cancelPairing, getStatus, listAll, resumeAll, shutdown, cleanPhone, activeCount } = require('./bot/connection');

const BOT = process.env.BOT_NAME || 'MANSURY-MD';
const PAIR_KEY = process.env.PAIR_KEY || '';           // optional: protects pairing/disconnect on a public site
const PORT = process.env.PORT || process.env.SERVER_PORT || 3000; // SERVER_PORT = Pterodactyl panels
const MAX_AUTOMATIONS = 50;

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CORS_ORIGIN || '*' } });
global.io = io;

app.use((req, res, next) => { // lets a website hosted elsewhere (e.g. Vercel) call this backend
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*'); next();
});
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.get('/health', (_, res) => res.json({ ok: true, bot: BOT, storage: store.kind, bots: activeCount(), uptime: Math.round(process.uptime()) }));
app.get('/api/status/:phone', (req, res) => {
  if (!sessionAdminKeyOk(req.get('x-session-admin-key'))) return res.status(403).json({ error: 'Session admin access required.' });
  try { res.json(getStatus(cleanPhone(req.params.phone))); }
  catch (e) { res.status(400).json({ error: e.message }); }
});

const keyOk = (k) => !PAIR_KEY || k === PAIR_KEY;
const sessionAdminKeyOk = (k) => sessionAuth.isSessionTokenValid(k);
const requireSessionAdmin = (key) => {
  if (!sessionAdminKeyOk(key)) throw new Error('Owner/master login required. Send .key to the bot and enter the one-time key here.');
};
async function getAutomationSettings(rawPhone) {
  const phone = cleanPhone(rawPhone);
  if (!(await listAll()).some((session) => session.phone === phone && session.paired))
    throw new Error('Choose a linked WhatsApp number.');
  return { phone, settings: await db.load(phone) };
}
function automationList(settings) {
  return settings.autoreply.map((automation, index) => ({
    index,
    trigger: automation.t,
    reply: automation.r,
    enabled: automation.active !== false,
    privateOnly: automation.privateOnly === true,
  }));
}
function normalizeAutomation(trigger, reply) {
  const match = typeof trigger === 'string' ? trigger.trim().toLowerCase() : '';
  const response = typeof reply === 'string' ? reply.trim() : '';
  if (!match || match.length > 160) throw new Error('Trigger must be 1–160 characters.');
  if (!response || response.length > 4000) throw new Error('Reply must be 1–4000 characters.');
  return { trigger: match, reply: response };
}

io.on('connection', (socket) => {
  socket.emit('config', { keyRequired: !!PAIR_KEY, sessionLoginEnabled: true, bot: BOT });

  socket.on('session-login', ({ code } = {}) => {
    try {
      const token = sessionAuth.redeemLoginCode(code);
      socket.emit('session-login-result', { ok: true, token });
    } catch (err) {
      socket.emit('session-login-result', { ok: false, message: err.message });
    }
  });

  socket.on('get-status', ({ phone, key } = {}) => {
    try {
      if (!keyOk(key) && !sessionAdminKeyOk(key)) throw new Error('Wrong access key.');
      const p = cleanPhone(phone); socket.join(p); socket.emit('status', getStatus(p));
    } catch (err) {
      socket.emit('pair-failed', { message: err.message });
    }
  });

  socket.on('request-pair', async ({ phone, key } = {}) => {
    try {
      if (!keyOk(key)) throw new Error('Wrong access key.');
      const p = cleanPhone(phone);
      socket.join(p);
      const r = await requestPair(p);
      if (r.already) socket.emit('status', getStatus(p));
    } catch (err) {
      socket.emit('pair-failed', { message: err.message });
    }
  });

  socket.on('disconnect-bot', async ({ phone, key } = {}) => {
    try { requireSessionAdmin(key); await disconnect(phone); }
    catch (err) { socket.emit('pair-failed', { message: err.message }); }
  });

  socket.on('cancel-pairing', async ({ phone, key } = {}) => {
    try {
      if (!keyOk(key)) throw new Error('Wrong pairing access key.');
      await cancelPairing(phone);
    } catch (err) {
      socket.emit('pair-failed', { message: err.message });
    }
  });

  socket.on('list-sessions', async ({ key } = {}) => {
    try {
      requireSessionAdmin(key);
      socket.emit('sessions', await listAll());
    } catch (err) {
      socket.emit('sessions-error', { message: err.message });
    }
  });

  socket.on('list-automations', async ({ phone, key } = {}) => {
    try {
      requireSessionAdmin(key);
      const target = await getAutomationSettings(phone);
      socket.emit('automations', { phone: target.phone, automations: automationList(target.settings) });
    } catch (err) {
      socket.emit('automation-error', { message: err.message });
    }
  });

  socket.on('save-automation', async ({ phone, trigger, reply, key } = {}) => {
    try {
      requireSessionAdmin(key);
      const target = await getAutomationSettings(phone);
      const automation = normalizeAutomation(trigger, reply);
      if (target.settings.autoreply.some((item) => item.t === automation.trigger))
        throw new Error('That exact trigger already exists for this number.');
      if (target.settings.autoreply.length >= MAX_AUTOMATIONS)
        throw new Error(`A number can have up to ${MAX_AUTOMATIONS} automations.`);
      target.settings.autoreply.push({ t: automation.trigger, r: automation.reply, active: true, privateOnly: true });
      db.save(target.phone);
      socket.emit('automation-result', { ok: true, action: 'create', message: 'Automation created and enabled.' });
      socket.emit('automations', { phone: target.phone, automations: automationList(target.settings) });
    } catch (err) {
      socket.emit('automation-result', { ok: false, action: 'create', message: err.message });
    }
  });

  socket.on('update-automation', async ({ phone, index, trigger, reply, key } = {}) => {
    try {
      requireSessionAdmin(key);
      const target = await getAutomationSettings(phone);
      if (!Number.isInteger(index) || index < 0 || index >= target.settings.autoreply.length)
        throw new Error('Automation not found.');
      const update = normalizeAutomation(trigger, reply);
      if (target.settings.autoreply.some((item, itemIndex) => itemIndex !== index && item.t === update.trigger))
        throw new Error('That exact trigger already exists for this number.');
      const automation = target.settings.autoreply[index];
      automation.t = update.trigger;
      automation.r = update.reply;
      automation.privateOnly = true;
      db.save(target.phone);
      socket.emit('automation-result', { ok: true, action: 'update', message: 'Automation updated.' });
      socket.emit('automations', { phone: target.phone, automations: automationList(target.settings) });
    } catch (err) {
      socket.emit('automation-result', { ok: false, action: 'update', message: err.message });
    }
  });

  socket.on('toggle-automation', async ({ phone, index, enabled, key } = {}) => {
    try {
      requireSessionAdmin(key);
      const target = await getAutomationSettings(phone);
      if (!Number.isInteger(index) || index < 0 || index >= target.settings.autoreply.length)
        throw new Error('Automation not found.');
      if (typeof enabled !== 'boolean') throw new Error('Automation state must be on or off.');
      target.settings.autoreply[index].active = enabled;
      db.save(target.phone);
      socket.emit('automation-result', { ok: true, action: 'toggle', message: `Automation ${enabled ? 'enabled' : 'disabled'}.` });
      socket.emit('automations', { phone: target.phone, automations: automationList(target.settings) });
    } catch (err) {
      socket.emit('automation-result', { ok: false, action: 'toggle', message: err.message });
    }
  });

  socket.on('delete-automation', async ({ phone, index, key } = {}) => {
    try {
      requireSessionAdmin(key);
      const target = await getAutomationSettings(phone);
      if (!Number.isInteger(index) || index < 0 || index >= target.settings.autoreply.length)
        throw new Error('Automation not found.');
      target.settings.autoreply.splice(index, 1);
      db.save(target.phone);
      socket.emit('automation-result', { ok: true, action: 'delete', message: 'Automation deleted.' });
      socket.emit('automations', { phone: target.phone, automations: automationList(target.settings) });
    } catch (err) {
      socket.emit('automation-result', { ok: false, action: 'delete', message: err.message });
    }
  });

  socket.on('manage-session', async ({ phone, action, key } = {}) => {
    try {
      requireSessionAdmin(key);
      if (!['disconnect', 'remove'].includes(action)) throw new Error('Invalid session action.');
      const p = cleanPhone(phone);
      if (!(await listAll()).some((session) => session.phone === p)) throw new Error('Session not found.');
      socket.join(p);
      await disconnect(p, { wipeData: action === 'remove' });
      socket.emit('session-action-result', { ok: true, phone: p, action });
      socket.emit('sessions', await listAll());
    } catch (err) {
      socket.emit('session-action-result', { ok: false, message: err.message });
    }
  });
});

async function main() {
  await store.init();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 ${BOT} running on port ${PORT}`);
    resumeAll().catch(console.error);
  });

  // free hosts (Render, Koyeb…) sleep when idle; pinging ourselves keeps the bot connected
  const self = process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL;
  if (self) setInterval(() => fetch(self.replace(/\/$/, '') + '/health').catch(() => {}), 4 * 60 * 1000);
}

let closing = false;
async function stop(sig) {
  if (closing) return; closing = true;
  console.log(`[SYS] ${sig} received — saving data and closing…`);
  setTimeout(() => process.exit(0), 8000).unref();
  try { await shutdown(); await db.flushAll(); await store.close(); } catch (e) { console.error(e.message); }
  process.exit(0);
}
process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
process.on('unhandledRejection', (e) => console.error('[unhandledRejection]', e?.message || e));
process.on('uncaughtException', (e) => console.error('[uncaughtException]', e?.message || e));

main().catch((e) => { console.error('[FATAL]', e.message); process.exit(1); });
