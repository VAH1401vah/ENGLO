// دالة الذكاء الاصطناعي: تستقبل ملف (PDF/صورة) أو نصاً، وترجع محتوى وحدة (كلمات/ألغاز/أسئلة) أو نموذج اختبار كامل
// المفتاح السري يوضع في Netlify → Project configuration → Environment variables باسم ANTHROPIC_API_KEY
import { CONFIG } from '../../js/config.js';

const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

const COMMON = (level) => `You are an expert EFL teacher in Saudi Arabia creating materials for girls' intermediate school (${level || 'middle school'}).
Read the attached material carefully (it may be a worksheet, a vocabulary page, a quiz, a textbook page or a full exam).
Level-appropriate, kind, culturally appropriate for Saudi girls' schools. Keep exact English spelling from the material.
Return ONLY valid JSON (no markdown fences, no commentary).`;

const WORD = `{ "en": "word or short phrase", "ar": "Arabic meaning", "sentence": "A short simple sentence that contains the exact word.", "category": "Short English category (e.g. Family, Verbs, Places)" }`;
const MCQ = `{ "q": "question", "options": ["correct answer", "wrong 1", "wrong 2", "wrong 3"], "answer": "correct answer", "skill": "grammar | vocabulary | spelling" }`;

// وضع «محتوى وحدة»: كلمات + ألغاز + أسئلة لكل قسم من الوحدة
const UNIT_PROMPT = (level, wants) => `${COMMON(level)}
JSON shape:
{
  "title": "short English title — Arabic title",
  "unit": "lesson name if found (e.g. Lesson 1-2), else empty",
  "words": [ ${WORD} ],
  "riddles": [ { "clue": "A fun short English riddle whose answer is one of the words (start with 'I ...' or 'What ...')", "answer": "word", "hint": "تلميح قصير بالعربي" } ],
  "questions": [ ${MCQ} ]
}
Rules:
- Extract ALL vocabulary in the material (8 to 60 words); sentences must contain the exact word form.
- Give every word a category; use 2–6 categories total so classification games work; each category needs at least 2 words.
- ${wants.includes('riddles') ? '6 to 15 riddles.' : 'riddles: [] (empty).'}
- ${wants.includes('questions') ? '15 to 40 questions. Keep every original exam/worksheet question you find (convert fill-in, circle, choose, match, odd-word, opposite and correct-the-mistake tasks into 4-option multiple choice), solve them correctly, then add similar ones. "answer" must be exactly one of "options".' : 'questions: [] (empty).'}`;

// وضع «نموذج اختبار»: نفس شكل نماذج الاختبارات النهائية والمركزية
const EXAM_PROMPT = (level) => `${COMMON(level)}
This is a full exam model. Convert ALL of it into an interactive exam. JSON shape:
{
  "title": "Short English title describing the reading passage or exam (e.g. Jana's Friend)",
  "reading": [ { "passage": "the full reading passage, copied exactly", "questions": [ { "q": "question", "options": ["correct", "wrong", "..."], "answer": "correct" } ] } ],
  "questions": [ ${MCQ} ],
  "writing": [ "the composition / writing task, copied exactly (include word bank or guide questions)" ],
  "words": [ ${WORD} ]
}
Rules:
- Include EVERY question in the exam. Solve each one correctly yourself (many models have no answer key). "answer" must be exactly one of "options".
- Reading: True/False items become options ["True","False"]; WH questions become 4-option multiple choice; keep the passage text exactly.
- skill: "grammar" (verb to be, pronouns, possessives, prepositions, articles, question words, plurals, word order, correct-the-mistake, make negative/question...),
  "vocabulary" (meanings, odd word, classify, opposites, fill in with words, matching expressions, correct spelling choice of a whole word),
  "spelling" (missing letters / orthography — put the sentence or word with ___ in "q" and the letters as options).
- Matching / classify / write-under-picture tasks: turn each item into its own multiple-choice question, and add the words to "words" (category "Picture words" for picture tasks).
- If the PDF contains several different exam models, use ONLY the first complete model.`;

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
  const { file, text = '', level = '', wants = ['riddles', 'questions'], mode = 'unit' } = body;
  const content = [];
  if (file?.data) {
    if (file.type === 'application/pdf') content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.data } });
    else if (/^image\/(png|jpeg|gif|webp)$/.test(file.type)) content.push({ type: 'image', source: { type: 'base64', media_type: file.type, data: file.data } });
    else return json({ error: 'نوع الملف غير مدعوم — استخدمي PDF أو صورة' }, 400);
  }
  if (text) content.push({ type: 'text', text: 'Material:\n' + String(text).slice(0, 30000) });
  if (!content.length) return json({ error: 'ارفعي ملفاً أو الصقي نصاً' }, 400);
  content.push({ type: 'text', text: mode === 'exam' ? EXAM_PROMPT(level) : UNIT_PROMPT(level, wants) });

  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: Netlify.env.get('AI_MODEL') || 'claude-sonnet-5-5', max_tokens: 16000, stream: true, messages: [{ role: 'user', content }] }),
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
