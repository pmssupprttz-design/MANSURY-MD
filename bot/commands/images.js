const sharp = require('sharp');
const jsQR = require('jsqr');
const { ffmpeg, fetchJson, escXml, wrapText, FFMPEG } = require('../util');
const FONT = "DejaVu Sans, Inter, Arial, sans-serif";
const C = 'CONVERTER';
const need = async (c, types) => {
  const md = await c.getMedia();
  if (!md || (types && !types.includes(md.type))) { await c.reply('Reply to an image first.'); return null; }
  return md;
};
const IMG = ['imageMessage', 'stickerMessage'];
const send = (c, buf, caption) => c.sock.sendMessage(c.jid, { image: buf, caption }, { quoted: c.msg });

function bratVariant(name, bg, fg) {
  return { name, category: C, run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}${name} <text>*`);
      const lines = wrapText(c.text.toLowerCase(), 14).slice(0, 8);
      const fs = Math.max(34, Math.min(110, Math.floor(512 / (lines.length + 1.2)))), lh = fs * 1.15, y0 = 256 - ((lines.length - 1) * lh) / 2 + fs * 0.33;
      const tx = lines.map((l, i) => `<text x="50%" y="${y0 + i * lh}" text-anchor="middle" font-family="${FONT}" font-size="${fs}" font-weight="500" fill="${fg}">${escXml(l)}</text>`).join('');
      await send(c, await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="100%" height="100%" fill="${bg}"/><filter id="b"><feGaussianBlur stdDeviation="0.9"/></filter><g filter="url(#b)">${tx}</g></svg>`)).png().toBuffer());
  } };
}

module.exports = [
  bratVariant('bratpink', '#ffb3d9', '#111111'), bratVariant('bratclassic', '#ffffff', '#000000'), bratVariant('bratblue', '#8fc8ff', '#0a1a3a'), bratVariant('bratwindows', '#0a5bd6', '#ffffff'),
  { name: 'upscale', category: C, run: async (c) => {
      const md = await need(c, IMG); if (!md) return;
      const meta = await sharp(md.buffer).metadata(); const f = Math.min(2, 2048 / Math.max(meta.width, meta.height));
      await send(c, await sharp(md.buffer).resize(Math.round(meta.width * f), Math.round(meta.height * f), { kernel: 'lanczos3' }).sharpen({ sigma: 1.2 }).png().toBuffer(), `✅ ${Math.round(meta.width * f)}×${Math.round(meta.height * f)}`);
  } },
  { name: 'remini', category: C, run: async (c) => {
      const md = await need(c, IMG); if (!md) return;
      const meta = await sharp(md.buffer).metadata(); const f = Math.min(2, 2048 / Math.max(meta.width, meta.height));
      await send(c, await sharp(md.buffer).resize(Math.round(meta.width * f), Math.round(meta.height * f), { kernel: 'lanczos3' }).modulate({ brightness: 1.04, saturation: 1.12 }).sharpen({ sigma: 1.6, m1: 1.2 }).jpeg({ quality: 92 }).toBuffer(), '✨ Enhanced (sharpen + upscale; not AI)');
  } },
  { name: 'meme', aliases: ['memegen'], category: C, run: async (c) => {
      const md = await need(c, IMG); if (!md) return;
      const [top, bottom] = c.text.split('|').map((s) => s.trim()); if (!top && !bottom) return c.reply(`Usage (reply to image): *${c.prefix}meme top text | bottom text*`);
      const im = sharp(md.buffer).resize(800, 800, { fit: 'inside' }); const { data, info } = await im.png().toBuffer({ resolveWithObject: true });
      const fs = Math.round(info.width / 10);
      const t = (txt, y) => txt ? `<text x="50%" y="${y}" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="${fs}" fill="#fff" stroke="#000" stroke-width="${fs / 8}" paint-order="stroke">${escXml(txt.toUpperCase().slice(0, 40))}</text>` : '';
      const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${t(top, fs * 1.15)}${t(bottom, info.height - fs * 0.5)}</svg>`);
      await send(c, await sharp(data).composite([{ input: svg }]).png().toBuffer());
  } },
  { name: 'wasted', category: C, run: async (c) => {
      const md = await need(c, IMG); if (!md) return;
      const { data, info } = await sharp(md.buffer).resize(800, 800, { fit: 'inside' }).grayscale().modulate({ brightness: 0.75 }).png().toBuffer({ resolveWithObject: true });
      const fs = Math.round(info.width / 6);
      const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}"><rect y="${info.height / 2 - fs * 0.8}" width="100%" height="${fs * 1.5}" fill="#000" opacity="0.65"/><text x="50%" y="${info.height / 2 + fs * 0.33}" text-anchor="middle" font-family="${FONT}" font-weight="900" font-size="${fs}" fill="#e11d2e" letter-spacing="6">WASTED</text></svg>`);
      await send(c, await sharp(data).composite([{ input: svg }]).png().toBuffer());
  } },
  { name: 'tovideo', aliases: ['tomp4'], category: C, run: async (c) => {
      const md = await need(c, IMG); if (!md) return;
      const png = await sharp(md.buffer).resize({ width: 720, height: 720, fit: 'inside' }).png().toBuffer();
      const out = await ffmpeg(png, ['-loop', '1', '-t', '5', '-r', '24', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart'], 'mp4').catch(async () => {
        throw new Error('this server\'s ffmpeg has no H.264 encoder');
      });
      await c.sock.sendMessage(c.jid, { video: out, caption: '🎬 Done' }, { quoted: c.msg });
  } },
  { name: 'readqr', category: 'TOOLS', run: async (c) => {
      const md = await need(c, IMG); if (!md) return;
      const { data, info } = await sharp(md.buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const r = jsQR(new Uint8ClampedArray(data), info.width, info.height);
      await c.reply(r ? '🔍 *QR content:*\n' + r.data : '❌ No QR code found in that image.');
  } },
  { name: 'emojimix', category: C, run: async (c) => {
      const em = [...c.text.replace(/\s|\+/g, '')]; if (em.length < 2) return c.reply(`Usage: *${c.prefix}emojimix 😀+🔥*`);
      const r = await fetchJson(`https://tenor.googleapis.com/v2/featured?key=AIzaSyACvEq5cBgwo3qzoBKgqEtgJ6EQe3_9t3Y&contentfilter=high&media_filter=png_transparent&component=proactive&collection=emoji_kitchen_v5&q=${encodeURIComponent(em[0] + '_' + em[1])}`);
      const u = r.results?.[0]?.url; if (!u) return c.reply('❌ Those two emojis cannot be mixed.');
      const buf = Buffer.from(await (await fetch(u)).arrayBuffer());
      await c.sock.sendMessage(c.jid, { image: buf, caption: c.text }, { quoted: c.msg });
  } },
  { name: 'qc', category: C, run: async (c) => {
      const text = c.text || c.quoted?.message?.conversation || c.quoted?.message?.extendedTextMessage?.text; if (!text) return c.reply(`Usage: *${c.prefix}qc <text>*`);
      const lines = wrapText(text, 28).slice(0, 10); const w = 640, h = 120 + lines.length * 40;
      const tx = lines.map((l, i) => `<text x="40" y="${95 + i * 40}" font-family="${FONT}" font-size="28" fill="#e9edef">${escXml(l)}</text>`).join('');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#0b141a"/><rect x="16" y="14" rx="22" width="${w - 32}" height="${h - 28}" fill="#202c33"/><text x="40" y="52" font-family="${FONT}" font-size="22" font-weight="700" fill="#53bdeb">${escXml(c.pushName)}</text>${tx}</svg>`;
      await send(c, await sharp(Buffer.from(svg)).png().toBuffer());
  } },
];
