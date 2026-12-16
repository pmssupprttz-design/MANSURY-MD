// Google Gemini client (plain REST, no SDK).
// Works with AI Studio keys ("AIza…") and the newer "AQ." keys.
//  • picks the newest available flash model automatically (old models like gemini-2.5-flash get retired)
//  • tries the Gemini API first (x-goog-api-key header), then the Agent Platform / Vertex endpoint (?key=)
//  • remembers whichever endpoint + model worked
const KEY = () => (process.env.GEMINI_API_KEY || '').trim();
const GL = () => (process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/$/, '');
const AP = () => (process.env.GEMINI_VERTEX_URL || 'https://aiplatform.googleapis.com/v1/publishers/google').replace(/\/$/, '');
const FALLBACK_TEXT = ['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.6-flash'];
const FALLBACK_IMAGE = ['gemini-3-flash-image', 'gemini-2.5-flash-image'];

const cache = { ep: null, text: null, image: null, models: null };
const enabled = () => !!KEY();

const endpoint = (ep, model) => ep === 'gl'
  ? { url: `${GL()}/models/${model}:generateContent`, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY() } }
  : { url: `${AP()}/models/${model}:generateContent?key=${encodeURIComponent(KEY())}`, headers: { 'Content-Type': 'application/json' } };

async function listModels() {
  if (cache.models) return cache.models;
  try {
    const r = await fetch(`${GL()}/models?pageSize=200`, { headers: { 'x-goog-api-key': KEY() }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    cache.models = (j.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, ''));
  } catch { cache.models = []; }
  return cache.models;
}
const ver = (n) => parseFloat((/gemini-(\d+(?:\.\d+)?)/.exec(n) || [])[1] || 0);

async function candidates(kind) {
  const env = kind === 'image' ? process.env.GEMINI_IMAGE_MODEL : process.env.GEMINI_MODEL;
  if (env) return [env];
  if (cache[kind]) return [cache[kind]];
  const all = await listModels();
  const pick = kind === 'image'
    ? all.filter((n) => /^gemini-[\d.]+-.*image/.test(n) && !/preview-\d{2}-\d{2}/.test(n))
    : all.filter((n) => /^gemini-[\d.]+-flash$/.test(n));
  pick.sort((a, b) => ver(b) - ver(a));
  return [...pick.slice(0, 3), ...(kind === 'image' ? FALLBACK_IMAGE : FALLBACK_TEXT)].filter((x, i, a) => a.indexOf(x) === i);
}

const errMsg = async (r) => { try { const j = await r.json(); return j.error?.message || JSON.stringify(j).slice(0, 200); } catch { return 'HTTP ' + r.status; } };

async function generate({ system, history = [], prompt, images = [], kind = 'text' }) {
  if (!enabled()) throw new Error('GEMINI_API_KEY is not set');
  const parts = [{ text: prompt }, ...images.map((b) => ({ inlineData: { mimeType: b.mime || 'image/jpeg', data: b.buffer.toString('base64') } }))];
  const body = {
    ...(system && kind === 'text' ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents: [...history.map((h) => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })), { role: 'user', parts }],
    generationConfig: kind === 'image' ? { responseModalities: ['TEXT', 'IMAGE'] } : { temperature: 0.7, maxOutputTokens: 1024 },
  };
  const eps = cache.ep ? [cache.ep] : ['gl', 'ap'];
  const models = await candidates(kind);
  let last = 'no response';
  for (const ep of eps) {
    for (const m of models) {
      const { url, headers } = endpoint(ep, m);
      let r;
      try { r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); }
      catch (e) { throw new Error('cannot reach Gemini (' + e.message + ')'); }
      if (r.ok) {
        cache.ep = ep; cache[kind] = m;
        const j = await r.json();
        const ps = j.candidates?.[0]?.content?.parts || [];
        const text = ps.map((p) => p.text || '').join('').trim();
        const imgs = ps.filter((p) => (p.inlineData || p.inline_data)).map((p) => { const d = p.inlineData || p.inline_data; return Buffer.from(d.data, 'base64'); });
        if (!text && !imgs.length) throw new Error(j.promptFeedback?.blockReason ? 'the request was blocked (' + j.promptFeedback.blockReason + ')' : 'Gemini returned an empty answer');
        return { text, images: imgs, model: m };
      }
      last = `${r.status} ${await errMsg(r)}`;
      if (r.status === 404) continue;                  // model retired / not available → next model
      if (r.status === 401 || r.status === 403) break; // key not accepted here → try the other endpoint
      if (r.status === 429) throw new Error('Gemini rate limit reached — try again in a minute.');
      if (r.status === 400 && /api key/i.test(last)) throw new Error('the Gemini API key was rejected — check GEMINI_API_KEY.');
      throw new Error('Gemini error: ' + last);
    }
  }
  throw new Error('Gemini did not accept the request (' + last + ')');
}

module.exports = {
  enabled,
  text: (system, history, prompt, images) => generate({ system, history, prompt, images }).then((r) => r.text),
  image: async (prompt) => { const r = await generate({ prompt, kind: 'image' }); if (!r.images[0]) throw new Error('Gemini returned no image' + (r.text ? ': ' + r.text.slice(0, 120) : '')); return r.images[0]; },
  _reset: () => { cache.ep = cache.text = cache.image = cache.models = null; },
};
