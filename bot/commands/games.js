const games = require('../games');
const { fetchJson, rand, pct, num } = require('../util');
const C = 'GAMES';

const WORDS = ['android', 'network', 'keyboard', 'monitor', 'software', 'database', 'printer', 'internet', 'security', 'pharmacy', 'computer', 'software', 'tanzania', 'kilimanjaro', 'zanzibar', 'elephant', 'savannah', 'business', 'customer', 'invoice'];
const RIDDLES = [
  ['What has keys but can’t open locks?', 'keyboard'], ['What has hands but can’t clap?', 'clock'], ['What gets wetter the more it dries?', 'towel'],
  ['What has a head and a tail but no body?', 'coin'], ['The more you take, the more you leave behind. What am I?', 'footsteps'],
  ['What can travel around the world while staying in a corner?', 'stamp'], ['What has many teeth but cannot bite?', 'comb'],
  ['I speak without a mouth and hear without ears. What am I?', 'echo'],
];
const TRUTH = ['What is your biggest fear?', 'What is the most embarrassing thing you have done?', 'Who was your first crush?', 'What is a secret you have never told anyone?', 'What is the last lie you told?', 'What is your worst habit?', 'Have you ever cheated on a test?'];
const DARE = ['Send a voice note singing your favourite song.', 'Change your profile photo to a funny one for 1 hour.', 'Text the 5th person in your chat list "I miss you".', 'Say the alphabet backwards in a voice note.', 'Send your most recent photo in the gallery.', 'Talk in rhymes for the next 5 minutes.'];
const WYR = ['Would you rather be able to fly or be invisible?', 'Would you rather have unlimited money or unlimited time?', 'Would you rather never use social media again or never watch TV again?', 'Would you rather be famous or be rich?', 'Would you rather live without music or without movies?'];
const BALL = ['It is certain.', 'Without a doubt.', 'Yes — definitely.', 'Most likely.', 'Ask again later.', 'Cannot predict now.', 'Don’t count on it.', 'My sources say no.', 'Very doubtful.'];
const shuffle = (s) => { const a = [...s]; do { a.sort(() => Math.random() - 0.5); } while (a.join('') === s); return a.join(''); };
const dec = (s) => s.replace(/&quot;/g, '"').replace(/&#039;/g, "'").replace(/&amp;/g, '&').replace(/&eacute;/g, 'é');

module.exports = [
  { name: 'trivia', category: C, run: async (c) => {
      const r = await fetchJson('https://opentdb.com/api.php?amount=1&type=multiple');
      const q = r.results[0];
      const options = [...q.incorrect_answers, q.correct_answer].map(dec).sort(() => Math.random() - 0.5);
      games.active.set(c.jid, { type: 'trivia', answer: dec(q.correct_answer), options });
      await c.reply(`🧠 *Trivia* (${dec(q.category)})\n\n${dec(q.question)}\n\n${options.map((o, i) => `${'ABCD'[i]}. ${o}`).join('\n')}\n\n_Reply with A, B, C or D_`);
  } },
  { name: 'scramble', category: C, run: async (c) => {
      const w = rand(WORDS); games.active.set(c.jid, { type: 'scramble', word: w });
      await c.reply(`🔀 *Unscramble this word:*\n\n*${shuffle(w).toUpperCase()}*\n\n_Type the answer. ${c.prefix}hint for a clue, ${c.prefix}giveup to quit_`);
  } },
  { name: 'hangman', category: C, run: async (c) => {
      const w = rand(WORDS); games.active.set(c.jid, { type: 'hangman', word: w, used: [], lives: 6 });
      await c.reply(`🪢 *Hangman*\n\n${[...w].map(() => '_').join(' ')}\n❤️ Lives: 6\n\n_Send a letter or guess the whole word._`);
  } },
  { name: 'guess', category: C, run: async (c) => {
      games.active.set(c.jid, { type: 'guess', number: 1 + Math.floor(Math.random() * 100), tries: 0 });
      await c.reply('🔢 *Guess the number* between 1 and 100. You have 8 tries — send your guess!');
  } },
  { name: 'hint', category: C, run: async (c) => {
      const g = games.active.get(c.jid); if (!g) return c.reply('No active game here.');
      if (g.type === 'scramble') return c.reply(`💡 Starts with *${g.word[0].toUpperCase()}*, ${g.word.length} letters.`);
      if (g.type === 'hangman') return c.reply(`💡 ${g.word.length} letters, starts with *${g.word[0].toUpperCase()}*`);
      if (g.type === 'riddle') return c.reply(`💡 Starts with *${g.answer[0].toUpperCase()}*`);
      return c.reply('No hint for this game.');
  } },
  { name: 'giveup', category: C, run: async (c) => {
      const g = games.active.get(c.jid); if (!g) return c.reply('No active game here.');
      games.active.delete(c.jid); await c.reply(`🏳️ Answer: *${g.answer || g.word || g.number}*`);
  } },
  { name: 'riddle', category: C, run: async (c) => {
      const [q, a] = rand(RIDDLES); games.active.set(c.jid, { type: 'scramble', word: a, answer: a });
      await c.reply(`🧩 *Riddle*\n\n${q}\n\n_Type your answer. ${c.prefix}giveup to see it._`);
  } },
  { name: 'rps', category: C, run: async (c) => {
      const m = ['rock', 'paper', 'scissors'], u = (c.args[0] || '').toLowerCase();
      if (!m.includes(u)) return c.reply(`Usage: *${c.prefix}rps rock|paper|scissors*`);
      const b = rand(m); const win = (u === 'rock' && b === 'scissors') || (u === 'paper' && b === 'rock') || (u === 'scissors' && b === 'paper');
      await c.reply(`You: *${u}*  vs  Me: *${b}*\n\n${u === b ? '🤝 Draw!' : win ? '🎉 You win!' : '😎 I win!'}`);
  } },
  { name: 'slots', category: C, run: async (c) => {
      const s = ['🍒', '🍋', '🍇', '🔔', '💎', '7️⃣'], r = [rand(s), rand(s), rand(s)];
      await c.reply(`🎰 ${r.join(' | ')}\n\n${r[0] === r[1] && r[1] === r[2] ? '🎉 JACKPOT!' : r[0] === r[1] || r[1] === r[2] || r[0] === r[2] ? '✨ Two of a kind!' : '😢 Try again!'}`);
  } },
  { name: 'truth', category: C, run: (c) => c.reply('🤔 *Truth*\n\n' + rand(TRUTH)) },
  { name: 'dare', category: C, run: (c) => c.reply('😈 *Dare*\n\n' + rand(DARE)) },
  { name: 'wyr', category: C, run: (c) => c.reply('🤷 ' + rand(WYR)) },
  { name: '8ball', category: C, run: (c) => c.text ? c.reply(`🎱 ${rand(BALL)}`) : c.reply(`Ask a question: *${c.prefix}8ball will I be rich?*`) },
  { name: 'dice', category: C, run: (c) => c.reply(`🎲 You rolled *${1 + Math.floor(Math.random() * 6)}*`) },
  { name: 'coin', category: C, run: (c) => c.reply(`🪙 *${rand(['Heads', 'Tails'])}*`) },
  { name: 'random', category: C, run: (c) => {
      const a = parseInt(c.args[0]) || 1, b = parseInt(c.args[1]) || 100, [lo, hi] = a < b ? [a, b] : [b, a];
      return c.reply(`🎯 *${lo + Math.floor(Math.random() * (hi - lo + 1))}*  (${lo}–${hi})`);
  } },
  { name: 'pick', category: C, run: (c) => {
      const o = c.text.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
      return o.length < 2 ? c.reply(`Usage: *${c.prefix}pick pizza | burger | chips*`) : c.reply(`🎯 I pick: *${rand(o)}*`);
  } },
];
