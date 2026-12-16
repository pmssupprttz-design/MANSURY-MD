const fs = require('fs');
const path = require('path');

// One small file per key. Needs a *persistent* disk (VPS, panel, Railway/Render volume).
class FileStore {
  constructor(dir) { this.dir = dir; this.kind = 'file'; }
  async init() { fs.mkdirSync(this.dir, { recursive: true }); }
  _p(k) { return path.join(this.dir, encodeURIComponent(k) + '.json'); }
  async get(k) { try { return fs.readFileSync(this._p(k), 'utf8'); } catch { return null; } }
  async set(k, v) { const p = this._p(k), t = p + '.tmp'; fs.writeFileSync(t, v); fs.renameSync(t, p); }
  async del(k) { fs.rmSync(this._p(k), { force: true }); }
  async list(prefix) {
    return fs.readdirSync(this.dir).filter((f) => f.endsWith('.json')).map((f) => decodeURIComponent(f.slice(0, -5))).filter((k) => k.startsWith(prefix));
  }
  async delPrefix(prefix) { for (const k of await this.list(prefix)) await this.del(k); }
  async close() {}
}
module.exports = FileStore;
