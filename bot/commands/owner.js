const { jidNormalizedUser } = require('@whiskeysockets/baileys');
const { num } = require('../util');
const C = 'OWNER';
const jidOf = (c) => { const t = c.getTarget(); return t ? jidNormalizedUser(t) : null; };
const lastOf = (c) => [{ key: c.msg.key, messageTimestamp: c.msg.messageTimestamp }];
const STATUS_REACTIONS = ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '🩷', '🩵', '💖', '💝', '💗', '💓', '💞', '💕', '💘', '💌', '❤️‍🔥', '😍', '🥰', '😘', '🤩', '😂', '🔥', '🥹', '🙏', '👏', '🫶'];
const chooseStatusReaction = (value) => {
  if (/^\d+$/.test(value || '')) return STATUS_REACTIONS[Number(value) - 1] || null;
  return STATUS_REACTIONS.includes(value) ? value : null;
};

const toggle = (name, key, note = '') => ({
  name, category: C, owner: true,
  run: async (c) => {
    const v = (c.args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(v)) return c.reply(`Usage: *${c.prefix}${name} on|off*\nCurrent: *${c.st[key] ? 'ON' : 'OFF'}*${note}`);
    c.st[key] = v === 'on'; c.db.save(c.botNum);
    await c.reply(`✅ *${name}* is now *${v.toUpperCase()}*`);
  },
});

const chat = (name, mod) => ({ name, category: C, owner: true, run: async (c) => {
  await c.sock.chatModify(mod(c), c.jid); await c.reply(`✅ ${name} done.`);
} });

module.exports = [
  { name: 'mode', category: C, owner: true, run: async (c) => {
      const v = (c.args[0] || '').toLowerCase();
      if (!['public', 'private'].includes(v)) return c.reply(`Usage: *${c.prefix}mode public|private*\nCurrent: *${c.st.mode}*`);
      c.st.mode = v; c.db.save(c.botNum); await c.reply(`✅ Mode set to *${v}*`);
  } },
  { name: 'settings', category: C, owner: true, run: (c) => {
      const s = c.st, on = (b) => (b ? '✅' : '❌');
      return c.reply(`⚙️ *Settings*\n\n🔣 Prefix: ${s.prefix || 'none'}\n🔒 Mode: ${s.mode}\n${on(s.autotyping)} autotyping\n${on(s.autorecording)} autorecording\n${on(s.autoreact)} autoreact\n${on(s.autostatus)} autostatus\n${on(s.autoviewstatusreact)} autostatus2 (${s.statusReactEmoji})\n${on(s.anticall)} anticall\n${on(s.antidelete)} antidelete\n${on(s.antiviewonce)} antiviewonce\n${on(s.autobio)} autobio\n👮 Sudo: ${s.sudo.length}\n🚫 Banned: ${Object.keys(s.bans).length}\n🛡 Anti-ban: ${s.antiban.enabled ? 'ON' : 'OFF'}`);
  } },
  { name: 'setprefix', category: C, owner: true, run: async (c) => {
      const p = c.args[0]; if (!p) return c.reply(`Usage: *${c.prefix}setprefix <symbol>*`);
      c.st.prefix = p; c.db.save(c.botNum); await c.reply(`✅ Prefix is now *${p}*`);
  } },
  { name: 'delprefix', category: C, owner: true, run: async (c) => {
      c.st.prefix = ''; c.db.save(c.botNum);
      await c.reply('✅ Prefix removed — commands now work *without* a prefix. Use setprefix to restore one.');
  } },
  { name: 'block', category: C, owner: true, run: async (c) => { const j = jidOf(c); if (!j) return c.reply('Mention, reply, or give a number.'); await c.sock.updateBlockStatus(j, 'block'); await c.reply('🚫 Blocked.'); } },
  { name: 'unblock', category: C, owner: true, run: async (c) => { const j = jidOf(c); if (!j) return c.reply('Mention, reply, or give a number.'); await c.sock.updateBlockStatus(j, 'unblock'); await c.reply('✅ Unblocked.'); } },
  { name: 'addsudo', category: C, strict: true, run: async (c) => {
      const j = jidOf(c); if (!j) return c.reply('Mention, reply, or give a number.');
      if (!c.st.sudo.includes(num(j))) c.st.sudo.push(num(j)); c.db.save(c.botNum);
      await c.reply(`👮 @${num(j)} is now sudo.`, { mentions: [j] });
  } },
  { name: 'delsudo', category: C, strict: true, run: async (c) => {
      const j = jidOf(c); if (!j) return c.reply('Mention, reply, or give a number.');
      c.st.sudo = c.st.sudo.filter((x) => x !== num(j)); c.db.save(c.botNum);
      await c.reply(`✅ @${num(j)} removed from sudo.`, { mentions: [j] });
  } },
  { name: 'sudolist', category: C, owner: true, run: (c) => c.reply(c.st.sudo.length ? '👮 *Sudo users*\n' + c.st.sudo.map((n) => '• ' + n).join('\n') : 'No sudo users.') },
  { name: 'setbotbio', category: C, owner: true, run: async (c) => { if (!c.text) return c.reply('Give the new bio text.'); await c.sock.updateProfileStatus(c.text); await c.reply('✅ Bio updated.'); } },
  { name: 'profilename', category: C, owner: true, run: async (c) => { if (!c.text) return c.reply('Give the new name.'); await c.sock.updateProfileName(c.text); await c.reply('✅ Name updated.'); } },
  { name: 'setpp', aliases: ['setbotpp'], category: C, owner: true, run: async (c) => {
      const md = await c.getMedia(); if (!md || md.type !== 'imageMessage') return c.reply('Reply to an image.');
      await c.sock.updateProfilePicture(c.botJid, md.buffer); await c.reply('✅ Profile photo updated.');
  } },
  { name: 'removephoto', category: C, owner: true, run: async (c) => { await c.sock.removeProfilePicture(c.botJid); await c.reply('✅ Profile photo removed.'); } },
  { name: 'mypp', category: C, owner: true, run: async (c) => {
      const url = await c.sock.profilePictureUrl(c.botJid, 'image').catch(() => null);
      if (!url) return c.reply('No profile photo.');
      await c.sock.sendMessage(c.jid, { image: { url }, caption: '🖼 My profile photo' }, { quoted: c.msg });
  } },
  toggle('autobio', 'autobio', '\n(updates status every 5 min)'),
  { name: 'autostatus', category: C, owner: true, ownerOrMaster: true, run: async (c) => {
      const value = (c.args[0] || '').toLowerCase();
      if (!['on', 'off'].includes(value)) return c.reply(`Usage: *${c.prefix}autostatus on|off*\nCurrent: *${c.st.autostatus ? 'ON' : 'OFF'}*\nThis marks contact statuses as viewed.`);
      const enabled = value === 'on';
      c.st.autostatus = enabled;
      c.db.save(c.botNum);
      await c.reply(`✅ Status auto-view is *${value.toUpperCase()}*.\nStatus reactions: *${c.st.autoviewstatusreact ? 'ON' : 'OFF'}* (${c.st.statusReactEmoji}). Use *${c.prefix}autostatus2 on|off [number|emoji]* to change reactions.`);
  } },
  { name: 'autostatus2', aliases: ['autoviewstatusreact', 'statusreact'], category: C, owner: true, ownerOrMaster: true, run: async (c) => {
      const action = (c.args[0] || '').toLowerCase();
      const list = STATUS_REACTIONS.map((emoji, i) => `${i + 1}. ${emoji}`).join('  ');
      if (action === 'on' || action === 'off') {
        const selected = c.args[1] ? chooseStatusReaction(c.args[1]) : null;
        if (c.args[1] && !selected) return c.reply(`Choose a reaction number or emoji from this list:\n${list}`);
        if (selected) c.st.statusReactEmoji = selected;
        c.st.autoviewstatusreact = action === 'on';
        c.db.save(c.botNum);
        return c.reply(`✅ Status reactions are *${action.toUpperCase()}*.\nReaction: ${c.st.statusReactEmoji}\nStatus auto-view is *${c.st.autostatus ? 'ON' : 'OFF'}*.`);
      }
      const selected = chooseStatusReaction(c.args[0]);
      if (selected) {
        c.st.statusReactEmoji = selected; c.db.save(c.botNum);
        return c.reply(`✅ Status reaction set to ${selected}. Auto-view/react is *${c.st.autoviewstatusreact ? 'ON' : 'OFF'}*.`);
      }
      return c.reply(`💟 *autostatus2 — Status reactions*\nCurrent: *${c.st.autoviewstatusreact ? 'ON' : 'OFF'}* · Reaction: ${c.st.statusReactEmoji}\nStatus auto-view: *${c.st.autostatus ? 'ON' : 'OFF'}*\n\nUse *${c.prefix}autostatus2 on|off [number|emoji]*\nPick a reaction with *${c.prefix}autostatus2 <number|emoji>*:\n${list}`);
  } },
  toggle('autotyping', 'autotyping'),
  toggle('autorecording', 'autorecording'),
  toggle('autoreact', 'autoreact'),
  toggle('anticall', 'anticall'),
  toggle('antidelete', 'antidelete', '\n(deleted messages are sent to your own chat)'),
  toggle('antiviewonce', 'antiviewonce', '\n(view-once media is sent to your own chat)'),
  { name: 'save', category: C, owner: true, run: async (c) => {
      const md = await c.getMedia(); if (!md) return c.reply('Reply to a media message.');
      const k = { imageMessage: 'image', videoMessage: 'video', audioMessage: 'audio', stickerMessage: 'sticker', documentMessage: 'document' }[md.type];
      await c.sock.sendMessage(c.botJid, { [k]: md.buffer, mimetype: md.mimetype, fileName: 'saved' }); await c.react('✅');
  } },
  chat('archive', (c) => ({ archive: true, lastMessages: lastOf(c) })),
  chat('unarchive', (c) => ({ archive: false, lastMessages: lastOf(c) })),
  chat('chatpin', () => ({ pin: true })),
  chat('unpin', () => ({ pin: false })),
  chat('markread', (c) => ({ markRead: true, lastMessages: lastOf(c) })),
  chat('markunread', (c) => ({ markRead: false, lastMessages: lastOf(c) })),
  chat('unmutechat', () => ({ mute: null })),
  { name: 'join', category: C, owner: true, run: async (c) => {
      const code = (c.text.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/) || [])[1]; if (!code) return c.reply('Give a group invite link.');
      await c.sock.groupAcceptInvite(code); await c.reply('✅ Joined.');
  } },
  { name: 'listgc', category: C, owner: true, run: async (c) => {
      const all = Object.values(await c.sock.groupFetchAllParticipating());
      await c.reply(all.length ? `👥 *Groups (${all.length})*\n\n` + all.map((g, i) => `${i + 1}. ${g.subject}\n   ${g.id}`).join('\n') : 'Not in any group.');
  } },
  { name: 'getprivacy', category: C, owner: true, run: async (c) => {
      const p = await c.sock.fetchPrivacySettings(true);
      await c.reply('🔐 *Privacy*\n\n' + Object.entries(p).map(([k, v]) => `• ${k}: ${v}`).join('\n'));
  } },
  { name: 'lastseen', category: C, owner: true, run: async (c) => {
      const v = c.args[0]; if (!['all', 'contacts', 'contact_blacklist', 'none'].includes(v)) return c.reply('Usage: lastseen all|contacts|contact_blacklist|none');
      await c.sock.updateLastSeenPrivacy(v); await c.reply('✅ Last seen → ' + v);
  } },
  { name: 'privacy', category: C, owner: true, run: async (c) => {
      const v = c.args[0]; if (!['all', 'contacts', 'contact_blacklist', 'none'].includes(v)) return c.reply('Usage: privacy all|contacts|contact_blacklist|none  (profile photo visibility)');
      await c.sock.updateProfilePicturePrivacy(v); await c.reply('✅ Profile photo visibility → ' + v);
  } },
  { name: 'groupadd', category: C, owner: true, run: async (c) => {
      const v = c.args[0]; if (!['all', 'contacts', 'contact_blacklist'].includes(v)) return c.reply('Usage: groupadd all|contacts|contact_blacklist  (who can add you to groups)');
      await c.sock.updateGroupsAddPrivacy(v); await c.reply('✅ Group add privacy → ' + v);
  } },
  { name: 'forward', aliases: ['fwd'], category: C, owner: true, run: async (c) => {
      if (!c.quoted) return c.reply('Reply to a message, then: forward <number or group jid>');
      const t = c.args[0]; if (!t) return c.reply('Give a target number or jid.');
      const to = t.includes('@') ? t : t.replace(/[^0-9]/g, '') + '@s.whatsapp.net';
      await c.sock.sendMessage(to, { forward: { key: c.quoted.key, message: c.quoted.message } }); await c.reply('✅ Forwarded.');
  } },
  { name: 'edit', category: C, owner: true, run: async (c) => {
      if (!c.quoted?.key.fromMe) return c.reply('Reply to one of *my* messages, then: edit <new text>');
      if (!c.text) return c.reply('Give the new text.');
      await c.sock.sendMessage(c.jid, { text: c.text, edit: c.quoted.key });
  } },
];
