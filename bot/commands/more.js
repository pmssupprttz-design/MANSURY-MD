const sharp = require('sharp');
const { fetchJson, fetchBuf, num, runtime } = require('../util');
const reg = () => require('./index');
const BOT = process.env.BOT_NAME || 'MANSURY-MD';
const GROUP_FLAGS = ['welcome', 'goodbye', 'antilink', 'antibadword', 'antispam', 'antitag', 'antigroupmention', 'antichannelfwd', 'antigroupstatus', 'antibot', 'adminalerts'];
const TENOR = 'AIzaSyACvEq5cBgwo3qzoBKgqEtgJ6EQe3_9t3Y';
const EL = 'Hydrogen H,Helium He,Lithium Li,Beryllium Be,Boron B,Carbon C,Nitrogen N,Oxygen O,Fluorine F,Neon Ne,Sodium Na,Magnesium Mg,Aluminium Al,Silicon Si,Phosphorus P,Sulfur S,Chlorine Cl,Argon Ar,Potassium K,Calcium Ca,Scandium Sc,Titanium Ti,Vanadium V,Chromium Cr,Manganese Mn,Iron Fe,Cobalt Co,Nickel Ni,Copper Cu,Zinc Zn,Gallium Ga,Germanium Ge,Arsenic As,Selenium Se,Bromine Br,Krypton Kr,Rubidium Rb,Strontium Sr,Yttrium Y,Zirconium Zr,Niobium Nb,Molybdenum Mo,Technetium Tc,Ruthenium Ru,Rhodium Rh,Palladium Pd,Silver Ag,Cadmium Cd,Indium In,Tin Sn,Antimony Sb,Tellurium Te,Iodine I,Xenon Xe,Caesium Cs,Barium Ba,Lanthanum La,Cerium Ce,Praseodymium Pr,Neodymium Nd,Promethium Pm,Samarium Sm,Europium Eu,Gadolinium Gd,Terbium Tb,Dysprosium Dy,Holmium Ho,Erbium Er,Thulium Tm,Ytterbium Yb,Lutetium Lu,Hafnium Hf,Tantalum Ta,Tungsten W,Rhenium Re,Osmium Os,Iridium Ir,Platinum Pt,Gold Au,Mercury Hg,Thallium Tl,Lead Pb,Bismuth Bi,Polonium Po,Astatine At,Radon Rn,Francium Fr,Radium Ra,Actinium Ac,Thorium Th,Protactinium Pa,Uranium U,Neptunium Np,Plutonium Pu,Americium Am,Curium Cm,Berkelium Bk,Californium Cf,Einsteinium Es,Fermium Fm,Mendelevium Md,Nobelium No,Lawrencium Lr,Rutherfordium Rf,Dubnium Db,Seaborgium Sg,Bohrium Bh,Hassium Hs,Meitnerium Mt,Darmstadtium Ds,Roentgenium Rg,Copernicium Cn,Nihonium Nh,Flerovium Fl,Moscovium Mc,Livermorium Lv,Tennessine Ts,Oganesson Og'.split(',').map((x, i) => { const [name, sym] = x.split(' '); return { n: i + 1, name, sym }; });
const TIPS = ['Reply to an image and send .sticker to make a sticker.', '.menu group shows only the group commands.', '.care on turns on automatic customer replies.', '.antilink on keeps links out of your group (bot must be admin).', '.tts sw Habari yako makes a voice note.', 'Reply to a voice note with .bass or .nightcore for effects.', '.setcmd binds a sticker to a command.', '.schedule 30m text sends a message later.', '.reminder 10m text reminds you.'];
const DUAS = [['Rabbana atina fid-dunya hasanatan wa fil-akhirati hasanatan wa qina adhaban-nar', 'Our Lord, give us good in this world and good in the Hereafter, and protect us from the punishment of the Fire. (Quran 2:201)'], ['Rabbi zidni ilma', 'My Lord, increase me in knowledge. (Quran 20:114)'], ['Bismillahi tawakkaltu alallah, wa la hawla wa la quwwata illa billah', 'In the name of Allah, I trust in Allah; there is no power nor might except with Allah. (when leaving home)']];
const picOut = async (c, buf) => sharp(buf).resize(640, 640, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).jpeg({ quality: 92 }).toBuffer();
const blurFull = async (buf) => {
  const bg = await sharp(buf).resize(640, 640, { fit: 'cover' }).blur(25).toBuffer();
  const fg = await sharp(buf).resize(640, 640, { fit: 'inside' }).toBuffer();
  return sharp(bg).composite([{ input: fg, gravity: 'centre' }]).jpeg({ quality: 92 }).toBuffer();
};
const KEYREQ = (c, name, env) => c.reply(`🔑 *${name}* needs a free API key. Set *${env}* in the .env file.`);

module.exports = [
  // ── menus / help ──
  { name: 'menu2', category: 'BOT', run: async (c) => {
      const r = reg(); let out = `🌌 *${BOT}* — ${r.list.length} commands · prefix *${c.prefix || 'none'}*\n`;
      for (const [cat, em] of r.ORDER) { const items = r.list.filter((x) => x.category === cat); if (items.length) out += `\n${em} *${cat}* (${items.length})\n${items.map((x) => x.name).join(', ')}\n`; }
      await c.reply(out.trim());
  } },
  { name: 'menutag', category: 'BOT', run: async (c) => {
      const r = reg(); const head = `👋 Hello @${num(c.sender)}!\n🌌 *${BOT}* · ${r.list.length} commands · ⏱ ${runtime(process.uptime())}`;
      await c.reply(r.menuText(c.prefix, head), { mentions: [c.sender] });
  } },
  { name: 'usagetip', category: 'OWNER', run: (c) => c.reply('💡 *Tip*\n\n' + TIPS[Math.floor(Math.random() * TIPS.length)]) },
  { name: 'audiofx', category: 'AUDIO', run: (c) => c.reply(`🎚️ *Audio effects* — reply to a voice note / audio / video with:\n\n${reg().list.filter((x) => x.category === 'AUDIO' && x.name !== 'audiofx' && x.name !== 'tts').map((x) => c.prefix + x.name).join('  ')}\n\n*${c.prefix}volume 2*  ·  *${c.prefix}tempo 1.5*  ·  *${c.prefix}tts sw <text>*`) },
  // ── owner / settings ──
  { name: 'allowcmd', category: 'OWNER', owner: true, run: async (c) => {
      const n = (c.args[0] || '').toLowerCase().replace(/^\W+/, '');
      if (!n || n === 'list') return c.reply(`🔓 *Allowed in private mode*\n${c.st.allowed.length ? c.st.allowed.join(', ') : 'none'}\n\nUsage: *${c.prefix}allowcmd ping* (toggle) — lets everyone use that command even when *${c.prefix}mode private* is on.`);
      if (!reg().map.has(n)) return c.reply('❌ No such command.');
      const d = reg().map.get(n).name; const i = c.st.allowed.indexOf(d);
      if (i >= 0) c.st.allowed.splice(i, 1); else c.st.allowed.push(d); c.db.save(c.botNum);
      await c.reply(i >= 0 ? `🔒 *${d}* is private again.` : `🔓 *${d}* is now allowed for everyone in private mode.`);
  } },
  { name: 'postch', category: 'OWNER', owner: true, run: async (c) => {
      const [target, ...t] = c.raw.split('|'); const text = t.join('|').trim();
      if (!target?.trim() || !text) return c.reply(`Usage: *${c.prefix}postch <channel link or id> | text*  (you must be an admin of the channel)`);
      let id = target.trim(); const code = (id.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]+)/) || [])[1];
      if (code) id = (await c.sock.newsletterMetadata('invite', code)).id;
      await c.sock.sendMessage(id, { text }); await c.reply('✅ Posted.');
  } },
  { name: 'fullphoto', category: 'OWNER', owner: true, run: async (c) => {
      const md = await c.getMedia(); if (!md || md.type !== 'imageMessage') return c.reply('Reply to an image.');
      await c.sock.updateProfilePicture(c.botJid, await blurFull(md.buffer)); await c.reply('✅ Profile photo set (full image, no cropping).');
  } },
  { name: 'read', category: 'OWNER', owner: true, run: async (c) => { await c.sock.readMessages([c.msg.key]); await c.sock.chatModify({ markRead: true, lastMessages: [{ key: c.msg.key, messageTimestamp: c.msg.messageTimestamp }] }, c.jid); await c.react('✅'); } },
  // ── group ──
  { name: 'fullgroupphoto', category: 'GROUP', group: true, admin: true, botAdmin: true, run: async (c) => {
      const md = await c.getMedia(); if (!md || md.type !== 'imageMessage') return c.reply('Reply to an image.');
      await c.sock.updateProfilePicture(c.jid, await blurFull(md.buffer)); await c.reply('✅ Group photo set (full image, no cropping).');
  } },
  { name: 'gcstatus', category: 'GROUP', group: true, run: async (c) => {
      const { meta } = await c.group();
      await c.reply(`📊 *${meta.subject}*\n\n💬 Messages: ${meta.announce ? '🔒 admins only' : '🔓 everyone'}\n✏️ Edit info: ${meta.restrict ? '🔒 admins only' : '🔓 everyone'}\n➕ Add members: ${meta.memberAddMode === false ? '🔒 admins only' : '🔓 everyone'}\n✅ Join approval: ${meta.joinApprovalMode ? 'on' : 'off'}\n⏳ Disappearing: ${meta.ephemeralDuration ? Math.round(meta.ephemeralDuration / 86400) + ' days' : 'off'}\n👥 Members: ${meta.participants.length}`);
  } },
  ...['enable', 'disable'].map((name) => ({ name, category: 'GROUP', group: true, admin: true, run: async (c) => {
      const f = (c.args[0] || '').toLowerCase();
      if (!GROUP_FLAGS.includes(f)) return c.reply(`Usage: *${c.prefix}${name} <feature>*\nFeatures: ${GROUP_FLAGS.join(', ')}`);
      c.db.group(c.st, c.jid)[f] = name === 'enable'; c.db.save(c.botNum); await c.reply(`✅ *${f}* ${name}d for this group.`);
  } })),
  // ── tools ──
  { name: 'element', category: 'TOOLS', run: (c) => {
      const q = (c.args[0] || '').toLowerCase(); const e = EL.find((x) => String(x.n) === q || x.sym.toLowerCase() === q || x.name.toLowerCase() === q);
      return c.reply(e ? `⚛️ *${e.name}* (${e.sym})\nAtomic number: ${e.n}` : `Usage: *${c.prefix}element <name | symbol | number>*  e.g. ${c.prefix}element gold`);
  } },
  { name: 'dua', category: 'TOOLS', run: (c) => { const [a, b] = DUAS[Math.floor(Math.random() * DUAS.length)]; return c.reply(`🤲 *Dua*\n\n${a}\n\n_${b}_`); } },
  { name: 'google', category: 'TOOLS', run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}google <question>*`);
      const r = await fetchJson('https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=' + encodeURIComponent(c.text));
      const topics = (r.RelatedTopics || []).filter((x) => x.Text).slice(0, 3);
      const out = r.AbstractText ? `${r.AbstractText}\n\n🔗 ${r.AbstractURL}` : r.Answer || (topics.length ? topics.map((x) => `• ${x.Text}\n  ${x.FirstURL}`).join('\n\n') : '');
      await c.reply(out ? `🔎 *${c.text}*\n\n${out}` : `❌ No quick answer found. Try: https://duckduckgo.com/?q=${encodeURIComponent(c.text)}`);
  } },
  { name: 'imdb', category: 'TOOLS', run: async (c) => {
      if (!process.env.OMDB_KEY) return KEYREQ(c, 'imdb', 'OMDB_KEY (omdbapi.com)');
      if (!c.text) return c.reply(`Usage: *${c.prefix}imdb <movie or series>*`);
      const r = await fetchJson(`https://www.omdbapi.com/?apikey=${process.env.OMDB_KEY}&t=${encodeURIComponent(c.text)}`);
      if (r.Response === 'False') return c.reply('❌ Not found.');
      const cap = `🎬 *${r.Title}* (${r.Year})\n⭐ ${r.imdbRating} · ${r.Runtime} · ${r.Genre}\n🎭 ${r.Actors}\n\n${r.Plot}`;
      await c.sock.sendMessage(c.jid, r.Poster && r.Poster !== 'N/A' ? { image: { url: r.Poster }, caption: cap } : { text: cap }, { quoted: c.msg });
  } },
  { name: 'image', aliases: ['wikimedia'], category: 'DOWNLOADER', run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}image <topic>*  (free images from Wikimedia Commons)`);
      const r = await fetchJson(`https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(c.text)}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime&iiurlwidth=900&format=json&origin=*`);
      const imgs = Object.values(r.query?.pages || {}).map((p) => p.imageinfo?.[0]).filter((i) => i && /image\/(jpeg|png)/.test(i.mime)).slice(0, 3);
      if (!imgs.length) return c.reply('❌ No images found.');
      for (const i of imgs) await c.sock.sendMessage(c.jid, { image: { url: i.thumburl || i.url }, caption: '📷 Wikimedia Commons' }, { quoted: c.msg });
  } },
  { name: 'pixabay', category: 'DOWNLOADER', run: async (c) => {
      if (!process.env.PIXABAY_KEY) return KEYREQ(c, 'pixabay', 'PIXABAY_KEY (pixabay.com/api/docs)');
      if (!c.text) return c.reply(`Usage: *${c.prefix}pixabay <topic>*`);
      const r = await fetchJson(`https://pixabay.com/api/?key=${process.env.PIXABAY_KEY}&q=${encodeURIComponent(c.text)}&image_type=photo&per_page=3&safesearch=true`);
      if (!r.hits?.length) return c.reply('❌ No images found.');
      for (const h of r.hits) await c.sock.sendMessage(c.jid, { image: { url: h.largeImageURL }, caption: `📷 ${h.tags}` }, { quoted: c.msg });
  } },
  { name: 'gif', category: 'DOWNLOADER', run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}gif <topic>*`);
      const r = await fetchJson(`https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(c.text)}&key=${TENOR}&limit=1&media_filter=mp4&contentfilter=high`);
      const u = r.results?.[0]?.media_formats?.mp4?.url; if (!u) return c.reply('❌ No GIF found.');
      await c.sock.sendMessage(c.jid, { video: { url: u }, gifPlayback: true, caption: c.text }, { quoted: c.msg });
  } },
  { name: 'ia', category: 'DOWNLOADER', run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}ia <search>*  (Internet Archive)`);
      const r = await fetchJson(`https://archive.org/advancedsearch.php?q=${encodeURIComponent(c.text)}&fl[]=identifier&fl[]=title&rows=6&output=json`);
      const d = r.response?.docs || []; await c.reply(d.length ? '🏛️ *Internet Archive*\n\n' + d.map((x, i) => `${i + 1}. ${x.title}\nhttps://archive.org/details/${x.identifier}`).join('\n\n') : '❌ Nothing found.');
  } },
  { name: 'mediafire', category: 'DOWNLOADER', run: async (c) => {
      if (!/mediafire\.com/.test(c.text)) return c.reply(`Usage: *${c.prefix}mediafire <link>*`);
      const html = await (await fetch(c.text, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(20000) })).text();
      const url = (html.match(/href="(https:\/\/download[^"]+)"/) || [])[1]; if (!url) throw new Error('download link not found (the page layout may have changed)');
      const name = decodeURIComponent(url.split('/').pop().split('?')[0]);
      await c.sock.sendMessage(c.jid, { document: { url }, fileName: name, mimetype: 'application/octet-stream' }, { quoted: c.msg });
  } },
  { name: 'gdrive', category: 'DOWNLOADER', run: async (c) => {
      const id = (c.text.match(/\/d\/([\w-]+)/) || c.text.match(/[?&]id=([\w-]+)/) || [])[1]; if (!id) return c.reply(`Usage: *${c.prefix}gdrive <share link>*  (public files, small size)`);
      await c.sock.sendMessage(c.jid, { document: { url: `https://drive.google.com/uc?export=download&id=${id}` }, fileName: 'gdrive-file', mimetype: 'application/octet-stream' }, { quoted: c.msg });
  } },
  { name: 'removebg', category: 'CONVERTER', run: async (c) => {
      if (!process.env.REMOVEBG_KEY) return KEYREQ(c, 'removebg', 'REMOVEBG_KEY (remove.bg)');
      const md = await c.getMedia(); if (!md || !['imageMessage', 'stickerMessage'].includes(md.type)) return c.reply('Reply to an image.');
      const fd = new FormData(); fd.append('size', 'auto'); fd.append('image_file', new Blob([await sharp(md.buffer).png().toBuffer()], { type: 'image/png' }), 'i.png');
      const r = await fetch('https://api.remove.bg/v1.0/removebg', { method: 'POST', headers: { 'X-Api-Key': process.env.REMOVEBG_KEY }, body: fd, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error('remove.bg: ' + r.status); await c.sock.sendMessage(c.jid, { image: Buffer.from(await r.arrayBuffer()), caption: '✅ Background removed' }, { quoted: c.msg });
  } },
  { name: 'animewall', aliases: ['wallpaper'], category: 'ANIME', run: async (c) => {
      const r = await fetchJson('https://api.waifu.im/search?is_nsfw=false&orientation=LANDSCAPE');
      const u = r.images?.[0]?.url; if (!u) return c.reply('❌ Nothing found.');
      await c.sock.sendMessage(c.jid, { image: { url: u }, caption: '🌸 Anime wallpaper' }, { quoted: c.msg });
  } },
];
