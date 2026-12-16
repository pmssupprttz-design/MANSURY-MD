// Picks where sessions + settings live:
//   STORAGE=file | postgres | mongodb     (auto: DATABASE_URL → postgres, MONGODB_URI → mongodb, else file)
const path = require('path');
let impl = null;

async function init(custom) {
  if (custom) impl = custom;
  else {
    const kind = (process.env.STORAGE || (process.env.DATABASE_URL ? 'postgres' : process.env.MONGODB_URI ? 'mongodb' : 'file')).toLowerCase();
    if (kind === 'postgres' || kind === 'postgresql' || kind === 'pg') {
      if (!process.env.DATABASE_URL) throw new Error('STORAGE=postgres needs DATABASE_URL');
      impl = require('./pg').fromUrl(process.env.DATABASE_URL);
    } else if (kind === 'mongodb' || kind === 'mongo') {
      if (!process.env.MONGODB_URI) throw new Error('STORAGE=mongodb needs MONGODB_URI');
      impl = new (require('./mongo'))(process.env.MONGODB_URI);
    } else {
      impl = new (require('./file'))(process.env.STORAGE_DIR || path.join(__dirname, '../../storage'));
    }
  }
  await impl.init();
  console.log(`[STORE] using ${impl.kind}${impl.kind === 'file' ? ' (' + impl.dir + ') — needs a persistent disk' : ''}`);
  return impl;
}
const need = () => { if (!impl) throw new Error('store not initialised'); return impl; };

module.exports = {
  init,
  get kind() { return impl?.kind; },
  get: async (k) => need().get(k), set: async (k, v) => need().set(k, v), del: async (k) => need().del(k),
  list: async (p) => need().list(p), delPrefix: async (p) => need().delPrefix(p), close: async () => impl?.close(),
};
