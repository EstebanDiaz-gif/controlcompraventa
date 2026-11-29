// El cliente suma su compra escaneando el QR que muestra la caja (o que sale en el ticket).
// La caja crea stores/{sid}/rq/{código} = { t: total, it: [nombres], at, ex (vence), by } al cobrar.
// El celular del cliente abre cliente.html?s=&c= → GET /cli/rq (datos para mostrar) → POST /cli/reclamar con sus datos.
// Cada código se usa una sola vez: la compra se suma a su ficha stores/{sid}/cg/{teléfono} (la misma base que usan
// los pedidos y el fiado) y la caja ve al instante quién la sumó (rq.us, rq.un).
import { aGet, aMerge } from './admin.js';

const sidOk = (s) => /^[A-Za-z0-9_-]{1,64}$/.test(String(s || ''));
const codOk = (c) => /^[A-Za-z0-9]{8,24}$/.test(String(c || ''));
const llave = (s) => String(s || '').replace(/[.~*/[\]`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Producto';
const limpio = (s, n) => String(s || '').replace(/[<>"\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
// Igual que telKey de clientes.js: solo dígitos, sin 54 / 9 / 0 de adelante, últimos 10.
export function telKey(t) {
  let d = String(t || '').replace(/\D/g, '');
  if (d.length > 10 && d.indexOf('54') === 0) d = d.slice(2);
  if (d.length > 10 && d[0] === '9') d = d.slice(1);
  if (d.length > 10 && d[0] === '0') d = d.slice(1);
  d = d.slice(-10);
  return d.length >= 8 ? d : '';
}
function fail(msg, http) { const e = new Error(msg); e.http = http || 400; throw e; }

async function leer(env, s, c) {
  if (!sidOk(s) || !codOk(c)) fail('El código no es válido.');
  const [info, rq] = await Promise.all([aGet(env, 'stores/' + s + '/public/info').catch(() => null), aGet(env, 'stores/' + s + '/rq/' + c)]);
  if (!rq) fail('Este código no existe. Pedile al local que te muestre el QR de nuevo.', 404);
  return { info: info || {}, rq };
}
function datosTienda(info, origen, s) {
  const logo = /^data:image\/(png|jpeg|gif|webp);base64,/.test(String(info.logo || '')) ? origen + '/mail/logo?s=' + encodeURIComponent(s) + '&v=' + String(info.logo).length : '';
  return { tienda: limpio(info.name || 'El local', 60), color: /^#[0-9a-fA-F]{6}$/.test(info.color || '') ? info.color : '#1D4ED8', logo };
}

// GET /cli/rq?s=&c=
export async function ver(env, url, origen) {
  const s = url.searchParams.get('s') || '', c = url.searchParams.get('c') || '';
  const { info, rq } = await leer(env, s, c);
  return Object.assign(datosTienda(info, origen, s), { t: Math.round(+rq.t || 0), usado: !!rq.us, quien: rq.us ? limpio(rq.un, 40).split(' ')[0] : '', vencido: !!(rq.ex && rq.ex < Date.now()) });
}

// POST /cli/reclamar { s, c, n, ap, tel, mk }
export async function reclamar(env, b, origen) {
  const s = b.s, c = b.c, n = limpio(b.n, 40), ap = limpio(b.ap, 40), k = telKey(b.tel);
  if (n.length < 2) fail('Escribí tu nombre.');
  if (!k) fail('Escribí tu teléfono con la característica (por ejemplo 381 555 1234).');
  const { info, rq } = await leer(env, s, c);
  if (rq.us) fail('Este QR ya se usó' + (rq.un ? ' (lo sumó ' + limpio(rq.un, 40).split(' ')[0] + ')' : '') + '. Cada compra se suma una sola vez.', 409);
  if (rq.ex && rq.ex < Date.now()) fail('Este QR venció. Pedile uno nuevo al local en tu próxima compra.', 410);
  const now = Date.now(), dt = new Date(now - 3 * 3600000), m = dt.toISOString().slice(0, 7), t = Math.max(0, Math.round(+rq.t || 0));
  const nom = (n + ' ' + ap).trim();
  // Primero se marca el código como usado (si falla, no se suma nada).
  await aMerge(env, 'stores/' + s + '/rq/' + c, { us: now, un: nom, uk: k });
  const P = 'stores/' + s + '/cg/' + k, ant = (await aGet(env, P).catch(() => null)) || {};
  const sumaMapa = (mp, clave, v) => { const o = Object.assign({}, mp || {}); o[clave] = (+o[clave] || 0) + v; return o; };
  let it = Object.assign({}, ant.it || {});
  (Array.isArray(rq.it) ? rq.it : []).slice(0, 30).forEach((x) => { const l = llave(x); it[l] = (+it[l] || 0) + 1; });
  // Para no agrandar la ficha sin fin: quedan los 60 productos que más compró.
  const ks = Object.keys(it); if (ks.length > 60) { const o = {}; ks.sort((a, b2) => it[b2] - it[a]).slice(0, 60).forEach((x) => { o[x] = it[x]; }); it = o; }
  const o = {
    n: nom || ant.n || '', tel: String(b.tel || '').replace(/[^\d+ ]/g, '').slice(0, 30), v: (+ant.v || 0) + 1, g: (+ant.g || 0) + t, u: now,
    it, h: sumaMapa(ant.h, String(dt.getUTCHours()), 1), dw: sumaMapa(ant.dw, String(dt.getUTCDay()), 1),
    mv: sumaMapa(ant.mv, m, 1), mg: sumaMapa(ant.mg, m, t), qr: (+ant.qr || 0) + 1
  };
  if (!ant.f) o.f = now;
  if (b.mk) { o.mk = true; o.mkat = now; }
  await aMerge(env, P, o);
  return Object.assign(datosTienda(info, origen, s), { ok: true, n: nom.split(' ')[0], t, v: o.v });
}
