// "Master" numbers may manage other numbers (.pair / .listpair / .remove).
// Master = MASTER_NUMBER / OWNER_NUMBER from .env, otherwise the FIRST number ever paired on this server.
const store = require('./store');
const { num } = require('./util');

let list = [];
const fromEnv = () => `${process.env.MASTER_NUMBER || ''},${process.env.OWNER_NUMBER || ''}`.split(',').map((s) => num(s.trim().replace(/\D/g, ''))).filter((s) => s.length >= 7);

async function load() {
  const saved = await store.get('meta:master');
  list = [...new Set([...fromEnv(), ...(saved ? [saved] : [])])];
  return list;
}
// called when a number connects; first one becomes master if none is configured
async function ensure(phone) {
  if (list.length) return;
  await store.set('meta:master', phone);
  list = [phone];
}
async function forget(phone) { // master number was removed → next paired number becomes master
  if (await store.get('meta:master') === phone) await store.del('meta:master');
  list = list.filter((x) => x !== phone);
}
const all = () => list;
const isMasterNumber = (n) => list.includes(n);

module.exports = { load, ensure, forget, all, isMasterNumber, fromEnv };
