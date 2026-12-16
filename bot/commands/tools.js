const crypto = require('crypto');
const os = require('os');
const { getDevice } = require('@whiskeysockets/baileys');
const { fetchJson, runtime, num } = require('../util');
const { FANCY } = require('./logo');
const C = 'TOOLS';
const need = (c, usage) => c.reply(`Usage: *${c.prefix}${usage}*`);
const quotedText = (c) => c.quoted?.message?.conversation || c.quoted?.message?.extendedTextMessage?.text || '';
const input = (c) => c.text || quotedText(c);

async function resendViewOnce(c, destination, quoted = false) {
  const md = await c.getMedia();
  if (!md) {
    await c.reply('Reply to a view-once photo, video, or voice note.');
    return false;
  }
  const kind = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio' }[md.type];
  if (!kind) {
    await c.reply('That message is not a view-once photo, video, or voice note.');
    return false;
  }
  const payload = { [kind]: md.buffer };
  if (kind === 'audio') {
    payload.mimetype = md.mimetype || 'audio/ogg; codecs=opus';
    if (md.content.ptt) payload.ptt = true;
  } else if (md.content.caption) {
    payload.caption = md.content.caption;
  }
  await c.sock.sendMessage(destination, payload, quoted ? { quoted: c.msg } : {});
  return true;
}

const key = (pw, salt) => crypto.scryptSync(pw, salt, 32);
const flipMap = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((ch, i) => [ch, [...'ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz'][i]]));

const UNITS = { s: 1, m: 60, h: 3600, d: 86400 };

module.exports = [
  { name: 'translate', aliases: ['tr'], category: C, run: async (c) => {
      const lang = /^[a-z]{2}(-[a-zA-Z]{2})?$/.test(c.args[0] || '') ? c.args[0] : null;
      const text = lang ? (c.args.slice(1).join(' ') || quotedText(c)) : input(c);
      if (!text) return need(c, 'tr <lang> <text>   e.g. tr sw Good morning');
      const to = lang || 'en';
      const r = await fetchJson(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text.slice(0, 450))}&langpair=Autodetect|${to}`);
      await c.reply(`🌍 *→ ${to}*\n\n${r.responseData.translatedText}`);
  } },
  { name: 'shorturl', aliases: ['urlshortener'], category: C, run: async (c) => {
      if (!c.text) return need(c, 'shorturl <link>');
      const r = await fetch('https://is.gd/create.php?format=simple&url=' + encodeURIComponent(c.text), { signal: AbortSignal.timeout(15000) });
      await c.reply('🔗 ' + (await r.text()));
  } },
  { name: 'calculator', aliases: ['calc'], category: C, run: async (c) => {
      const e = c.text.replace(/\^/g, '**').replace(/×/g, '*').replace(/÷/g, '/');
      if (!e || !/^[0-9+\-*/().%\s*]+$/.test(e)) return need(c, 'calc 12*(3+4)');
      const v = Function(`"use strict";return (${e})`)();
      if (!Number.isFinite(v)) return c.reply('❌ Math error');
      await c.reply(`🧮 ${c.text} = *${v}*`);
  } },
  { name: 'hash', category: C, run: async (c) => {
      const t = input(c); if (!t) return need(c, 'hash <text>');
      await c.reply(['md5', 'sha1', 'sha256'].map((a) => `*${a}:* ${crypto.createHash(a).update(t).digest('hex')}`).join('\n'));
  } },
  { name: 'base64', category: C, run: async (c) => {
      const [mode, ...r] = c.args; const t = r.join(' ') || quotedText(c);
      if (!['encode', 'decode'].includes(mode) || !t) return need(c, 'base64 encode|decode <text>');
      await c.reply(mode === 'encode' ? Buffer.from(t).toString('base64') : Buffer.from(t, 'base64').toString('utf8'));
  } },
  { name: 'binary', category: C, run: async (c) => { const t = input(c); if (!t) return need(c, 'binary <text>'); await c.reply([...Buffer.from(t)].map((b) => b.toString(2).padStart(8, '0')).join(' ')); } },
  { name: 'binarytotext', category: C, run: async (c) => {
      const t = input(c).replace(/[^01\s]/g, ''); if (!t) return need(c, 'binarytotext 01001000 01101001');
      await c.reply(Buffer.from(t.trim().split(/\s+/).map((b) => parseInt(b, 2))).toString('utf8'));
  } },
  { name: 'encrypt', category: C, run: async (c) => {
      const [pw, ...r] = c.args; const t = r.join(' '); if (!pw || !t) return need(c, 'encrypt <password> <text>');
      const salt = crypto.randomBytes(16), iv = crypto.randomBytes(16);
      const ci = crypto.createCipheriv('aes-256-cbc', key(pw, salt), iv);
      await c.reply(Buffer.concat([salt, iv, ci.update(t, 'utf8'), ci.final()]).toString('base64'));
  } },
  { name: 'decrypt', category: C, run: async (c) => {
      const [pw, data] = c.args; if (!pw || !data) return need(c, 'decrypt <password> <code>');
      try {
        const b = Buffer.from(data, 'base64'), de = crypto.createDecipheriv('aes-256-cbc', key(pw, b.subarray(0, 16)), b.subarray(16, 32));
        await c.reply(Buffer.concat([de.update(b.subarray(32)), de.final()]).toString('utf8'));
      } catch { await c.reply('❌ Wrong password or invalid code.'); }
  } },
  { name: 'timestamp', category: C, run: (c) => { const d = new Date(); return c.reply(`🕒 *Now*\nUnix: ${Math.floor(d / 1000)}\nUTC: ${d.toUTCString()}\nISO: ${d.toISOString()}`); } },
  { name: 'currency', category: C, run: async (c) => {
      const [amt, from, to] = c.args; const n = parseFloat(amt);
      if (!(n >= 0) || !from || !to) return need(c, 'currency 100 USD TZS');
      const r = await fetchJson('https://open.er-api.com/v6/latest/' + from.toUpperCase());
      const rate = r.rates?.[to.toUpperCase()]; if (!rate) return c.reply('❌ Unknown currency.');
      await c.reply(`💱 ${n} ${from.toUpperCase()} = *${(n * rate).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${to.toUpperCase()}*`);
  } },
  { name: 'crypto', category: C, run: async (c) => {
      const id = (c.args[0] || 'bitcoin').toLowerCase();
      const map = { btc: 'bitcoin', eth: 'ethereum', bnb: 'binancecoin', sol: 'solana', xrp: 'ripple', doge: 'dogecoin', ada: 'cardano', usdt: 'tether', ton: 'the-open-network' };
      const r = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${map[id] || id}&vs_currencies=usd&include_24hr_change=true`);
      const d = r[map[id] || id]; if (!d) return c.reply('❌ Coin not found. Try btc, eth, sol...');
      await c.reply(`🪙 *${map[id] || id}*\n💵 $${d.usd.toLocaleString()}\n📈 24h: ${d.usd_24h_change?.toFixed(2)}%`);
  } },
  { name: 'weather', category: C, run: async (c) => {
      if (!c.text) return need(c, 'weather Dar es Salaam');
      const r = await fetchJson(`https://wttr.in/${encodeURIComponent(c.text)}?format=j1`);
      const n = r.current_condition[0], a = r.nearest_area[0];
      await c.reply(`🌤 *${a.areaName[0].value}, ${a.country[0].value}*\n\n🌡 ${n.temp_C}°C (feels ${n.FeelsLikeC}°C)\n☁️ ${n.weatherDesc[0].value}\n💧 Humidity: ${n.humidity}%\n💨 Wind: ${n.windspeedKmph} km/h`);
  } },
  { name: 'reminder', category: C, run: async (c) => {
      const m = /^(\d+)([smhd])$/.exec(c.args[0] || ''); const t = c.args.slice(1).join(' ');
      if (!m || !t) return need(c, 'reminder 10m take medicine');
      const ms = Number(m[1]) * UNITS[m[2]] * 1000; if (ms > 86400000 * 7) return c.reply('Max 7 days.');
      setTimeout(() => c.sock.sendMessage(c.jid, { text: `⏰ *Reminder* @${num(c.sender)}\n${t}`, mentions: [c.sender] }).catch(() => {}), ms);
      await c.reply(`✅ I will remind you in ${m[1]}${m[2]}.\n(Reminders are lost if the bot restarts.)`);
  } },
  { name: 'count', category: C, run: (c) => { const t = input(c); if (!t) return need(c, 'count <text>'); return c.reply(`🔢 Characters: *${t.length}*\nWords: *${t.trim().split(/\s+/).length}*\nLines: *${t.split('\n').length}*`); } },
  { name: 'reverse', category: C, run: (c) => { const t = input(c); return t ? c.reply([...t].reverse().join('')) : need(c, 'reverse <text>'); } },
  { name: 'case', category: C, run: (c) => {
      const t = c.args.slice(1).join(' ') || quotedText(c); const m = c.args[0];
      const f = { upper: (s) => s.toUpperCase(), lower: (s) => s.toLowerCase(), title: (s) => s.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase()), sentence: (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase() }[m];
      return f && t ? c.reply(f(t)) : need(c, 'case upper|lower|title|sentence <text>');
  } },
  { name: 'palindrome', category: C, run: (c) => {
      const t = input(c).toLowerCase().replace(/[^a-z0-9]/g, ''); if (!t) return need(c, 'palindrome <text>');
      return c.reply(t === [...t].reverse().join('') ? '✅ Yes, it is a palindrome.' : '❌ Not a palindrome.');
  } },
  { name: 'age', category: C, run: (c) => {
      const d = new Date(c.args[0]); if (isNaN(d)) return need(c, 'age 2000-05-17');
      const now = new Date(); let y = now.getFullYear() - d.getFullYear(), mo = now.getMonth() - d.getMonth(), da = now.getDate() - d.getDate();
      if (da < 0) { mo--; da += 30; } if (mo < 0) { y--; mo += 12; }
      return c.reply(`🎂 *${y}* years, *${mo}* months, *${da}* days`);
  } },
  { name: 'vv', category: C, run: async (c) => {
      await resendViewOnce(c, c.jid, true);
  } },
  { name: 'vv2', category: C, owner: true, run: async (c) => {
      if (await resendViewOnce(c, c.botJid)) await c.react('✅');
  } },
  { name: 'delete', aliases: ['del'], category: C, run: async (c) => {
      if (!c.quoted) return c.reply('Reply to the message to delete.');
      if (!c.quoted.key.fromMe && !c.isPrivileged) { const g = c.isGroup ? await c.group() : null; if (!g?.isAdmin) return c.reply('❌ Admins only.'); }
      await c.sock.sendMessage(c.jid, { delete: c.quoted.key });
  } },
  { name: 'device', category: C, run: (c) => {
      if (!c.quoted) return c.reply('Reply to a message.');
      return c.reply('📱 Sent from: *' + (getDevice(c.quoted.key.id) || 'unknown') + '*');
  } },
  { name: 'fliptext', aliases: ['flip'], category: C, run: (c) => { const t = input(c).toLowerCase(); return t ? c.reply([...t].reverse().map((ch) => flipMap[ch] || ch).join('')) : need(c, 'fliptext <text>'); } },
  { name: 'smallcaps', category: C, run: (c) => {
      const m = Object.fromEntries([...'abcdefghijklmnopqrstuvwxyz'].map((ch, i) => [ch, [...'ᴀʙᴄᴅᴇғɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ'][i]]));
      const t = input(c).toLowerCase(); return t ? c.reply([...t].map((ch) => m[ch] || ch).join('')) : need(c, 'smallcaps <text>');
  } },
  { name: 'readmore', category: C, run: (c) => {
      const [a, ...b] = c.text.split('|'); if (!b.length) return need(c, 'readmore first part | hidden part');
      return c.reply(a.trim() + '\u200e'.repeat(4001) + b.join('|').trim());
  } },
  { name: 'cpu', category: C, run: (c) => {
      const cpus = os.cpus(); return c.reply(`🖥 *Server*\n\nCPU: ${cpus[0]?.model} (${cpus.length} cores)\nRAM: ${((os.totalmem() - os.freemem()) / 1073741824).toFixed(1)} / ${(os.totalmem() / 1073741824).toFixed(1)} GB\nOS: ${os.type()} ${os.release()}\nUptime: ${runtime(os.uptime())}`);
  } },
  { name: 'npm', category: C, run: async (c) => {
      if (!c.args[0]) return need(c, 'npm <package>');
      const r = await fetchJson('https://registry.npmjs.org/' + encodeURIComponent(c.args[0]) + '/latest');
      await c.reply(`📦 *${r.name}* v${r.version}\n${r.description || ''}\n\n👤 ${r.author?.name || r.maintainers?.[0]?.name || '-'}\n📜 ${r.license || '-'}\n🔗 https://npmjs.com/package/${r.name}`);
  } },
  { name: 'define', category: C, run: async (c) => {
      if (!c.args[0]) return need(c, 'define <word>');
      const r = await fetchJson('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(c.args[0]));
      const m = r[0].meanings.slice(0, 3).map((x) => `*${x.partOfSpeech}:* ${x.definitions[0].definition}`).join('\n\n');
      await c.reply(`📖 *${r[0].word}* ${r[0].phonetic || ''}\n\n${m}`);
  } },
  { name: 'wiki', category: C, run: async (c) => {
      if (!c.text) return need(c, 'wiki <topic>');
      const r = await fetchJson('https://en.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(c.text.replace(/ /g, '_')));
      await c.reply(`📚 *${r.title}*\n\n${r.extract}\n\n🔗 ${r.content_urls?.desktop?.page || ''}`);
  } },
  { name: 'earthquake', category: C, run: async (c) => {
      const r = await fetchJson('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_week.geojson');
      const f = r.features.slice(0, 5); if (!f.length) return c.reply('No significant earthquakes this week.');
      await c.reply('🌍 *Significant earthquakes (7 days)*\n\n' + f.map((e) => `• M${e.properties.mag} — ${e.properties.place}\n  ${new Date(e.properties.time).toUTCString()}`).join('\n\n'));
  } },
  { name: 'prayertime', category: C, run: async (c) => {
      const [city = 'Dar es Salaam', country = 'Tanzania'] = c.text.split(',').map((s) => s.trim());
      const r = await fetchJson(`https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=2`);
      const t = r.data.timings;
      await c.reply(`🕌 *Prayer times — ${city}, ${country}*\n\nFajr: ${t.Fajr}\nSunrise: ${t.Sunrise}\nDhuhr: ${t.Dhuhr}\nAsr: ${t.Asr}\nMaghrib: ${t.Maghrib}\nIsha: ${t.Isha}\n\n_Usage: prayertime city, country_`);
  } },
  { name: 'quran', category: C, run: async (c) => {
      const ref = c.args[0] || '1:1'; if (!/^\d+:\d+$/.test(ref)) return need(c, 'quran 2:255');
      const r = await fetchJson(`https://api.alquran.cloud/v1/ayah/${ref}/editions/quran-uthmani,en.asad`);
      await c.reply(`📖 *${r.data[0].surah.englishName} ${ref}*\n\n${r.data[0].text}\n\n_${r.data[1].text}_`);
  } },
  { name: 'asmaulhusna', category: C, run: async (c) => {
      const n = Math.min(99, Math.max(1, parseInt(c.args[0]) || 1 + Math.floor(Math.random() * 99)));
      const r = await fetchJson('https://api.aladhan.com/v1/asmaAlHusna/' + n); const d = r.data[0];
      await c.reply(`☪️ *${d.number}. ${d.name}* (${d.transliteration})\n${d.en.meaning}`);
  } },
  // ── STALK ──
  { name: 'gitstalk', category: 'STALK', run: async (c) => {
      if (!c.args[0]) return need(c, 'gitstalk <username>');
      const u = await fetchJson('https://api.github.com/users/' + encodeURIComponent(c.args[0]), { headers: { 'User-Agent': 'mansury-md' } });
      const cap = `🐙 *${u.name || u.login}* (@${u.login})\n\n${u.bio || ''}\n\n📦 Repos: ${u.public_repos}\n👥 Followers: ${u.followers} · Following: ${u.following}\n📍 ${u.location || '-'}\n🔗 ${u.html_url}`;
      await c.sock.sendMessage(c.jid, { image: { url: u.avatar_url }, caption: cap }, { quoted: c.msg });
  } },
  { name: 'npmstalk', category: 'STALK', run: async (c) => {
      if (!c.args[0]) return need(c, 'npmstalk <package>');
      const r = await fetchJson('https://api.npmjs.org/downloads/point/last-week/' + encodeURIComponent(c.args[0]));
      await c.reply(`📦 *${r.package}*\n⬇️ Downloads last week: *${r.downloads.toLocaleString()}*`);
  } },
  // ── DOWNLOADER ──
  { name: 'tiktok', aliases: ['tt'], category: 'DOWNLOADER', run: async (c) => {
      if (!/tiktok\.com/.test(c.text)) return need(c, 'tiktok <link>');
      const r = await fetchJson('https://www.tikwm.com/api/?url=' + encodeURIComponent(c.text));
      if (!r.data?.play) throw new Error('could not fetch this video');
      await c.sock.sendMessage(c.jid, { video: { url: r.data.play }, caption: `🎵 ${r.data.title || ''}\n👤 ${r.data.author?.nickname || ''}` }, { quoted: c.msg });
  } },
  { name: 'tiktokmp3', category: 'DOWNLOADER', run: async (c) => {
      if (!/tiktok\.com/.test(c.text)) return need(c, 'tiktokmp3 <link>');
      const r = await fetchJson('https://www.tikwm.com/api/?url=' + encodeURIComponent(c.text));
      if (!r.data?.music) throw new Error('could not fetch audio');
      await c.sock.sendMessage(c.jid, { audio: { url: r.data.music }, mimetype: 'audio/mpeg' }, { quoted: c.msg });
  } },
  { name: 'download', aliases: ['dl'], category: 'DOWNLOADER', run: async (c) => {
      if (!/^https?:\/\//.test(c.text)) return need(c, 'dl <direct file link>');
      const h = await fetch(c.text, { method: 'HEAD', signal: AbortSignal.timeout(15000) }).catch(() => null);
      const size = Number(h?.headers.get('content-length') || 0);
      if (size > 90 * 1048576) return c.reply('❌ File is larger than 90 MB.');
      const name = decodeURIComponent(new URL(c.text).pathname.split('/').pop() || 'file');
      await c.sock.sendMessage(c.jid, { document: { url: c.text }, fileName: name, mimetype: h?.headers.get('content-type') || 'application/octet-stream' }, { quoted: c.msg });
  } },
  { name: 'gitclone', category: 'DOWNLOADER', run: async (c) => {
      const m = /github\.com\/([^/\s]+)\/([^/\s]+)/.exec(c.text); if (!m) return need(c, 'gitclone https://github.com/user/repo');
      const repo = m[2].replace(/\.git$/, '');
      await c.sock.sendMessage(c.jid, { document: { url: `https://api.github.com/repos/${m[1]}/${repo}/zipball` }, fileName: repo + '.zip', mimetype: 'application/zip' }, { quoted: c.msg });
  } },
];
