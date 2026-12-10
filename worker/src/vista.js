// Vista previa al compartir por WhatsApp (y redes): link corto del servidor con la foto, el nombre y el precio.
// El catálogo se arma con JavaScript, así que WhatsApp no ve sus productos; este link le da a WhatsApp los datos
// (etiquetas Open Graph) y a la persona la lleva directo al producto o a los modelos de un talle en el catálogo.
//   GET /v?s={sid}&d={id de stock}&p={clave del producto}[&o={origen}]   → un producto
//   GET /v?s={sid}&z={talle}[&o={origen}]                                → todos los modelos con stock en ese talle
//   GET /v/img?s=&d=&p=   → la foto del producto (grande si tiene, si no la miniatura)
import { aGet, aQuery } from './admin.js';
import { fotoId } from '../../fotos.js';

const sidOk = (s) => /^[A-Za-z0-9_-]{1,64}$/.test(String(s || ''));
const idOk = (s) => /^[A-Za-z0-9_-]{1,80}$/.test(String(s || ''));
const key = (s) => String(s || '').trim().toLowerCase();
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pesos = (n) => '$' + Math.round(n).toLocaleString('es-AR');
// A dónde lleva el link: pekeronapp.com o la versión de prueba (nunca a otro sitio).
const ORIG = ['https://pekeronapp.com', 'https://www.pekeronapp.com'];
function origen(o) {
  o = String(o || '');
  if (ORIG.includes(o) || /^https:\/\/([a-z0-9-]+\.)?pekeron-pruebas\.pages\.dev$/.test(o) || /^http:\/\/localhost(:\d+)?$/.test(o)) return o;
  return ORIG[0];
}
function talleOk(z) { z = String(z || '').trim(); return z && z.length <= 12 && /^[0-9A-Za-zÁÉÍÓÚÑáéíóúñ.,/ -]+$/.test(z) ? z : ''; }
function catUrl(o, info, sid, extra) {
  const q = Object.entries(extra).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');
  return o + (info.slug ? '/' + encodeURIComponent(info.slug) + '?' : '/catalogo.html?t=' + encodeURIComponent(sid) + '&') + q;
}
function pagina({ titulo, desc, img, url, tienda }) {
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<title>' + esc(titulo) + '</title>' +
    '<meta property="og:type" content="product"><meta property="og:site_name" content="' + esc(tienda) + '">' +
    '<meta property="og:title" content="' + esc(titulo) + '"><meta property="og:description" content="' + esc(desc) + '">' +
    (img ? '<meta property="og:image" content="' + esc(img) + '"><meta name="twitter:card" content="summary_large_image">' : '') +
    '<meta property="og:url" content="' + esc(url) + '"><meta http-equiv="refresh" content="0;url=' + esc(url) + '">' +
    '<script>location.replace(' + JSON.stringify(url).replace(/</g, '\\u003c') + ')</script></head>' +
    '<body style="font-family:system-ui,sans-serif;text-align:center;padding:60px 20px"><p>Abriendo el catálogo…</p><p><a href="' + esc(url) + '">Tocá acá si no se abre</a></p></body></html>';
}
const html = (h) => new Response(h, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=300' } });

// Los documentos de stock de un modelo (todos sus talles), a partir de uno de ellos.
async function modelo(env, sid, d) {
  const x = await aGet(env, 'stores/' + sid + '/stock/' + d);
  if (!x) return null;
  let docs = [{ id: d, x }];
  if (!x.w && (x.s || x.n)) {
    const campo = x.s ? 's' : 'n', val = x.s || x.n;
    docs = (await aQuery(env, 'stores/' + sid, 'stock', [[campo, val]]).catch(() => [])) || docs;
    if (!docs.length) docs = [{ id: d, x }];
  }
  return { x, docs };
}

export async function vista(env, url) {
  const sid = url.searchParams.get('s') || '', o = origen(url.searchParams.get('o')), yo = url.origin;
  if (!sidOk(sid)) return new Response('Link inválido', { status: 400 });
  const info = (await aGet(env, 'stores/' + sid + '/public/info').catch(() => null)) || {};
  const tienda = String(info.name || 'Catálogo').slice(0, 60);
  const z = talleOk(url.searchParams.get('z'));
  if (z) {
    // Modelos con stock en ese talle (visibles y con precio).
    const c = String(url.searchParams.get('c') || '').slice(0, 40);
    const l = (await aQuery(env, 'stores/' + sid, 'stock', [['z', z]]).catch(() => [])).filter((r) => (r.x.q || 0) > 0 && !r.x.oh && (r.x.pn || r.x.pm) && (!c || r.x.cat === c));
    const vistos = {}, mods = []; l.forEach((r) => { const k = key(r.x.s || r.x.n); if (!vistos[k]) { vistos[k] = 1; mods.push(r); } });
    const conFoto = mods.find((r) => r.x.img);
    const n = mods.length, nombres = mods.slice(0, 4).map((r) => r.x.n).join(', ');
    return html(pagina({
      titulo: n ? 'Talle ' + z + (c ? ' · ' + c : '') + ' · ' + n + ' modelo' + (n === 1 ? '' : 's') + ' disponible' + (n === 1 ? '' : 's') : 'Talle ' + z + ' · ' + tienda,
      desc: (n ? nombres + (n > 4 ? ' y más' : '') + '. ' : '') + 'Mirá todos los modelos en talle ' + z + ' en ' + tienda + '.',
      img: conFoto ? yo + '/v/img?s=' + encodeURIComponent(sid) + '&d=' + encodeURIComponent(conFoto.id) + '&p=' + encodeURIComponent(key(conFoto.x.s || conFoto.x.n)) : (/^data:image\//.test(String(info.logo || '')) ? yo + '/mail/logo?s=' + encodeURIComponent(sid) : ''),
      url: catUrl(o, info, sid, c ? { talle: z, cat: c } : { talle: z }), tienda
    }));
  }
  const d = url.searchParams.get('d') || '', p = String(url.searchParams.get('p') || '').slice(0, 300);
  const destino = catUrl(o, info, sid, p ? { p } : {});
  if (!idOk(d)) return html(pagina({ titulo: tienda, desc: 'Mirá el catálogo y pedí por WhatsApp.', img: '', url: destino, tienda }));
  const m = await modelo(env, sid, d).catch(() => null);
  if (!m || m.x.oh) return html(pagina({ titulo: tienda, desc: 'Mirá el catálogo y pedí por WhatsApp.', img: '', url: destino, tienda }));
  const x = m.x, pn = m.docs.reduce((a, r) => a || r.x.pn || 0, 0) || x.pn || x.p || 0, pa = m.docs.reduce((a, r) => a || r.x.pa || 0, 0);
  const tz = m.docs.filter((r) => r.x.z && (r.x.q || 0) > 0).map((r) => String(r.x.z));
  tz.sort((a, b) => (parseFloat(a) - parseFloat(b)) || a.localeCompare(b));
  const precio = pn ? pesos(pn) + (x.w ? ' el kilo' : '') + (pa > pn ? ' (antes ' + pesos(pa) + ')' : '') : 'Consultá el precio';
  const talles = tz.length ? ' · Talles ' + (tz.length > 6 ? tz[0] + ' al ' + tz[tz.length - 1] : tz.join(', ')) : '';
  const img = m.docs.some((r) => r.x.img || r.x.hd) ? yo + '/v/img?s=' + encodeURIComponent(sid) + '&d=' + encodeURIComponent(d) + '&p=' + encodeURIComponent(p || key(x.s || x.n)) : '';
  return html(pagina({ titulo: String(x.n || tienda).slice(0, 90), desc: precio + talles + ' · ' + tienda, img, url: destino, tienda }));
}

const DATA = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/=]+)$/;
function bytes(m) { const bin = atob(m[2]), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
export async function vistaImg(env, url) {
  const sid = url.searchParams.get('s') || '', d = url.searchParams.get('d') || '', p = String(url.searchParams.get('p') || '').slice(0, 300);
  if (!sidOk(sid) || !idOk(d)) return new Response('no', { status: 400 });
  const x = await aGet(env, 'stores/' + sid + '/stock/' + d).catch(() => null);
  if (!x || x.oh) return new Response('no', { status: 404 });
  // WhatsApp muestra bien fotos livianas: primero la del producto (640 px, ~100 KB); si no tiene, la grande (public/foto_{clave}).
  const k = p || key(x.s || x.n);
  let f = DATA.test(String(x.img || '')) ? x.img : '';
  if (!f) for (const id of [fotoId(k), fotoId(d)]) { const h = await aGet(env, 'stores/' + sid + '/public/' + id).catch(() => null); if (h && DATA.test(String(h.f || ''))) { f = h.f; break; } }
  const m = DATA.exec(f);
  if (!m) return new Response('no', { status: 404 });
  return new Response(bytes(m), { headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=86400' } });
}
