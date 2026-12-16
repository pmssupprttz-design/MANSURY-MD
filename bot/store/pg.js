// PostgreSQL store — works with Supabase, Neon, Render/Railway/Heroku Postgres, any Postgres.
const next = (p) => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) + 1);

class PgStore {
  constructor(pool) { this.pool = pool; this.kind = 'postgres'; }
  static fromUrl(url) {
    let Pool; try { ({ Pool } = require('pg')); } catch { throw new Error('Postgres selected but the "pg" package is missing — run: npm install pg'); }
    const local = /localhost|127\.0\.0\.1/.test(url);
    const ssl = process.env.PGSSL === 'false' || local ? false : { rejectUnauthorized: false };
    return new PgStore(new Pool({ connectionString: url, ssl, max: 5 }));
  }
  async init() { await this.pool.query('CREATE TABLE IF NOT EXISTS mansury_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)'); }
  async get(k) { const r = await this.pool.query('SELECT value FROM mansury_kv WHERE key = $1', [k]); return r.rows[0]?.value ?? null; }
  async set(k, v) { await this.pool.query('INSERT INTO mansury_kv (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value', [k, v]); }
  async del(k) { await this.pool.query('DELETE FROM mansury_kv WHERE key = $1', [k]); }
  async list(prefix) { const r = await this.pool.query('SELECT key FROM mansury_kv WHERE key >= $1 AND key < $2', [prefix, next(prefix)]); return r.rows.map((x) => x.key); }
  async delPrefix(prefix) { await this.pool.query('DELETE FROM mansury_kv WHERE key >= $1 AND key < $2', [prefix, next(prefix)]); }
  async close() { await this.pool.end().catch(() => {}); }
}
module.exports = PgStore;
