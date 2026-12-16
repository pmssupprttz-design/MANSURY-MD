// Active game state per chat + answer checker used by messageHandler
const active = new Map(); // jid -> { type, ... }

async function check(ctx) {
  const g = active.get(ctx.jid);
  if (!g) return false;
  const t = (ctx.body || '').trim().toLowerCase();
  if (!t) return false;
  const end = () => active.delete(ctx.jid);

  if (g.type === 'trivia') {
    const idx = 'abcd'.indexOf(t);
    const ok = (t.length === 1 && idx >= 0 && g.options[idx] === g.answer) || t === g.answer.toLowerCase();
    if (!ok) return t.length === 1 && idx >= 0 ? (await ctx.reply('❌ Wrong! Try again or *giveup*.'), true) : false;
    end(); await ctx.reply(`✅ Correct! *${g.answer}*`); return true;
  }
  if (g.type === 'scramble') {
    if (t !== g.word) return false;
    end(); await ctx.reply(`✅ Correct! The word was *${g.word}*`); return true;
  }
  if (g.type === 'guess') {
    if (!/^\d+$/.test(t)) return false;
    const n = Number(t); g.tries++;
    if (n === g.number) { end(); await ctx.reply(`🎉 Correct! It was *${g.number}* (${g.tries} tries)`); return true; }
    if (g.tries >= 8) { end(); await ctx.reply(`💀 Out of tries! It was *${g.number}*`); return true; }
    await ctx.reply(n < g.number ? `⬆️ Higher (${8 - g.tries} tries left)` : `⬇️ Lower (${8 - g.tries} tries left)`); return true;
  }
  if (g.type === 'hangman') {
    if (!/^[a-z]+$/.test(t)) return false;
    if (t.length > 1) {
      if (t === g.word) { end(); await ctx.reply(`🎉 You got it: *${g.word}*`); return true; }
      g.lives--;
    } else if (g.used.includes(t)) { await ctx.reply('Already used: ' + g.used.join(' ')); return true; }
    else { g.used.push(t); if (!g.word.includes(t)) g.lives--; }
    const shown = [...g.word].map((c) => (g.used.includes(c) ? c : '_')).join(' ');
    if (!shown.includes('_')) { end(); await ctx.reply(`🎉 You win! *${g.word}*`); return true; }
    if (g.lives <= 0) { end(); await ctx.reply(`💀 You lost! Word: *${g.word}*`); return true; }
    await ctx.reply(`${shown}\n❤️ Lives: ${g.lives}\n🔤 Used: ${g.used.join(' ')}`); return true;
  }

  if (g.type === 'wordle') {
    if (!/^[a-z]{5}$/.test(t)) return false;
    g.tries.push(t);
    const res = [...t].map((ch, i) => (g.word[i] === ch ? '🟩' : g.word.includes(ch) ? '🟨' : '⬛')).join('');
    g.rows.push(`${res}  ${t.toUpperCase()}`);
    if (t === g.word) { end(); await ctx.reply(`🎉 *Wordle solved in ${g.tries.length}!*\n\n${g.rows.join('\n')}`); return true; }
    if (g.tries.length >= 6) { end(); await ctx.reply(`💀 Out of tries! The word was *${g.word.toUpperCase()}*\n\n${g.rows.join('\n')}`); return true; }
    await ctx.reply(`${g.rows.join('\n')}\n\n${6 - g.tries.length} tries left`); return true;
  }
  if (g.type === 'guessflag') {
    if (t !== g.answer.toLowerCase()) return false;
    end(); await ctx.reply(`✅ Correct! It is *${g.answer}* ${g.flag}`); return true;
  }
  if (g.type === 'ttt') {
    if (!/^[1-9]$/.test(t)) return false;
    const me = g.players.findIndex((p) => ctx.ids.includes(p));
    if (me !== g.turn) return false;
    const i = Number(t) - 1;
    if (g.board[i]) { await ctx.reply('That square is taken.'); return true; }
    g.board[i] = me === 0 ? 'X' : 'O';
    const L = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
    const won = L.some((l) => l.every((k) => g.board[k] === g.board[i]));
    const show = () => [0, 3, 6].map((r) => g.board.slice(r, r + 3).map((v, k) => (v === 'X' ? '❌' : v === 'O' ? '⭕' : ['1️⃣','2️⃣','3️⃣','4️⃣','5️⃣','6️⃣','7️⃣','8️⃣','9️⃣'][r + k])).join('')).join('\n');
    if (won) { end(); await ctx.reply(`🎉 @${g.players[me]} wins!\n\n${show()}`, { mentions: g.jids }); return true; }
    if (g.board.every(Boolean)) { end(); await ctx.reply(`🤝 Draw!\n\n${show()}`); return true; }
    g.turn = 1 - g.turn;
    await ctx.reply(`${show()}\n\n@${g.players[g.turn]} your turn (${g.turn === 0 ? '❌' : '⭕'}) — send 1-9`, { mentions: g.jids }); return true;
  }
  return false;
}

module.exports = { active, check };
