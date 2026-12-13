// أدوات الواجهة المشتركة
import { db } from './db.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const fmtDate = (iso, withTime = false) => {
  if (!iso) return ''; const d = new Date(iso);
  return d.toLocaleDateString('ar-SA-u-ca-gregory', { day: 'numeric', month: 'short', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}) });
};
export const weekStart = () => { // الأسبوع يبدأ الأحد 00:00 بتوقيت الرياض (مهما كان توقيت الجهاز)
  const k = new Date(Date.now() + 3 * 3600e3); k.setUTCHours(0, 0, 0, 0); k.setUTCDate(k.getUTCDate() - k.getUTCDay());
  return new Date(k.getTime() - 3 * 3600e3).toISOString();
};

export const dayStart = () => { // بداية اليوم 00:00 بتوقيت الرياض
  const k = new Date(Date.now() + 3 * 3600e3); k.setUTCHours(0, 0, 0, 0); return new Date(k.getTime() - 3 * 3600e3).toISOString();
};

export function toast(msg, type = '') {
  const t = $('#toast'); t.textContent = msg; t.className = 'show ' + type;
  clearTimeout(t._h); t._h = setTimeout(() => { t.className = ''; }, 2800);
}

export function modal(html, { wide = false, onClose } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog"><button class="modal-x" aria-label="إغلاق">✕</button>${html}</div>`;
  document.body.appendChild(wrap);
  const esc_ = e => { if (e.key === 'Escape' && wrap === [...document.querySelectorAll('.modal-wrap')].pop()) close(); };
  const close = () => { if (!wrap.isConnected) return; wrap.remove(); document.removeEventListener('keydown', esc_); onClose && onClose(); };
  document.addEventListener('keydown', esc_);
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); });
  $('.modal-x', wrap).onclick = close;
  return { el: $('.modal', wrap), close };
}

export function confirmBox(msg, okText = 'تأكيد') {
  return new Promise(res => {
    const m = modal(`<p class="confirm-msg">${esc(msg)}</p><div class="row end"><button class="btn ghost" data-no>إلغاء</button><button class="btn danger" data-yes>${esc(okText)}</button></div>`,
      { onClose: () => res(false) });
    $('[data-no]', m.el).onclick = () => { m.close(); };
    $('[data-yes]', m.el).onclick = () => { res(true); m.el.parentElement.remove(); };
  });
}

export function promptBox(title, { value = '', placeholder = '', type = 'text', okText = 'حفظ' } = {}) {
  return new Promise(res => {
    const m = modal(`<h3>${esc(title)}</h3><input class="input" type="${type}" value="${esc(value)}" placeholder="${esc(placeholder)}"><div class="row end"><button class="btn" data-ok>${esc(okText)}</button></div>`,
      { onClose: () => res(null) });
    const inp = $('input', m.el); inp.focus();
    const done = () => { const v = inp.value.trim(); m.el.parentElement.remove(); res(v); };
    $('[data-ok]', m.el).onclick = done; inp.onkeydown = e => { if (e.key === 'Enter') done(); };
  });
}

export const spinner = () => `<div class="loading"><div class="spin"></div></div>`;
export const empty = (icon, text) => `<div class="empty"><div class="empty-ic">${icon}</div><p>${esc(text)}</p></div>`;

// تحميل الصوت والصور من التخزين بعد العرض: <audio data-path> و <img data-path>
export async function hydrateMedia(root) {
  for (const el of $$('[data-path]', root)) {
    if (el.dataset.loaded) continue; el.dataset.loaded = '1';
    db.mediaUrl(el.dataset.path).then(u => { if (u) el.src = u; });
  }
}

// تصغير الصور قبل الرفع (أخف وأسرع)
export function compressImage(file, max = 1280, quality = 0.82) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => b ? res(b) : rej(new Error('تعذّر قراءة الصورة')), 'image/jpeg', quality);
    };
    img.onerror = () => rej(new Error('الملف ليس صورة'));
    img.src = url;
  });
}

export function downloadText(filename, text, mime = 'text/csv;charset=utf-8') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: mime }));
  a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function loadScript(src) {
  return new Promise((res, rej) => {
    if ($(`script[src="${src}"]`)) return res();
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('تعذّر التحميل')); document.head.appendChild(s);
  });
}
