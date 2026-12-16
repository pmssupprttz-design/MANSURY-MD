// MongoDB store — works with MongoDB Atlas (free tier) or any MongoDB.
const next = (p) => p.slice(0, -1) + String.fromCharCode(p.charCodeAt(p.length - 1) + 1);

class MongoStore {
  constructor(uri) { this.uri = uri; this.kind = 'mongodb'; }
  async init() {
    let MongoClient; try { ({ MongoClient } = require('mongodb')); } catch { throw new Error('MongoDB selected but the "mongodb" package is missing — run: npm install mongodb'); }
    this.client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 15000 });
    await this.client.connect();
    this.col = this.client.db(process.env.MONGODB_DB || undefined).collection('mansury_kv');
  }
  async get(k) { const d = await this.col.findOne({ _id: k }); return d ? d.v : null; }
  async set(k, v) { await this.col.updateOne({ _id: k }, { $set: { v } }, { upsert: true }); }
  async del(k) { await this.col.deleteOne({ _id: k }); }
  async list(prefix) { return (await this.col.find({ _id: { $gte: prefix, $lt: next(prefix) } }).project({ _id: 1 }).toArray()).map((d) => d._id); }
  async delPrefix(prefix) { await this.col.deleteMany({ _id: { $gte: prefix, $lt: next(prefix) } }); }
  async close() { await this.client?.close().catch(() => {}); }
}
module.exports = MongoStore;
