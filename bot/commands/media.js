const sharp = require('sharp');
const webp = require('node-webpmux');
const QRCode = require('qrcode');
const { ffmpeg, fetchBuf, escXml, wrapText } = require('../util');
const BOT = process.env.BOT_NAME || 'MANSURY-MD';
const FONT = "DejaVu Sans, Inter, Arial, sans-serif";

async function needMedia(c, types) {
  const md = await c.getMedia();
  if (!md || (types && !types.includes(md.type))) { await c.reply(`Reply to ${types ? types.map((t) => t.replace('Message', '')).join(' / ') : 'a media message'} first.`); return null; }
  return md;
}
function exifFor(pack, author) {
  const json = Buffer.from(JSON.stringify({ 'sticker-pack-id': 'mansury-md', 'sticker-pack-name': pack || BOT, 'sticker-pack-publisher': author || '', emojis: ['✨'] }));
  const head = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
  head.writeUInt32LE(json.length, 14);
  return Buffer.concat([head, json]);
}
// image / sticker / video / gif  ->  WhatsApp sticker (webp 512x512 with pack + author)
async function mkSticker(buf, pack, author, kind = 'image') {
  let out;
  if (kind === 'video') {
    out = await ffmpeg(buf, ['-vf', 'scale=512:512:force_original_aspect_ratio=decrease,fps=12,pad=512:512:-1:-1:color=0x00000000', '-loop', '0', '-t', '6', '-an', '-c:v', 'libwebp', '-quality', '40', '-compression_level', '6'], 'webp');
  } else {
    out = await sharp(buf, { animated: false }).resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).webp({ quality: 70 }).toBuffer();
  }
  const img = new webp.Image(); await img.load(out); img.exif = exifFor(pack, author);
  return img.save(null);
}

// ── image effects ──
const fx = (name, fn, desc) => ({
  name, category: 'CONVERTER',
  run: async (c) => {
    const md = await needMedia(c, ['imageMessage', 'stickerMessage']); if (!md) return;
    const out = await fn(sharp(md.buffer, { animated: false }), c).png().toBuffer();
    await c.sock.sendMessage(c.jid, { image: out, caption: `✅ ${name}` }, { quoted: c.msg });
  },
});

// ── audio effects (ffmpeg -af) ──
const AUDIO = {
  bass: 'equalizer=f=54:width_type=o:width=2:g=20', deep: 'asetrate=44100*0.7,aresample=44100,atempo=1.3',
  blown: 'acrusher=.1:1:64:0:log', earrape: 'volume=12', fast: 'atempo=1.6', slow: 'atempo=0.7',
  fat: 'atempo=0.8,asetrate=44100*0.9,aresample=44100', squirrel: 'asetrate=44100*1.6,aresample=44100,atempo=0.9',
  nightcore: 'asetrate=44100*1.25,aresample=44100,atempo=1.06', robot: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
  areverse: 'areverse', '8d': 'apulsator=hz=0.3', echo: 'aecho=0.8:0.9:1000:0.3', reverb: 'aecho=0.8:0.88:60:0.4',
  vibrato: 'vibrato=f=6', tremolo: 'tremolo=f=8:d=0.8', radio: 'highpass=f=400,lowpass=f=3000,volume=1.5',
  alien: 'aphaser=in_gain=0.4:out_gain=0.74:delay=3:decay=0.4:speed=0.5,asetrate=44100*0.9,aresample=44100',
};
const aud = (name, filter) => ({
  name, category: 'AUDIO',
  run: async (c) => {
    const md = await needMedia(c, ['audioMessage', 'videoMessage']); if (!md) return;
    const f = typeof filter === 'function' ? filter(c) : filter;
    if (!f) return;
    const out = await ffmpeg(md.buffer, ['-vn', '-af', f, '-b:a', '128k'], 'mp3');
    await c.sock.sendMessage(c.jid, { audio: out, mimetype: 'audio/mpeg' }, { quoted: c.msg });
  },
});

// ── text → image helpers ──
function textSvg(text, { bg, fg, size = 512, font = FONT, weight = 700, blur = 0 }) {
  const lines = wrapText(text, 14).slice(0, 8);
  const fs = Math.max(34, Math.min(110, Math.floor(size / (lines.length + 1.2))));
  const lh = fs * 1.15, y0 = size / 2 - ((lines.length - 1) * lh) / 2 + fs * 0.33;
  const tspans = lines.map((l, i) => `<text x="50%" y="${y0 + i * lh}" text-anchor="middle" font-family="${font}" font-size="${fs}" font-weight="${weight}" fill="${fg}">${escXml(l)}</text>`).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="${bg}"/>${blur ? `<filter id="b"><feGaussianBlur stdDeviation="${blur}"/></filter><g filter="url(#b)">${tspans}</g>` : tspans}</svg>`);
}
const bratPng = (t) => sharp(textSvg(t.toLowerCase(), { bg: '#8ACE00', fg: '#000', blur: 0.9, weight: 500 })).png().toBuffer();
const ttpPng = (t) => sharp(textSvg(t, { bg: 'transparent', fg: '#ffffff', weight: 900 })).png().toBuffer();

module.exports = [
  // ───────── CONVERTER ─────────
  { name: 'sticker', aliases: ['s'], category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c, ['imageMessage', 'videoMessage', 'stickerMessage']); if (!md) return;
      const [pack, author] = c.text.split('|').map((x) => x.trim());
      await c.sock.sendMessage(c.jid, { sticker: await mkSticker(md.buffer, pack, author ?? c.pushName, md.type === 'videoMessage' ? 'video' : 'image') }, { quoted: c.msg });
  } },
  { name: 'take', category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c, ['stickerMessage', 'imageMessage', 'videoMessage']); if (!md) return;
      const [pack, author] = (c.text || `${c.pushName}|${BOT}`).split('|').map((x) => x.trim());
      await c.sock.sendMessage(c.jid, { sticker: await mkSticker(md.buffer, pack, author || '', md.type === 'videoMessage' ? 'video' : 'image') }, { quoted: c.msg });
  } },
  { name: 'simage', aliases: ['toimg'], category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c, ['stickerMessage']); if (!md) return;
      await c.sock.sendMessage(c.jid, { image: await sharp(md.buffer).png().toBuffer(), caption: '🖼 Done' }, { quoted: c.msg });
  } },
  { name: 'ttp', aliases: ['attp'], category: 'CONVERTER', run: async (c) => {
      if (!c.text) return c.reply('Give some text.');
      await c.sock.sendMessage(c.jid, { sticker: await mkSticker(await ttpPng(c.text), BOT, c.pushName) }, { quoted: c.msg });
  } },
  { name: 'brat', category: 'CONVERTER', run: async (c) => {
      if (!c.text) return c.reply('Give some text.');
      await c.sock.sendMessage(c.jid, { sticker: await mkSticker(await bratPng(c.text), BOT, c.pushName) }, { quoted: c.msg });
  } },
  { name: 'bratimg', category: 'CONVERTER', run: async (c) => {
      if (!c.text) return c.reply('Give some text.');
      await c.sock.sendMessage(c.jid, { image: await bratPng(c.text) }, { quoted: c.msg });
  } },
  fx('blur', (s) => s.blur(10)), fx('grayscale', (s) => s.grayscale()), fx('invert', (s) => s.negate({ alpha: false })),
  fx('sepia', (s) => s.recomb([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]])),
  fx('sharpen', (s) => s.sharpen({ sigma: 3 })), fx('crop', (s) => s.resize(512, 512, { fit: 'cover' })),
  { name: 'circle', aliases: ['round'], category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c, ['imageMessage', 'stickerMessage']); if (!md) return;
      const mask = Buffer.from('<svg width="512" height="512"><circle cx="256" cy="256" r="256"/></svg>');
      const out = await sharp(md.buffer).resize(512, 512, { fit: 'cover' }).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
      await c.sock.sendMessage(c.jid, { sticker: await mkSticker(out, BOT, c.pushName) }, { quoted: c.msg });
  } },
  { name: 'getpp', category: 'CONVERTER', run: async (c) => {
      const t = c.getTarget() || c.sender;
      const url = await c.sock.profilePictureUrl(t, 'image').catch(() => null);
      if (!url) return c.reply('No profile photo (or it is private).');
      await c.sock.sendMessage(c.jid, { image: { url } }, { quoted: c.msg });
  } },
  { name: 'tourl', category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c); if (!md) return;
      const fd = new FormData(); fd.append('reqtype', 'fileupload');
      fd.append('fileToUpload', new Blob([md.buffer], { type: md.mimetype }), 'file.' + (md.mimetype?.split('/')[1]?.split(';')[0] || 'bin'));
      const r = await fetch('https://catbox.moe/user/api.php', { method: 'POST', body: fd, signal: AbortSignal.timeout(60000) });
      const t = await r.text(); if (!t.startsWith('http')) throw new Error('upload failed');
      await c.reply('🔗 ' + t);
  } },
  { name: 'tomp3', category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c, ['audioMessage', 'videoMessage']); if (!md) return;
      await c.sock.sendMessage(c.jid, { audio: await ffmpeg(md.buffer, ['-vn', '-b:a', '128k'], 'mp3'), mimetype: 'audio/mpeg' }, { quoted: c.msg });
  } },
  { name: 'tovn', category: 'CONVERTER', run: async (c) => {
      const md = await needMedia(c, ['audioMessage', 'videoMessage']); if (!md) return;
      const out = await ffmpeg(md.buffer, ['-vn', '-c:a', 'libopus', '-b:a', '48k', '-ar', '48000', '-ac', '1'], 'ogg');
      await c.sock.sendMessage(c.jid, { audio: out, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: c.msg });
  } },
  { name: 'qrcode', aliases: ['qr'], category: 'TOOLS', run: async (c) => {
      if (!c.text) return c.reply('Give the text or link to encode.');
      await c.sock.sendMessage(c.jid, { image: await QRCode.toBuffer(c.text, { width: 512, margin: 2 }) }, { quoted: c.msg });
  } },
  { name: 'ss', aliases: ['ssweb'], category: 'TOOLS', run: async (c) => {
      const u = /^https?:\/\//.test(c.text) ? c.text : 'https://' + c.text; if (!c.text) return c.reply('Give a website URL.');
      const buf = await fetchBuf('https://image.thum.io/get/width/1280/crop/900/' + u);
      await c.sock.sendMessage(c.jid, { image: buf, caption: u }, { quoted: c.msg });
  } },

  // ───────── AUDIO ─────────
  ...Object.entries(AUDIO).map(([n, f]) => aud(n, f)),
  aud('volume', (c) => { const v = parseFloat(c.args[0]); if (!(v > 0 && v <= 20)) { c.reply('Usage (reply to audio): volume 0.5 … 5'); return null; } return `volume=${v}`; }),
  aud('tempo', (c) => { const v = parseFloat(c.args[0]); if (!(v >= 0.5 && v <= 2)) { c.reply('Usage (reply to audio): tempo 0.5 … 2'); return null; } return `atempo=${v}`; }),
  { name: 'tts', category: 'AUDIO', run: async (c) => {
      let lang = 'en', text = c.text;
      if (/^[a-z]{2}(-[A-Za-z]{2})?$/.test(c.args[0] || '') && c.args.length > 1) { lang = c.args[0]; text = c.args.slice(1).join(' '); }
      if (!text) return c.reply(`Usage: ${c.prefix}tts [lang] <text>   e.g. ${c.prefix}tts sw Habari yako`);
      const buf = await fetchBuf(`https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(text.slice(0, 200))}`);
      await c.sock.sendMessage(c.jid, { audio: buf, mimetype: 'audio/mpeg', ptt: true }, { quoted: c.msg });
  } },
];
