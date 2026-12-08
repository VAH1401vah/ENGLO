// ================================================================
//  الإعدادات — بعد إنشاء مشروع Supabase الصقي الرابط والمفتاح هنا
//  (Supabase → Project Settings → API)
//  إذا بقيت فارغة تعمل المنصة بـ "الوضع التجريبي" على الجهاز فقط.
// ================================================================
export const CONFIG = {
  SUPABASE_URL: 'https://wxjewmjdpxfonfscnrgp.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_SAshFylKpF0AvJwZIbGI4A_lYgproOr',   // مفتاح عام (آمن)
  APP_NAME: 'ENGLO',
  SLOGAN: 'Learn & Glow',
  // المنهج: لكل مرحلة كتابها وعدد وحداتها (عدّلي الأسماء أو العدد هنا)
  CURRICULUM: [
    { grade: 'الأول المتوسط', book: 'Super Goal 1', units: 8, color: '#1B2A6B' },
    { grade: 'الثاني المتوسط', book: 'Super Goal 2', units: 8, color: '#2F5FB3' },
    { grade: 'الثالث المتوسط', book: 'Super Goal 3', units: 8, color: '#4A90E2' },
    { grade: 'فصول التربية الفكرية', book: 'My English', units: 8, color: '#5B6B8C' },
  ],
  PASS_RATIO: 0.7,   // نسبة اجتياز تحدي الوحدة لفتح المحطة التالية
  // نطاق وهمي لحسابات الطالبات (لا يُرسل له بريد)
  STUDENT_EMAIL_DOMAIN: 'ew-student.com',
};
