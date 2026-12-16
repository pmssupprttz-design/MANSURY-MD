const { fetchJson } = require('../util');
const gemini = require('../gemini');
const BASE = () => (process.env.AI_API_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
const KEY = () => process.env.AI_API_KEY;
const DEFAULT_SYS = 'You are MANSURY-MD, a helpful WhatsApp assistant. Keep answers concise. Reply in the language the user writes in.';

// provider: AI_PROVIDER=gemini|openai, otherwise Gemini if GEMINI_API_KEY is set, else OpenAI-compatible
const provider = () => {
  const p = (process.env.AI_PROVIDER || '').toLowerCase();
  if (p === 'gemini' && gemini.enabled()) return 'gemini';
  if (p === 'openai' && KEY()) return 'openai';
  return gemini.enabled() ? 'gemini' : KEY() ? 'openai' : null;
};
const hasAI = () => !!provider();
const NOT_SET = '🤖 AI is not configured.\nAdd *GEMINI_API_KEY* (Google Gemini) or *AI_API_KEY* (OpenAI-compatible) to the .env file / panel variables.';

async function openaiChat(prompt, model, system, history) {
  const r = await fetchJson(BASE() + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY() },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system || DEFAULT_SYS }, ...history, { role: 'user', content: prompt }] }),
  });
  return r.choices?.[0]?.message?.content?.trim();
}
async function chat(prompt, { system, history = [], images = [], model, force } = {}) {
  const p = force || provider();
  if (p === 'gemini') return gemini.text(system || DEFAULT_SYS, history, prompt, images);
  if (p === 'openai') return openaiChat(prompt, model || process.env.AI_MODEL || 'gpt-4o-mini', system, history);
  throw new Error('AI is not configured');
}
const qText = (c) => c.text || c.quoted?.message?.conversation || c.quoted?.message?.extendedTextMessage?.text;

// images the user attached / replied to (Gemini can look at them)
async function imagesOf(c) {
  try { const md = await c.getMedia(); if (md?.type === 'imageMessage') return [{ buffer: md.buffer, mime: md.mimetype }]; } catch {}
  return [];
}

const ai = (name, envModel, def, force) => ({
  name, category: 'AI',
  run: async (c) => {
    if (!(force ? (force === 'gemini' ? gemini.enabled() : !!KEY()) : hasAI())) return c.reply(NOT_SET);
    const imgs = (force || provider()) === 'gemini' ? await imagesOf(c) : [];
    const q = qText(c) || (imgs.length ? 'Describe this image and answer any question it contains.' : '');
    if (!q) return c.reply(`Usage: *${c.prefix}${name} <question>*${gemini.enabled() ? '\n(reply to a photo to ask about it)' : ''}`);
    await c.reply(await chat(q, { system: c.st.persona || undefined, images: imgs, model: process.env[envModel] || process.env.AI_MODEL || def, force }));
  },
});

const imageCmd = (name, env, def) => ({ name, category: 'AI', run: async (c) => {
  if (!c.text) return c.reply(`Usage: *${c.prefix}${name} a lion wearing a suit*`);
  const p = provider(); if (!p) return c.reply(NOT_SET);
  if (p === 'gemini') {
    await c.sock.sendMessage(c.jid, { image: await gemini.image(c.text), caption: c.text }, { quoted: c.msg });
  } else {
    const r = await fetchJson(BASE() + '/images/generations', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + KEY() },
      body: JSON.stringify({ model: process.env[env] || def, prompt: c.text, n: 1, size: '1024x1024' }) });
    const d = r.data?.[0]; if (!d) throw new Error('no image returned');
    await c.sock.sendMessage(c.jid, { image: d.b64_json ? Buffer.from(d.b64_json, 'base64') : { url: d.url }, caption: c.text }, { quoted: c.msg });
  }
} });

module.exports = [
  ai('ai', 'AI_MODEL', 'gpt-4o-mini'), ai('gpt', 'AI_MODEL_GPT', 'gpt-4o-mini'),
  ai('gemini', 'GEMINI_MODEL', '', 'gemini'),
  ai('qwen', 'AI_MODEL_QWEN', 'qwen-plus'), ai('allam', 'AI_MODEL_ALLAM', 'allam-2-7b'),
  imageCmd('imagine', 'AI_IMAGE_MODEL', 'dall-e-3'), imageCmd('dalle', 'AI_IMAGE_MODEL', 'dall-e-3'),
  imageCmd('flux', 'AI_FLUX_MODEL', 'flux-schnell'), imageCmd('diffusion', 'AI_DIFFUSION_MODEL', 'stable-diffusion-xl'),
  { name: 'persona', category: 'AI', owner: true, run: async (c) => {
      if (c.args[0] === 'reset') { c.st.persona = ''; c.db.save(c.botNum); return c.reply('✅ Persona reset.'); }
      if (!c.text) return c.reply(`Usage: *${c.prefix}persona You are a friendly pharmacy assistant…* | *${c.prefix}persona reset*\nNow: ${c.st.persona || 'default'}`);
      c.st.persona = c.text; c.db.save(c.botNum); await c.reply('✅ Persona saved — used by .ai .gpt .gemini .qwen .allam');
  } },
  { name: 'aistatus', category: 'AI', owner: true, run: async (c) => {
      const p = provider(); if (!p) return c.reply(NOT_SET);
      try { const t0 = Date.now(); const a = await chat('Reply with the single word: OK'); await c.reply(`🤖 *AI check*\nProvider: *${p}*\nAnswer: ${a}\nTime: ${Date.now() - t0} ms`); }
      catch (e) { await c.reply(`🤖 Provider: *${p}*\n❌ ${e.message}`); }
  } },
];
module.exports.chat = (q) => (provider() ? chat(q) : null);
module.exports.chatWith = (system, history, q) => (provider() ? chat(q, { system, history }) : null);
module.exports.hasAI = hasAI;
