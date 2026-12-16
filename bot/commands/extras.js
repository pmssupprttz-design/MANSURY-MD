const figlet = require('figlet');
const yts = require('yt-search');
const games = require('../games');
const { fetchJson, rand, num } = require('../util');
const T = 'TOOLS';
const quotedText = (c) => c.quoted?.message?.conversation || c.quoted?.message?.extendedTextMessage?.text || '';
const input = (c) => c.text || quotedText(c);

const WORDS5 = ['apple', 'brave', 'chair', 'dance', 'eagle', 'flame', 'grape', 'house', 'ivory', 'joker', 'knife', 'lemon', 'mango', 'night', 'ocean', 'piano', 'queen', 'river', 'storm', 'tiger', 'ultra', 'vivid', 'water', 'youth', 'zebra', 'cloud', 'drink', 'earth', 'field', 'ghost', 'heart', 'light', 'money', 'plant', 'smile', 'table', 'unity', 'voice', 'world', 'bread', 'candy', 'dream', 'phone', 'radio', 'sugar'];
const FLAGS = [['🇹🇿', 'Tanzania'], ['🇰🇪', 'Kenya'], ['🇺🇬', 'Uganda'], ['🇷🇼', 'Rwanda'], ['🇳🇬', 'Nigeria'], ['🇬🇭', 'Ghana'], ['🇿🇦', 'South Africa'], ['🇪🇬', 'Egypt'], ['🇲🇦', 'Morocco'], ['🇪🇹', 'Ethiopia'], ['🇧🇷', 'Brazil'], ['🇦🇷', 'Argentina'], ['🇺🇸', 'United States'], ['🇨🇦', 'Canada'], ['🇲🇽', 'Mexico'], ['🇬🇧', 'United Kingdom'], ['🇫🇷', 'France'], ['🇩🇪', 'Germany'], ['🇮🇹', 'Italy'], ['🇪🇸', 'Spain'], ['🇵🇹', 'Portugal'], ['🇳🇱', 'Netherlands'], ['🇸🇪', 'Sweden'], ['🇳🇴', 'Norway'], ['🇷🇺', 'Russia'], ['🇨🇳', 'China'], ['🇯🇵', 'Japan'], ['🇰🇷', 'South Korea'], ['🇮🇳', 'India'], ['🇵🇰', 'Pakistan'], ['🇸🇦', 'Saudi Arabia'], ['🇹🇷', 'Turkey'], ['🇦🇺', 'Australia'], ['🇳🇿', 'New Zealand'], ['🇮🇩', 'Indonesia'], ['🇹🇭', 'Thailand'], ['🇻🇳', 'Vietnam'], ['🇨🇴', 'Colombia'], ['🇨🇺', 'Cuba'], ['🇸🇳', 'Senegal']];
const SHAYARI = ['Some people arrive like rain — quietly, and everything begins to grow.', 'Your smile is the sunrise my heart waits for.', 'In a crowd of a thousand faces, my heart still finds yours.', 'Words may fade, but the feeling you gave me never will.'];
const ROSE = ['🌹 A rose for you — because you deserve something beautiful today.', '🌹 Roses are red, the sky is blue, the world is brighter because of you.'];
const ILY = ['❤️ I love you more than words can say.', '💞 You are my favourite person in the world.', '💖 Every day with you is a gift.'];
const TEDDY = ['🧸 Sending you a big teddy-bear hug!', '🧸 Here is a teddy to keep you company — you are never alone.'];
const COFFEE = ['☕ Good morning! Here is your coffee — have a great day.', '☕ Coffee first, then conquer the world.'];

const text = (name, list) => ({ name, category: 'FUN', run: (c) => c.reply(rand(list)) });
const react = (name, cat, emoji) => ({ name, category: 'ANIME', run: async (c) => {
  const r = await fetchJson('https://api.waifu.pics/sfw/' + cat); const t = c.getTarget();
  await c.sock.sendMessage(c.jid, { image: { url: r.url }, caption: `${emoji} ${t ? '@' + num(t) + ' ' : ''}${name}`, mentions: t ? [t] : [] }, { quoted: c.msg });
} });

module.exports = [
  { name: 'ascii', category: T, run: async (c) => {
      const t = input(c).slice(0, 12); if (!t) return c.reply(`Usage: *${c.prefix}ascii <short text>*`);
      await c.reply('```' + figlet.textSync(t) + '```');
  } },
  { name: 'news', category: T, run: async (c) => {
      const r = await fetch('https://feeds.bbci.co.uk/news/rss.xml', { signal: AbortSignal.timeout(15000) }); const x = await r.text();
      const items = [...x.matchAll(/<item>[\s\S]*?<title><!\[CDATA\[(.*?)\]\]><\/title>[\s\S]*?<description><!\[CDATA\[(.*?)\]\]><\/description>[\s\S]*?<link>(.*?)<\/link>/g)].slice(0, 5);
      await c.reply('📰 *BBC top news*\n\n' + items.map((m, i) => `${i + 1}. *${m[1]}*\n${m[2]}\n${m[3].split('?')[0]}`).join('\n\n'));
  } },
  { name: 'horo', category: T, run: async (c) => {
      const s = (c.args[0] || '').toLowerCase(); if (!s) return c.reply(`Usage: *${c.prefix}horo aries*`);
      const r = await fetchJson(`https://horoscope-app-api.vercel.app/api/v1/get-horoscope/daily?sign=${encodeURIComponent(s)}&day=TODAY`);
      await c.reply(`🔮 *${s.toUpperCase()}*\n\n${r.data.horoscope_data}`);
  } },
  { name: 'paste', category: T, run: async (c) => {
      const t = input(c); if (!t) return c.reply(`Usage: *${c.prefix}paste <text>* (or reply to text)`);
      const r = await fetch('https://paste.rs', { method: 'POST', body: t, signal: AbortSignal.timeout(15000) }); await c.reply('📋 ' + (await r.text()).trim());
  } },
  { name: 'forwarded', category: T, run: async (c) => {
      const t = input(c); if (!t) return c.reply(`Usage: *${c.prefix}forwarded <text>*`);
      await c.sock.sendMessage(c.jid, { text: t, contextInfo: { isForwarded: true, forwardingScore: 999 } });
  } },
  { name: 'ocr', category: T, run: async (c) => {
      const md = await c.getMedia(); if (!md || md.type !== 'imageMessage') return c.reply('Reply to an image containing text.');
      const fd = new FormData(); fd.append('apikey', process.env.OCR_API_KEY || 'helloworld'); fd.append('file', new Blob([md.buffer], { type: 'image/jpeg' }), 'i.jpg');
      const r = await (await fetch('https://api.ocr.space/parse/image', { method: 'POST', body: fd, signal: AbortSignal.timeout(40000) })).json();
      const t = r.ParsedResults?.[0]?.ParsedText?.trim(); await c.reply(t ? '📝 *Text found:*\n\n' + t : '❌ No text found.');
  } },
  { name: 'ytsearch', category: T, run: async (c) => {
      if (!c.text) return c.reply(`Usage: *${c.prefix}ytsearch <query>*`);
      const r = await yts(c.text); const v = r.videos.slice(0, 6);
      await c.reply(v.length ? '▶️ *YouTube*\n\n' + v.map((x, i) => `${i + 1}. *${x.title}*\n   ⏱ ${x.timestamp} · 👁 ${x.views.toLocaleString()}\n   ${x.url}`).join('\n\n') : 'No results.');
  } },
  { name: 'ttstalk', category: 'STALK', run: async (c) => {
      const u = (c.args[0] || '').replace('@', ''); if (!u) return c.reply(`Usage: *${c.prefix}ttstalk <username>*`);
      const r = await fetchJson('https://www.tikwm.com/api/user/info?unique_id=' + encodeURIComponent(u)); const d = r.data;
      if (!d?.user) return c.reply('❌ User not found.');
      await c.sock.sendMessage(c.jid, { image: { url: d.user.avatarLarger }, caption: `🎵 *${d.user.nickname}* (@${d.user.uniqueId})\n\n${d.user.signature || ''}\n\n👥 Followers: ${d.stats.followerCount.toLocaleString()}\n➡️ Following: ${d.stats.followingCount}\n❤️ Likes: ${d.stats.heartCount.toLocaleString()}\n🎬 Videos: ${d.stats.videoCount}` }, { quoted: c.msg });
  } },
  // games
  { name: 'wordle', category: 'GAMES', run: async (c) => {
      games.active.set(c.jid, { type: 'wordle', word: rand(WORDS5), tries: [], rows: [] });
      await c.reply('🟩 *Wordle*\n\nGuess the 5-letter word in 6 tries — just send a 5-letter word.\n🟩 right spot · 🟨 wrong spot · ⬛ not in word');
  } },
  { name: 'guessflag', category: 'GAMES', run: async (c) => {
      const [flag, answer] = rand(FLAGS); games.active.set(c.jid, { type: 'guessflag', flag, answer });
      await c.reply(`🏳️ *Which country is this?*\n\n${flag}\n\n_Type the country name. ${c.prefix}giveup to quit._`);
  } },
  { name: 'tictactoe', aliases: ['ttt'], category: 'GAMES', run: async (c) => {
      const o = c.mentioned[0] || c.quoted?.sender; if (!o) return c.reply(`Usage: *${c.prefix}ttt @opponent* — then take turns sending 1-9`);
      const me = c.ids[0], op = num(o); if (me === op) return c.reply('Pick someone else to play with.');
      games.active.set(c.jid, { type: 'ttt', board: Array(9).fill(null), players: [me, op], jids: [c.sender, o], turn: 0 });
      await c.reply(`⭕❌ *Tic-Tac-Toe*\n\n1️⃣2️⃣3️⃣\n4️⃣5️⃣6️⃣\n7️⃣8️⃣9️⃣\n\n@${me} ❌ vs @${op} ⭕\n@${me} starts — send a number 1-9`, { mentions: [c.sender, o] });
  } },
  // fun
  text('shayari', SHAYARI), text('roseday', ROSE), text('iloveyou', ILY), text('teddy', TEDDY), text('coffe', COFFEE),
  // anime reactions
  react('hug', 'hug', '🤗'), react('kiss', 'kiss', '😘'), react('pat', 'pat', '🥰'), react('cry', 'cry', '😭'), react('smile', 'smile', '😊'), react('wave', 'wave', '👋'),
];
