// Videos de las historias del catálogo, guardados en Cloudflare R2 (binding MEDIA, bucket pekeron-media).
// Claves: h/{sid}/{id}.{mp4|webm|jpg}  (el video y su portada).
// - POST /media/subir?sid=…   cuerpo = el archivo (video/mp4, video/webm o image/jpeg). Solo un administrador de la tienda.
// - GET  /media/h/…           lo sirve (con Range, para que el video se pueda adelantar y ande en iPhone).
// - POST /media/borrar        { sid, url }  borra un archivo de esa tienda.
// - limpiar(env)              todos los días: borra lo que tiene más de 8 días (la historia dura 24 h y se guarda 7 para republicar).

export const MAX_VIDEO = 15 * 1024 * 1024, MAX_IMG = 400 * 1024, MAX_POR_TIENDA = 40, VIDA = 8 * 24 * 3600 * 1000;
const TIPOS = { 'video/mp4': 'mp4', 'video/webm': 'webm', 'image/jpeg': 'jpg' };
const sidOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s);
export const claveOk = (k) => typeof k === 'string' && /^h\/[A-Za-z0-9_-]{1,64}\/[a-z0-9]{6,40}\.(mp4|webm|jpg)$/.test(k);

// "bytes=0-1023" → { offset, length } dentro de un archivo de `size` bytes (o null si no se puede).
export function rango(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(h || '').trim()); if (!m || (!m[1] && !m[2])) return null;
  let a, b;
  if (!m[1]) { const n = Math.min(+m[2], size); a = size - n; b = size - 1; } else { a = +m[1]; b = m[2] ? Math.min(+m[2], size - 1) : size - 1; }
  if (!(a >= 0) || a > b || a >= size) return null;
  return { offset: a, length: b - a + 1 };
}

export async function ruta(req, env, path, h) {
  const url = new URL(req.url);
  if ((req.method === 'GET' || req.method === 'HEAD') && path.startsWith('/media/h/')) return servir(req, env, path.slice(7));
  if (req.method !== 'POST') return h.err(req, env, 'Método no permitido.', 405);
  if (!env.MEDIA) return h.err(req, env, 'Los videos todavía no están activados en el servidor.', 503);
  if (path === '/media/subir') return subir(req, env, url, h);
  if (path === '/media/borrar') return borrar(req, env, h);
  return h.err(req, env, 'No encontrado.', 404);
}

async function subir(req, env, url, h) {
  const sid = url.searchParams.get('sid') || '';
  if (!sidOk(sid)) return h.err(req, env, 'Falta la tienda.', 400);
  const tipo = String(req.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase(), ext = TIPOS[tipo];
  if (!ext) return h.err(req, env, 'Ese formato no se puede subir.', 415);
  const max = ext === 'jpg' ? MAX_IMG : MAX_VIDEO, largo = +(req.headers.get('Content-Length') || 0);
  if (largo > max) return h.err(req, env, 'El archivo es muy pesado.', 413);
  if (!await h.esAdmin(env, h.tokenDe(req), sid)) return h.err(req, env, 'Solo un administrador de la tienda puede subir videos.', 403);
  const lista = await env.MEDIA.list({ prefix: 'h/' + sid + '/', limit: 1000 });
  if ((lista.objects || []).filter((o) => !/\.jpg$/.test(o.key)).length >= MAX_POR_TIENDA && ext !== 'jpg') return h.err(req, env, 'Llegaste al máximo de videos guardados. Borrá alguno de tus historias.', 429);
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return h.err(req, env, 'El archivo llegó vacío.', 400);
  if (buf.byteLength > max) return h.err(req, env, 'El archivo es muy pesado.', 413);
  const key = 'h/' + sid + '/' + Date.now().toString(36) + h.azar(4) + '.' + ext;
  await env.MEDIA.put(key, buf, { httpMetadata: { contentType: tipo, cacheControl: 'public, max-age=604800, immutable' }, customMetadata: { sid, at: String(Date.now()) } });
  return h.json(req, env, { ok: true, key, url: url.origin + '/media/' + key, bytes: buf.byteLength });
}

async function borrar(req, env, h) {
  const b = await req.json().catch(() => ({})), sid = b.sid || '';
  let key = String(b.key || ''); if (!key && b.url) { const i = String(b.url).indexOf('/media/'); if (i >= 0) key = String(b.url).slice(i + 7); }
  if (!sidOk(sid) || !claveOk(key) || key.split('/')[1] !== sid) return h.err(req, env, 'Archivo no válido.', 400);
  if (!await h.esAdmin(env, h.tokenDe(req), sid)) return h.err(req, env, 'Sin permiso.', 403);
  await env.MEDIA.delete(key);
  return h.json(req, env, { ok: true });
}

async function servir(req, env, key) {
  const hd = { 'Access-Control-Allow-Origin': '*', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff' };
  if (!env.MEDIA || !claveOk(key)) return new Response('No encontrado', { status: 404, headers: hd });
  const head = await env.MEDIA.head(key);
  if (!head) return new Response('No encontrado', { status: 404, headers: hd });
  const size = head.size, tipo = (head.httpMetadata && head.httpMetadata.contentType) || 'application/octet-stream';
  hd['Content-Type'] = tipo; hd.ETag = head.httpEtag;
  if (req.method === 'HEAD') return new Response(null, { status: 200, headers: { ...hd, 'Content-Length': String(size) } });
  const rg = req.headers.get('Range');
  if (rg) {
    const r = rango(rg, size);
    if (!r) return new Response(null, { status: 416, headers: { ...hd, 'Content-Range': 'bytes */' + size } });
    const o = await env.MEDIA.get(key, { range: r }); if (!o) return new Response('No encontrado', { status: 404, headers: hd });
    return new Response(o.body, { status: 206, headers: { ...hd, 'Content-Length': String(r.length), 'Content-Range': 'bytes ' + r.offset + '-' + (r.offset + r.length - 1) + '/' + size } });
  }
  const o = await env.MEDIA.get(key); if (!o) return new Response('No encontrado', { status: 404, headers: hd });
  return new Response(o.body, { status: 200, headers: { ...hd, 'Content-Length': String(size) } });
}

// Borra lo que tiene más de 8 días. Devuelve cuántos borró.
export async function limpiar(env, now) {
  if (!env.MEDIA) return 0;
  now = now || Date.now(); let cur, n = 0;
  for (let i = 0; i < 50; i++) {
    const l = await env.MEDIA.list({ prefix: 'h/', limit: 1000, cursor: cur, include: ['customMetadata'] });
    const viejos = (l.objects || []).filter((o) => { const at = +((o.customMetadata && o.customMetadata.at) || 0) || (o.uploaded ? new Date(o.uploaded).getTime() : now); return now - at > VIDA; }).map((o) => o.key);
    if (viejos.length) { await env.MEDIA.delete(viejos); n += viejos.length; }
    if (!l.truncated) break; cur = l.cursor;
  }
  return n;
}
