// دالة الذكاء الاصطناعي: تستقبل ملف ورقة عمل (PDF/صورة) أو نصاً، وترجع كلمات وألغازاً وأسئلة
// المفتاح السري يوضع في Netlify → Project configuration → Environment variables باسم ANTHROPIC_API_KEY
import { CONFIG } from '../../js/config.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

const PROMPT = (level, wants) => `You are an expert EFL teacher in Saudi Arabia creating materials for girls' intermediate school (${level || 'middle school'}).
Read the attached worksheet / exam / text carefully and extract its English learning content.
Return ONLY valid JSON (no markdown, no commentary) with exactly this shape:
{
  "title": "short English title — Arabic title",
  "unit": "unit or lesson name if found, else empty",
  "words": [ { "en": "word", "ar": "Arabic meaning", "sentence": "A short simple sentence that contains the exact word.", "category": "One-word English category to group words (e.g. Fruits, Jobs, Verbs)" } ],
  "riddles": [ { "clue": "A fun short English riddle whose answer is one of the words (start with 'I ...' or 'What ...')", "answer": "word", "hint": "تلميح قصير بالعربي" } ],
  "questions": [ { "q": "A multiple-choice question based on the content (grammar, vocabulary or reading)", "options": ["correct answer", "wrong 1", "wrong 2", "wrong 3"], "answer": "correct answer" } ]
}
Rules:
- 8 to 30 words from the material; keep the exact spelling; sentences must contain the exact word form.
- Give every word a category; use 2–5 categories total so classification games work.
- ${wants.includes('riddles') ? '6 to 12 riddles.' : 'riddles: [] (empty).'}
- ${wants.includes('questions') ? '8 to 15 questions; keep the original exam questions if present, and add similar ones.' : 'questions: [] (empty).'}
- Level-appropriate, kind, culturally appropriate for Saudi girls' schools.`;

export default async (request) => {
  if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
  const key = Netlify.env.get('ANTHROPIC_API_KEY');
  if (!key) return json({ error: 'لم يُضف مفتاح الذكاء الاصطناعي بعد (ANTHROPIC_API_KEY في إعدادات Netlify)' }, 500);
  if (!CONFIG.SUPABASE_URL) return json({ error: 'اربطي قاعدة البيانات أولاً' }, 400);

  // التحقق أن الطلب من معلمة أو مديرة مسجّلة
  const token = (request.headers.get('Authorization') || '').replace('Bearer ', '');
  const hdr = { apikey: CONFIG.SUPABASE_ANON_KEY, Authorization: 'Bearer ' + token };
  const u = await fetch(CONFIG.SUPABASE_URL + '/auth/v1/user', { headers: hdr });
  if (!u.ok) return json({ error: 'سجّلي الدخول مرة أخرى' }, 401);
  const user = await u.json();
  const pr = await fetch(`${CONFIG.SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=role`, { headers: hdr });
  const role = (await pr.json())?.[0]?.role;
  if (role !== 'teacher' && role !== 'admin') return json({ error: 'هذه الخاصية للمعلمات فقط' }, 403);

  let body; try { body = await request.json(); } catch { return json({ error: 'طلب غير صالح' }, 400); }
  const { file, text = '', level = '', wants = ['riddles', 'questions'] } = body;
  const content = [];
  if (file?.data) {
    if (file.type === 'application/pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } });
    else if (/^image\/(png|jpeg|gif|webp)$/.test(file.type)) content.push({ type: 'image', source: { type: 'base64', media_type: file.type, data: file.data } });
    else return json({ error: 'نوع الملف غير مدعوم — استخدمي PDF أو صورة' }, 400);
  }
  if (text) content.push({ type: 'text', text: 'Material:\n' + String(text).slice(0, 30000) });
  if (!content.length) return json({ error: 'ارفعي ملفاً أو الصقي نصاً' }, 400);
  content.push({ type: 'text', text: PROMPT(level, wants) });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Netlify.env.get('AI_MODEL') || 'claude-sonnet-5-5', max_tokens: 8000, stream: true, messages: [{ role: 'user', content }] }),
  });
  if (!r.ok) {
    const t = await r.text();
    const msg = /credit|billing/i.test(t) ? 'رصيد الذكاء الاصطناعي انتهى — أضيفي رصيداً في console.anthropic.com'
      : /api.key|authentication/i.test(t) ? 'مفتاح الذكاء الاصطناعي غير صحيح' : 'خطأ من خدمة الذكاء الاصطناعي: ' + t.slice(0, 200);
    return json({ error: msg }, 502);
  }
  return new Response(r.body, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache' } });
};

export const config = { path: '/api/ai' };
