const conn = () => require('../connection');
const master = require('../master');
const { runtime } = require('../util');
const C = 'OWNER';
const M = { category: C, master: true };
const digits = (s) => String(s || '').replace(/\D/g, '');

module.exports = [
  { name: 'pair', ...M, run: async (c) => {
      const n = digits(c.args[0]);
      if (n.length < 7 || n.length > 15) return c.reply(`Usage: *${c.prefix}pair 2557xxxxxxxx*\nLinks another WhatsApp number to this bot. I will send the 8-character code here.`);
      const list = await conn().listAll();
      if (list.find((x) => x.phone === n && x.connected)) return c.reply('✅ That number is already connected.');
      await c.reply(`⏳ Requesting a pairing code for *+${n}*…`);
      await conn().requestPair(n, {
        onCode: (code) => c.reply(`🔑 *Pairing code for +${n}*\n\n*${code}*\n\nOn that phone: WhatsApp → ⋮ → *Linked devices* → *Link a device* → *Link with phone number instead* → enter the code.\n⏱ It expires in about 1 minute.`),
        onConnected: () => c.reply(`✅ *+${n}* is now connected! Send *.menu* from that number.\nSee all with *${c.prefix}listpair*.`),
        onFail: (m) => c.reply(`❌ Pairing +${n} failed: ${m}`),
      });
  } },
  { name: 'listpair', ...M, run: async (c) => {
      const list = (await conn().listAll()).filter((x) => x.paired);
      const masters = master.all();
      await c.reply(list.length
        ? `📱 *Paired numbers (${list.length})*\n\n` + list.map((x, i) => `${i + 1}. +${x.phone} ${masters.includes(x.phone) ? '⭐' : ''}\n   ${x.connected ? '🟢 online' + (x.name ? ' · ' + x.name : '') + (x.uptime ? ' · ' + runtime(x.uptime / 1000) : '') : x.connecting ? '🟡 connecting' : '🔴 offline'}${x.phone === c.botNum ? '  ← this chat' : ''}`).join('\n\n') + `\n\n⭐ master · *${c.prefix}pair <number>* to add · *${c.prefix}remove <number>* to remove`
        : 'No paired numbers.');
  } },
  { name: 'key', ...M, run: async (c) => {
      if (c.isGroup) return c.reply('For security, use *.key* in a private chat with the bot.');
      const code = require('../sessionAuth').createLoginCode();
      await c.reply(`🔐 *Website Sessions login key*\n\n\`${code}\`\n\nPaste this into the website Sessions login. It works once and expires in 5 minutes. Do not share it.`);
  } },
  { name: 'remove', aliases: ['unpair'], ...M, run: async (c) => {
      const n = digits(c.args[0]); const flags = c.args.slice(1).map((x) => x.toLowerCase());
      if (n.length < 7) return c.reply(`Usage: *${c.prefix}remove 2557xxxxxxxx*\nAdd *yes* to confirm removing this number or the master, and *all* to also delete its saved settings.`);
      const list = await conn().listAll(); const x = list.find((y) => y.phone === n);
      if (!x) return c.reply(`❌ +${n} is not paired. See *${c.prefix}listpair*.`);
      const risky = n === c.botNum || master.isMasterNumber(n);
      if (risky && !flags.includes('yes')) return c.reply(`⚠️ +${n} is ${n === c.botNum ? 'the number you are chatting with' : 'a master number'}.\nIf you remove it${n === c.botNum ? ', this bot stops replying' : ''}${master.isMasterNumber(n) ? ' and the next number you pair becomes master' : ''}.\nSend *${c.prefix}remove ${n} yes* to confirm.`);
      await c.reply(`⏳ Removing +${n}…`).catch(() => {});
      await conn().disconnect(n, { wipeData: flags.includes('all') });
      await c.reply(`✅ *+${n}* removed${flags.includes('all') ? ' (settings deleted too)' : ''}.${x.connected ? '' : '\nℹ️ That number was offline, so also remove "MANSURY-MD" from its phone: WhatsApp → Linked devices.'}`).catch(() => {});
  } },
];
