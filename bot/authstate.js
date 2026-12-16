// Baileys auth state stored in the store (file / Postgres / MongoDB) instead of loose files.
const { BufferJSON, initAuthCreds, proto } = require('@whiskeysockets/baileys');
const store = require('./store');

async function useStoreAuthState(phone) {
  const p = `session:${phone}:`;
  let closed = false; // once closed, this instance can no longer write (prevents stale overwrites)

  const raw = await store.get(p + 'creds');
  const creds = raw ? JSON.parse(raw, BufferJSON.reviver) : initAuthCreds();

  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const data = {};
          await Promise.all(ids.map(async (id) => {
            const v = await store.get(`${p}${type}-${id}`);
            let val = v ? JSON.parse(v, BufferJSON.reviver) : null;
            if (type === 'app-state-sync-key' && val) val = proto.Message.AppStateSyncKeyData.fromObject(val);
            data[id] = val;
          }));
          return data;
        },
        set: async (data) => {
          if (closed) return;
          const jobs = [];
          for (const type in data) for (const id in data[type]) {
            const val = data[type][id], key = `${p}${type}-${id}`;
            jobs.push(val ? store.set(key, JSON.stringify(val, BufferJSON.replacer)) : store.del(key));
          }
          await Promise.all(jobs);
        },
      },
    },
    saveCreds: async () => { if (!closed) await store.set(p + 'creds', JSON.stringify(creds, BufferJSON.replacer)); },
    close: () => { closed = true; },
  };
}

// all phone numbers that have a stored session
async function listPhones() {
  const keys = await store.list('session:');
  return [...new Set(keys.map((k) => /^session:(\d+):/.exec(k)?.[1]).filter(Boolean))];
}
async function isPaired(phone) {
  try { const raw = await store.get(`session:${phone}:creds`); return !!(raw && JSON.parse(raw).me); } catch { return false; }
}
const wipe = (phone) => store.delPrefix(`session:${phone}:`);

module.exports = { useStoreAuthState, listPhones, isPaired, wipe };
