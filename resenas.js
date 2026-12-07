// Reseñas en Google: el local carga su link para que los clientes dejen una reseña (Ajustes → Mi catálogo).
// Google no permite pedirles reseñas solo a los clientes conformes ni dar algo a cambio: se le pide a todos por igual.
// Acepta el link del botón "Pedir reseñas" del Perfil de Negocio (g.page/r/…/review), uno de
// search.google.com/local/writereview?placeid=… o el Place ID solo (ChIJ…).
export function revLink(v) {
  v = String(v || '').trim(); if (!v) return '';
  if (/^ChIJ[\w-]{10,}$/.test(v)) return 'https://search.google.com/local/writereview?placeid=' + v;
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  try {
    const u = new URL(v), h = u.hostname.toLowerCase().replace(/^www\./, '');
    if (u.protocol === 'https:' && (/^(g\.page|search\.google\.com|maps\.google\.com|maps\.app\.goo\.gl|g\.co|goo\.gl|business\.google\.com)$/.test(h) || /^google\.[a-z.]{2,8}$/.test(h))) return u.href.slice(0, 300);
  } catch (e) { /* no es un link */ }
  return '';
}
export const REV_TXT = '⭐ ¿Cómo te atendimos? Contanos tu experiencia en Google';
