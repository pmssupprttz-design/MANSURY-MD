const { fetchJson, rand, pct, num } = require('../util');
const C = 'FUN';

const COMPLIMENTS = ['You light up every room you walk into.', 'Your kindness is contagious.', 'You are smarter than you think.', 'You make hard things look easy.', 'The world is better with you in it.'];
const FLIRT = ['Are you Wi-Fi? Because I’m feeling a connection.', 'Do you have a map? I keep getting lost in your eyes.', 'Is your name Google? Because you have everything I’ve been searching for.', 'Are you a magician? Whenever I look at you, everyone else disappears.'];
const NIGHT = ['Goodnight 🌙 may your dreams be sweet.', 'Sleep tight and wake up with a smile 😴✨', 'Rest well — tomorrow is a new chance 🌟', 'Close your eyes, let go of today. Goodnight 💤'];
const LOVE = ['Every moment with you is my favourite. ❤️', 'You are my today and all of my tomorrows. 💞', 'Distance means nothing when someone means everything. 💖', 'You are the reason I smile every day. 😍'];

const withTarget = (c) => c.getTarget();
const rate = (name, emoji, label) => ({ name, category: C, run: async (c) => {
  const t = withTarget(c) || c.sender;
  await c.reply(`${emoji} @${num(t)} is *${pct()}%* ${label}`, { mentions: [t] });
} });
const pickMsg = (name, list, emoji) => ({ name, category: C, run: (c) => c.reply(`${emoji} ${rand(list)}`) });
const waifu = (name, cat, caption) => ({ name, category: 'ANIME', run: async (c) => {
  const r = await fetchJson(`https://api.waifu.pics/sfw/${cat}`);
  await c.sock.sendMessage(c.jid, { image: { url: r.url }, caption }, { quoted: c.msg });
} });

module.exports = [
  { name: 'joke', category: C, run: async (c) => { const r = await fetchJson('https://official-joke-api.appspot.com/random_joke'); await c.reply(`😂 ${r.setup}\n\n*${r.punchline}*`); } },
  { name: 'joke2', category: C, run: async (c) => { const r = await fetchJson('https://v2.jokeapi.dev/joke/Any?safe-mode&type=single'); await c.reply('😂 ' + r.joke); } },
  { name: 'fact', category: C, run: async (c) => { const r = await fetchJson('https://uselessfacts.jsph.pl/api/v2/facts/random?language=en'); await c.reply('💡 *Fact*\n\n' + r.text); } },
  { name: 'quote', aliases: ['quotes'], category: C, run: async (c) => { const [r] = await fetchJson('https://zenquotes.io/api/random'); await c.reply(`💬 “${r.q}”\n\n— *${r.a}*`); } },
  { name: 'question', category: C, run: (c) => c.reply('❓ ' + rand(['What is the best thing that happened to you this week?', 'If you could travel anywhere right now, where would you go?', 'What skill would you love to master?', 'What is your favourite childhood memory?', 'What would you do with a free day?'])) },
  { name: 'insult', aliases: ['roast'], category: C, run: async (c) => {
      const t = withTarget(c); const r = await fetchJson('https://evilinsult.com/generate_insult.php?lang=en&type=json');
      await c.reply(`🔥 ${t ? '@' + num(t) + ' ' : ''}${r.insult}`, t ? { mentions: [t] } : {});
  } },
  pickMsg('compliment', COMPLIMENTS, '🥰'), pickMsg('flirt', FLIRT, '😉'), pickMsg('goodnight', NIGHT, '🌙'), pickMsg('lovemsg', LOVE, '💌'),
  { name: 'ship', category: C, run: async (c) => {
      const a = c.mentioned[0] || c.sender, b = c.mentioned[1] || c.quoted?.sender;
      if (!b) return c.reply(`Usage: *${c.prefix}ship @user1 @user2* (or reply + mention)`);
      await c.reply(`💘 @${num(a)} ❤️ @${num(b)}\n\nCompatibility: *${pct()}%*`, { mentions: [a, b] });
  } },
  rate('simp', '🥺', 'simp'), rate('stupid', '🤪', 'stupid'), rate('handsome', '😎', 'handsome'), rate('pretty', '💅', 'pretty'),
  waifu('waifu', 'waifu', '🌸 Waifu'), waifu('animepic', 'neko', '🌸 Anime'), waifu('weeb', 'shinobu', '🌸 Weeb'),
  { name: 'pokemon', category: 'ANIME', run: async (c) => {
      if (!c.args[0]) return c.reply(`Usage: *${c.prefix}pokemon pikachu*`);
      const p = await fetchJson('https://pokeapi.co/api/v2/pokemon/' + c.args[0].toLowerCase());
      await c.sock.sendMessage(c.jid, { image: { url: p.sprites.other['official-artwork'].front_default || p.sprites.front_default },
        caption: `⚡ *${p.name.toUpperCase()}* #${p.id}\n\n🧬 Type: ${p.types.map((t) => t.type.name).join(', ')}\n📏 Height: ${p.height / 10} m\n⚖️ Weight: ${p.weight / 10} kg\n💥 Abilities: ${p.abilities.map((a) => a.ability.name).join(', ')}\n❤️ HP: ${p.stats[0].base_stat}  ⚔️ Atk: ${p.stats[1].base_stat}  🛡 Def: ${p.stats[2].base_stat}` }, { quoted: c.msg });
  } },
  { name: 'pokepic', category: 'ANIME', run: async (c) => {
      const id = 1 + Math.floor(Math.random() * 898); const p = await fetchJson('https://pokeapi.co/api/v2/pokemon/' + id);
      await c.sock.sendMessage(c.jid, { image: { url: p.sprites.other['official-artwork'].front_default }, caption: `⚡ ${p.name}` }, { quoted: c.msg });
  } },
];
