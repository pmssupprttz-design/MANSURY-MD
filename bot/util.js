const { getContentType, downloadMediaMessage } = require('@whiskeysockets/baileys');
const pino = require('pino');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const logger = pino({ level: 'silent' });
const FFMPEG = (() => { try { return require('ffmpeg-static'); } catch { return 'ffmpeg'; } })();
process.env.FFMPEG_PATH = process.env.FFMPEG_PATH || FFMPEG;

const num = (j = '') => String(j || '').split('@')[0].split(':')[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const pct = () => Math.floor(Math.random() * 101);

function unwrap(m) {
  let x = m;
  for (let i = 0; i < 6 && x; i++) {
    const n = x.ephemeralMessage?.message || x.viewOnceMessage?.message ||
      x.viewOnceMessageV2?.message || x.viewOnceMessageV2Extension?.message ||
      x.documentWithCaptionMessage?.message;
    if (!n) break;
    x = n;
  }
  return x;
}

const MEDIA = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage'];
const mediaOf = (m) => {
  const t = m && getContentType(m);
  return MEDIA.includes(t) ? { type: t, content: m[t] } : null;
};

const download = (sock, msgLike) =>
  downloadMediaMessage(msgLike, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage });

async function fetchJson(url, opts = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(20000), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
async function fetchBuf(url, opts = {}) {
  const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...opts });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

function runtime(sec) {
  sec = Math.floor(sec);
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600),
    m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return `${d ? d + 'd ' : ''}${h}h ${m}m ${s}s`;
}

// run ffmpeg on a buffer, return output buffer
function ffmpeg(buffer, args, outExt = 'mp3') {
  return new Promise((resolve, reject) => {
    const id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    const inp = path.join(os.tmpdir(), `mdi-${id}`);
    const out = path.join(os.tmpdir(), `mdo-${id}.${outExt}`);
    fs.writeFileSync(inp, buffer);
    execFile(FFMPEG, ['-y', '-i', inp, ...args, out], { timeout: 120000 }, (err, _o, stderr) => {
      try {
        if (err) return reject(new Error('ffmpeg: ' + String(stderr || err.message).split('\n').slice(-3).join(' ')));
        resolve(fs.readFileSync(out));
      } finally { fs.rmSync(inp, { force: true }); fs.rmSync(out, { force: true }); }
    });
  });
}

const escXml = (s) => String(s).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
function wrapText(t, max) {
  const words = String(t).split(/\s+/), lines = []; let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > max && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim();
  }
  if (cur) lines.push(cur);
  return lines;
}

module.exports = { logger, num, sleep, rand, pct, unwrap, mediaOf, download, fetchJson, fetchBuf, runtime, ffmpeg, escXml, wrapText, FFMPEG };
