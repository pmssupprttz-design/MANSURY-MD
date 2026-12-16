const fs = require('fs');
const path = require('path');
const store = require('./store');
const LEGACY = path.join(__dirname, '../data');

const DEFAULTS = () => ({
  prefix: '.', mode: 'public', sudo: [], bans: {}, afk: {},
  autotyping: false, autorecording: false, autoreact: false, autostatus: false,
  autoviewstatusreact: false, statusReactEmoji: '❤️',
  anticall: false, antidelete: false, antiviewonce: false, autobio: false,
  chatbot: false, ghost: false, aza: '', stickercmds: {}, autoreply: [], away: { on: false, msg: '', seen: {} },
  antiban: { enabled: true, perMinute: 20, cooldown: 2, typing: true },
  allowed: [], persona: '',
  biz: {
    name: 'Mansury', website: '', hours: '', contact: '', payment: '', prices: '', greeting: '', fallback: '',
    location: 'Kigamboni Kisiwani, Tanzania',
    about: 'We provide graphic & print design, computer and technical services, and business management software.',
    services: 'Graphic & print design\nComputer repair & technical support\nNetworking\nCCTV installation\nSoftware installation\nBusiness software: Mansury Pharmacy Management System and management systems for retail, laboratory and general business',
  },
  care: { enabled: false, notify: 'new', staff: [], pause: {}, tickets: [], nextId: 1, customers: {}, faqs: [], takeoverHours: 2, maxPerHour: 12 },
  groups: {},
});
const GDEF = () => ({
  welcome: false, goodbye: false, welcomeMsg: '', goodbyeMsg: '', rules: '', warns: {}, warnLimit: 3,
  antilink: false, antibadword: false, badwords: [], antispam: false, antitag: false,
  antigroupmention: false, antichannelfwd: false, antigroupstatus: false, antibot: false,
  slowmode: 0, antifakenumber: '', adminalerts: false, lockAt: '', unlockAt: '', banned: [], filters: {},
});
const cache = new Map();
const timers = new Map();
const key = (n) => 'data:' + n;

function build(data) {
  const st = Object.assign(DEFAULTS(), data);
  st.antiban = Object.assign(DEFAULTS().antiban, st.antiban);
  st.away = Object.assign(DEFAULTS().away, st.away);
  st.biz = Object.assign(DEFAULTS().biz, st.biz);
  st.care = Object.assign(DEFAULTS().care, st.care);
  if (Array.isArray(st.banned)) { for (const n of st.banned) st.bans[n] ||= { reason: '', until: null }; delete st.banned; }
  return st;
}

// must be awaited once per number before the bot starts handling messages
async function load(botNum) {
  if (cache.has(botNum)) return cache.get(botNum);
  let data = {};
  try {
    const raw = await store.get(key(botNum));
    if (raw) data = JSON.parse(raw);
    else { const f = path.join(LEGACY, botNum + '.json'); if (fs.existsSync(f)) data = JSON.parse(fs.readFileSync(f, 'utf8')); } // old versions
  } catch (e) { console.error('[DB] load failed:', e.message); }
  const st = build(data);
  cache.set(botNum, st);
  return st;
}
function get(botNum) {
  if (!cache.has(botNum)) cache.set(botNum, build({})); // normally loaded already
  return cache.get(botNum);
}
const write = (botNum) => store.set(key(botNum), JSON.stringify(cache.get(botNum))).catch((e) => console.error('[DB] save failed:', e.message));
function save(botNum) {
  clearTimeout(timers.get(botNum));
  timers.set(botNum, setTimeout(() => { timers.delete(botNum); write(botNum); }, 800));
}
// write everything that is waiting (used on shutdown)
async function flushAll() {
  const pending = [...timers.keys()];
  for (const n of pending) { clearTimeout(timers.get(n)); timers.delete(n); }
  await Promise.all(pending.map(write));
}
const group = (st, jid) => (st.groups[jid] = Object.assign(GDEF(), st.groups[jid]));

function banInfo(st, ids) {
  for (const i of ids) {
    const b = st.bans[i]; if (!b) continue;
    if (b.until && b.until < Date.now()) { delete st.bans[i]; continue; }
    return b;
  }
  return null;
}
module.exports = { load, get, save, flushAll, group, banInfo };
