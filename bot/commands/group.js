const { jidNormalizedUser } = require('@whiskeysockets/baileys');
const { num, rand } = require('../util');
const { addWarning, DEFAULT_WARN_LIMIT, MAX_WARN_LIMIT } = require('../warnings');
const C = 'GROUP';
const pid = (p) => (typeof p === 'string' ? p : p.id || p.phoneNumber);
const mention = (c, jids, text) => c.reply(text, { mentions: jids });
const memberJids = (c) => c.ctxParts.map(pid);
const A = { group: true, admin: true, botAdmin: true };

async function parts(c) { const g = c.info || await c.group(); return g; }
const tagText = (list) => list.map((j) => '@' + num(j)).join(' ');

const update = (name, action, verb) => ({
  name, category: C, ...A,
  run: async (c) => {
    const t = c.getTarget(); if (!t) return c.reply(`Mention, reply to, or give the number of the member to ${name}.`);
    const jid = action === 'add' ? num(t) + '@s.whatsapp.net' : t;
    const res = await c.sock.groupParticipantsUpdate(c.jid, [jid], action);
    const status = res?.[0]?.status;
    if (status && String(status) !== '200') return c.reply(`⚠️ Could not ${name} (status ${status}).${action === 'add' ? ' The user may have privacy settings that block adding — share the invite link instead.' : ''}`);
    await mention(c, [jid], `✅ @${num(jid)} ${verb}.`);
  },
});

const toggleG = (name, key, extra) => ({
  name, category: C, group: true, admin: true,
  run: async (c) => {
    const g = c.db.group(c.st, c.jid);
    const v = (c.args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(v)) return c.reply(`Usage: *${c.prefix}${name} on|off*\nCurrent: *${g[key] ? 'ON' : 'OFF'}*${extra || ''}`);
    g[key] = v === 'on'; c.db.save(c.botNum);
    await c.reply(`✅ *${name}* is now *${v.toUpperCase()}* for this group.`);
  },
});

module.exports = [
  update('add', 'add', 'was added'),
  update('kick', 'remove', 'was removed'),
  update('promote', 'promote', 'is now an admin'),
  update('demote', 'demote', 'is no longer an admin'),
  { name: 'kickall', category: C, ...A, strict: true, run: async (c) => {
      const { participants } = await parts(c);
      const targets = participants.filter((p) => !p.admin).map(pid);
      if (!targets.length) return c.reply('No non-admin members to remove.');
      await c.reply(`⚠️ Removing ${targets.length} members...`);
      for (let i = 0; i < targets.length; i += 5) {
        await c.sock.groupParticipantsUpdate(c.jid, targets.slice(i, i + 5), 'remove');
        await new Promise((r) => setTimeout(r, 1500));
      }
      await c.reply('✅ Done.');
  } },
  { name: 'mute', category: C, ...A, run: async (c) => { await c.sock.groupSettingUpdate(c.jid, 'announcement'); await c.reply('🔇 Group muted — only admins can send messages.'); } },
  { name: 'unmute', category: C, ...A, run: async (c) => { await c.sock.groupSettingUpdate(c.jid, 'not_announcement'); await c.reply('🔊 Group unmuted — everyone can send messages.'); } },
  { name: 'lockgroup', category: C, ...A, run: async (c) => { await c.sock.groupSettingUpdate(c.jid, 'locked'); await c.reply('🔒 Only admins can edit group info now.'); } },
  { name: 'unlockgroup', category: C, ...A, run: async (c) => { await c.sock.groupSettingUpdate(c.jid, 'unlocked'); await c.reply('🔓 Everyone can edit group info now.'); } },
  { name: 'revoke', category: C, ...A, run: async (c) => { await c.sock.groupRevokeInvite(c.jid); await c.reply('✅ Invite link has been reset.'); } },
  { name: 'grouplink', category: C, group: true, botAdmin: true, run: async (c) => c.reply('🔗 https://chat.whatsapp.com/' + (await c.sock.groupInviteCode(c.jid))) },
  { name: 'setname', category: C, ...A, run: async (c) => { if (!c.text) return c.reply('Give the new group name.'); await c.sock.groupUpdateSubject(c.jid, c.text); await c.reply('✅ Name updated.'); } },
  { name: 'setdesc', category: C, ...A, run: async (c) => { if (!c.text) return c.reply('Give the new description.'); await c.sock.groupUpdateDescription(c.jid, c.text); await c.reply('✅ Description updated.'); } },
  { name: 'setgcpp', category: C, ...A, run: async (c) => {
      const md = await c.getMedia(); if (!md || md.type !== 'imageMessage') return c.reply('Reply to an image.');
      await c.sock.updateProfilePicture(c.jid, md.buffer); await c.reply('✅ Group photo updated.');
  } },
  { name: 'newgroup', category: C, owner: true, run: async (c) => {
      if (!c.text) return c.reply('Give the new group name.');
      const g = await c.sock.groupCreate(c.text, [jidNormalizedUser(c.sender)]);
      await c.reply(`✅ Created *${c.text}*\nhttps://chat.whatsapp.com/${await c.sock.groupInviteCode(g.id).catch(() => '')}`);
  } },
  { name: 'leavegc', category: C, group: true, owner: true, run: async (c) => { await c.reply('👋 Goodbye!'); await c.sock.groupLeave(c.jid); } },
  { name: 'groupinfo', category: C, group: true, run: async (c) => {
      const { meta } = await c.group();
      const admins = meta.participants.filter((p) => p.admin).length;
      await c.reply(`👥 *${meta.subject}*\n\n🆔 ${meta.id}\n👤 Members: ${meta.participants.length}\n👮 Admins: ${admins}\n📅 Created: ${new Date(meta.creation * 1000).toDateString()}\n📝 ${meta.desc || 'No description'}`);
  } },
  { name: 'staff', category: C, group: true, run: async (c) => {
      const { participants } = await c.group();
      const admins = participants.filter((p) => p.admin).map(pid);
      await mention(c, admins, `👮 *Group staff (${admins.length})*\n\n` + admins.map((j) => '• @' + num(j)).join('\n'));
  } },
  { name: 'jid', category: C, run: (c) => c.reply(c.quoted ? c.quoted.sender : c.jid) },
  { name: 'tagall', category: C, group: true, admin: true, run: async (c) => {
      const { participants } = await c.group(); const all = participants.map(pid);
      await mention(c, all, `📢 *${c.text || 'Attention everyone!'}*\n\n` + all.map((j) => '• @' + num(j)).join('\n'));
  } },
  { name: 'tag', category: C, group: true, admin: true, run: async (c) => {
      const { participants } = await c.group(); const all = participants.map(pid);
      const text = c.text || c.quoted?.message?.conversation || c.quoted?.message?.extendedTextMessage?.text;
      if (!text) return c.reply('Give a message or reply to one.');
      await c.sock.sendMessage(c.jid, { text, mentions: all });
  } },
  { name: 'hidetag', category: C, group: true, admin: true, run: async (c) => {
      const { participants } = await c.group();
      await c.sock.sendMessage(c.jid, { text: c.text || '📢', mentions: participants.map(pid) });
  } },
  { name: 'tagadmins', category: C, group: true, run: async (c) => {
      const { participants } = await c.group(); const a = participants.filter((p) => p.admin).map(pid);
      await mention(c, a, `🚨 *${c.text || 'Admins, you are needed!'}*\n\n${tagText(a)}`);
  } },
  { name: 'tagnotadmin', category: C, group: true, admin: true, run: async (c) => {
      const { participants } = await c.group(); const a = participants.filter((p) => !p.admin).map(pid);
      await mention(c, a, `📢 *${c.text || 'Attention!'}*\n\n${tagText(a)}`);
  } },
  { name: 'welcome', category: C, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); const v = (c.args[0] || '').toLowerCase();
      if (v === 'set') { g.welcomeMsg = c.args.slice(1).join(' '); c.db.save(c.botNum); return c.reply('✅ Welcome message saved. Use @user and {group} as placeholders.'); }
      if (!['on', 'off'].includes(v)) return c.reply(`Usage: welcome on|off | welcome set <text>\nCurrent: ${g.welcome ? 'ON' : 'OFF'}`);
      g.welcome = v === 'on'; c.db.save(c.botNum); await c.reply(`✅ Welcome *${v.toUpperCase()}*`);
  } },
  { name: 'goodbye', category: C, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); const v = (c.args[0] || '').toLowerCase();
      if (v === 'set') { g.goodbyeMsg = c.args.slice(1).join(' '); c.db.save(c.botNum); return c.reply('✅ Goodbye message saved. Use @user and {group} as placeholders.'); }
      if (!['on', 'off'].includes(v)) return c.reply(`Usage: goodbye on|off | goodbye set <text>\nCurrent: ${g.goodbye ? 'ON' : 'OFF'}`);
      g.goodbye = v === 'on'; c.db.save(c.botNum); await c.reply(`✅ Goodbye *${v.toUpperCase()}*`);
  } },
  { name: 'rules', category: C, group: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid);
      if (c.args[0] === 'set') {
        const { isAdmin } = await c.group(); if (!isAdmin && !c.isPrivileged) return c.reply('❌ Group admins only.');
        g.rules = c.args.slice(1).join(' '); c.db.save(c.botNum); return c.reply('✅ Rules saved.');
      }
      await c.reply(g.rules ? `📜 *Group rules*\n\n${g.rules}` : `No rules set. Admins: ${c.prefix}rules set <text>`);
  } },
  { name: 'poll', category: C, group: true, run: async (c) => {
      const [q, ...opts] = c.text.split('|').map((s) => s.trim()).filter(Boolean);
      if (!q || opts.length < 2) return c.reply(`Usage: ${c.prefix}poll Question | option 1 | option 2 | ...`);
      await c.sock.sendMessage(c.jid, { poll: { name: q, values: opts.slice(0, 12), selectableCount: 1 } });
  } },
  { name: 'afk', category: C, run: async (c) => {
      c.st.afk[num(c.sender)] = { reason: c.text, time: Date.now() }; c.db.save(c.botNum);
      await c.reply(`💤 You are now AFK${c.text ? ': ' + c.text : ''}`);
  } },
  { name: 'couple', category: C, group: true, run: async (c) => {
      const { participants } = await c.group(); const all = participants.map(pid);
      if (all.length < 2) return c.reply('Not enough members.');
      const a = rand(all); const b = rand(all.filter((x) => x !== a));
      await mention(c, [a, b], `💞 *Couple of the day*\n\n@${num(a)} ❤️ @${num(b)}`);
  } },
  toggleG('antilink', 'antilink', '\n(deletes links, warns repeat offenders, and removes them at the setwarn limit; bot must be admin)'),
  { name: 'setwarn', category: C, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid);
      const value = Number(c.args[0]);
      if (!c.args[0]) return c.reply(`Usage: *${c.prefix}setwarn 1-${MAX_WARN_LIMIT}*\nCurrent link/manual warning limit: *${g.warnLimit || DEFAULT_WARN_LIMIT}*`);
      if (!Number.isInteger(value) || value < 1 || value > MAX_WARN_LIMIT) return c.reply(`Set the warning limit to a whole number from 1 to ${MAX_WARN_LIMIT}.`);
      g.warnLimit = value; c.db.save(c.botNum);
      await c.reply(`✅ Warning limit set to *${value}*. Repeat link violations will remove a member at this limit. I must be a group admin to remove them.`);
  } },
  toggleG('antibadword', 'antibadword', `\n(manage words with the *antiword* command)`),
  { name: 'antiword', category: C, group: true, admin: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); const [sub, ...rest] = c.args; const w = rest.join(' ').toLowerCase();
      if (sub === 'add' && w) { if (!g.badwords.includes(w)) g.badwords.push(w); c.db.save(c.botNum); return c.reply(`✅ Added *${w}*. Turn on with ${c.prefix}antibadword on`); }
      if (sub === 'del' && w) { g.badwords = g.badwords.filter((x) => x !== w); c.db.save(c.botNum); return c.reply(`✅ Removed *${w}*`); }
      if (sub === 'list') return c.reply(g.badwords.length ? '🚫 ' + g.badwords.join(', ') : 'No words set.');
      await c.reply(`Usage: antiword add <word> | del <word> | list`);
  } },
  { name: 'warn', category: C, group: true, admin: true, run: async (c) => {
      const t = c.getTarget(); if (!t) return c.reply('Mention or reply to the member.');
      const g = c.db.group(c.st, c.jid); const warning = addWarning(g, t); c.db.save(c.botNum);
      if (warning.reached) {
        const { isBotAdmin } = await c.group();
        if (!isBotAdmin) return mention(c, [t], `⚠️ @${warning.key} reached ${warning.count}/${warning.limit} warnings. Make me a group admin so I can remove them.`);
        const result = await c.sock.groupParticipantsUpdate(c.jid, [t], 'remove');
        const status = result?.[0]?.status;
        if (status && String(status) !== '200') throw new Error(`WhatsApp could not remove this member (status ${status}).`);
        delete g.warns[warning.key]; c.db.save(c.botNum);
        return mention(c, [t], `🚫 @${warning.key} reached ${warning.limit} warnings and was removed.`);
      }
      await mention(c, [t], `⚠️ @${warning.key} warned (${warning.count}/${warning.limit}). ${c.text ? 'Reason: ' + c.text : ''}`);
  } },
  { name: 'warnings', category: C, group: true, run: async (c) => {
      const g = c.db.group(c.st, c.jid); const e = Object.entries(g.warns);
      const limit = g.warnLimit || DEFAULT_WARN_LIMIT;
      await c.reply(e.length ? '⚠️ *Warnings*\n\n' + e.map(([k, v]) => `• ${k}: ${v}/${limit}`).join('\n') : 'No warnings in this group.');
  } },
  { name: 'checkwarn', category: C, group: true, run: async (c) => {
      const t = c.getTarget() || c.sender; const g = c.db.group(c.st, c.jid);
      await mention(c, [t], `@${num(t)} has *${g.warns[num(t)] || 0}/${g.warnLimit || DEFAULT_WARN_LIMIT}* warnings.`);
  } },
  { name: 'resetwarn', category: C, group: true, admin: true, run: async (c) => {
      const t = c.getTarget(); const g = c.db.group(c.st, c.jid);
      if (t) delete g.warns[num(t)]; else g.warns = {};
      c.db.save(c.botNum); await c.reply('✅ Warnings reset.');
  } },
  { name: 'listrequest', category: C, ...A, run: async (c) => {
      const r = await c.sock.groupRequestParticipantsList(c.jid);
      await c.reply(r.length ? `📥 *Join requests (${r.length})*\n\n` + r.map((x) => '• ' + num(x.jid || x.phone_number || x.id)).join('\n') : 'No pending requests.');
  } },
  { name: 'acceptall', category: C, ...A, run: async (c) => {
      const r = await c.sock.groupRequestParticipantsList(c.jid); if (!r.length) return c.reply('No pending requests.');
      await c.sock.groupRequestParticipantsUpdate(c.jid, r.map((x) => x.jid), 'approve'); await c.reply(`✅ Approved ${r.length}.`);
  } },
  { name: 'rejectall', category: C, ...A, run: async (c) => {
      const r = await c.sock.groupRequestParticipantsList(c.jid); if (!r.length) return c.reply('No pending requests.');
      await c.sock.groupRequestParticipantsUpdate(c.jid, r.map((x) => x.jid), 'reject'); await c.reply(`✅ Rejected ${r.length}.`);
  } },
  { name: 'linkinfo', category: C, run: async (c) => {
      const code = (c.text.match(/chat\.whatsapp\.com\/([A-Za-z0-9]+)/) || [])[1]; if (!code) return c.reply('Give a group invite link.');
      const i = await c.sock.groupGetInviteInfo(code);
      await c.reply(`👥 *${i.subject}*\n🆔 ${i.id}\n👤 Members: ${i.size}\n📝 ${i.desc || 'No description'}`);
  } },
];
