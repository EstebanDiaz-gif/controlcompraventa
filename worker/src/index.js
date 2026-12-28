// Servidor de pagos de Pekeron (Cloudflare Worker).
// - Cada negocio conecta su cuenta de Mercado Pago (OAuth). Su clave queda guardada acá (KV), nunca en el catálogo.
// - El catálogo pide un cobro: el servidor recalcula el total con los datos públicos de la tienda (pedido.js)
//   y crea el cobro en Mercado Pago con ese monto. El cliente paga sin escribir el importe.
// - Pekeron puede cobrar una comisión por venta (marketplace_fee); arranca en 0% y la cambia el dueño de la plataforma.
//
// Variables (wrangler.toml): FB_PROJECT, FB_API_KEY, ORIGINS (orígenes permitidos, separados por coma), OWNER_UIDS
// Secretos: MP_CLIENT_ID, MP_CLIENT_SECRET (conexión de cuentas), MP_ACCESS_TOKEN (cuenta de Pekeron: suscripciones),
//   FB_SA (cuenta de servicio de Firebase: extender abonos), ML_CLIENT_ID, ML_CLIENT_SECRET (publicar en MercadoLibre: ver ml.js)
// KV: MP  →  tok:{sid} = {at, rt, exp, mpuid, nick, conn}   st:{state} = {sid, uid, vuelta}   cfg:fee = {pct}
import { calcularPedido, gruposStock, gruposLista, gruposResumen } from '../../pedido.js';
import * as MEDIA from './media.js';
import { limpiarCfg } from '../../sanguche.js';
import * as SUS from './suscripciones.js';
import * as AV from './avisos.js';
import * as PUSH from './push.js';
import * as MAIL from './mail.js';
import * as CLI from './cli.js';
import * as ML from './ml.js';
import * as VISTA from './vista.js';
import { verificar } from './auth.js';
import { aGet, aSet, aQuery, aFaltantes } from './admin.js';

const MP_API = 'https://api.mercadopago.com';
const MP_AUTH = 'https://auth.mercadopago.com/authorization';

// ---------- utilidades ----------
function cors(req, env) {
  const o = req.headers.get('Origin') || '', ok = origenes(env).includes(o);
  return ok ? { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type,Authorization', 'Access-Control-Max-Age': '86400', Vary: 'Origin' } : {};
}
const origenes = (env) => String(env.ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
const urlPermitida = (u, env) => { try { const x = new URL(u); return origenes(env).includes(x.origin); } catch (e) { return false; } };
const json = (req, env, data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(req, env) } });
const err = (req, env, msg, status = 400, extra) => json(req, env, { error: msg, ...(extra || {}) }, status);
const sidOk = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s);
function azar(n) { const a = new Uint8Array(n); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join(''); }
function con(u, p) { return u + (u.includes('?') ? '&' : '?') + p; }

// ---------- Firestore (API REST, con las mismas reglas de seguridad que la app) ----------
function fromFs(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
  if ('mapValue' in v) return fieldsToObj(v.mapValue.fields || {});
  return null;
}
function fieldsToObj(f) { const o = {}; for (const k in f) o[k] = fromFs(f[k]); return o; }
const fsBase = (env) => 'https://firestore.googleapis.com/v1/projects/' + env.FB_PROJECT + '/databases/(default)/documents/';
async function fsGet(env, path, token, mask) {
  let u = fsBase(env) + path + '?key=' + env.FB_API_KEY;
  (mask || []).forEach((m) => { u += '&mask.fieldPaths=' + encodeURIComponent(m); });
  const r = await fetch(u, { headers: token ? { Authorization: 'Bearer ' + token } : {} });
  if (r.status === 404) return { status: 404, data: null };
  if (!r.ok) return { status: r.status, data: null };
  const d = await r.json(); return { status: 200, data: fieldsToObj(d.fields || {}) };
}
// Fase 4.4: varios documentos en UNA subsolicitud (documents:batchGet). El plan gratis de Workers permite 50
// subsolicitudes por pedido: una lista de precios grande ya no se acerca al límite. Devuelve datos en el mismo orden.
async function fsVarios(env, paths) {
  const base = fsBase(env), nombre = (p) => base.replace(/^https?:\/\/[^/]+\/v1\//, '') + p;
  const out = new Map();
  for (let i = 0; i < paths.length; i += 100) {
    const parte = paths.slice(i, i + 100);
    const r = await fetch(base.replace(/\/$/, '') + ':batchGet?key=' + env.FB_API_KEY, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ documents: parte.map(nombre) }) });
    if (!r.ok) throw new Error('fs ' + r.status);
    for (const x of await r.json()) if (x.found) out.set(x.found.name.split('/documents/')[1], fieldsToObj(x.found.fields || {}));
  }
  return paths.map((p) => out.get(p) || null);
}
async function fsList(env, path, mask) {
  const out = []; let tok = '';
  for (let i = 0; i < 20; i++) {
    let u = fsBase(env) + path + '?key=' + env.FB_API_KEY + '&pageSize=300';
    (mask || []).forEach((m) => { u += '&mask.fieldPaths=' + encodeURIComponent(m); });
    if (tok) u += '&pageToken=' + encodeURIComponent(tok);
    const r = await fetch(u); if (!r.ok) throw new Error('fs ' + r.status);
    const d = await r.json();
    (d.documents || []).forEach((x) => out.push({ id: x.name.split('/').pop(), x: fieldsToObj(x.fields || {}) }));
    if (!d.nextPageToken) break; tok = d.nextPageToken;
  }
  return out;
}

// ---------- quién llama (token de Firebase de la app) ----------
function uidDe(token) {
  try { const p = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return p.user_id || p.sub || ''; } catch (e) { return ''; }
}
const tokenDe = (req) => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
// Administrador de la tienda: Firestore solo deja leer members/{uid} con un token válido de ese mismo usuario.
async function esAdmin(env, token, sid) {
  const uid = uidDe(token); if (!uid || !sidOk(sid)) return '';
  const r = await fsGet(env, 'stores/' + sid + '/members/' + uid, token, ['role']);
  return r.status === 200 && r.data && r.data.role === 'admin' ? uid : '';
}
// Propietario de la plataforma: platform_owners/{uid} (o los uid fijos), con token válido.
async function esDueno(env, token) {
  const uid = uidDe(token); if (!uid) return false;
  const r = await fsGet(env, 'platform_owners/' + uid, token);
  if (r.status === 200) return true;
  return r.status === 404 && String(env.OWNER_UIDS || '').split(',').map((s) => s.trim()).includes(uid);
}

// ---------- Mercado Pago ----------
async function mpToken(env, body) {
  const r = await fetch(MP_API + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ client_id: env.MP_CLIENT_ID, client_secret: env.MP_CLIENT_SECRET, ...body }) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error('mp oauth ' + r.status + ' ' + (d.message || d.error || ''));
  return d;
}
// Clave del negocio, renovada si vence en menos de una semana.
async function claveDe(env, sid) {
  const t = await env.MP.get('tok:' + sid, 'json'); if (!t) return null;
  if (t.exp && t.exp - Date.now() < 7 * 864e5 && t.rt) {
    try {
      const d = await mpToken(env, { grant_type: 'refresh_token', refresh_token: t.rt });
      Object.assign(t, { at: d.access_token, rt: d.refresh_token || t.rt, exp: Date.now() + (d.expires_in || 15552000) * 1000 });
      await env.MP.put('tok:' + sid, JSON.stringify(t));
    } catch (e) { if (t.exp < Date.now()) return null; }
  }
  return t;
}

// ---------- rutas ----------
async function conectar(req, env) {
  const b = await req.json().catch(() => ({})), token = tokenDe(req);
  if (!env.MP_CLIENT_ID || !env.MP_CLIENT_SECRET) return err(req, env, 'Todavía no está configurada la aplicación de Mercado Pago de Pekeron.', 503);
  const uid = await esAdmin(env, token, b.sid); if (!uid) return err(req, env, 'Solo un administrador de la tienda puede conectar Mercado Pago.', 403);
  if (!urlPermitida(b.vuelta, env)) return err(req, env, 'Dirección de vuelta no permitida.');
  const state = azar(16);
  await env.MP.put('st:' + state, JSON.stringify({ sid: b.sid, uid, vuelta: b.vuelta }), { expirationTtl: 900 });
  const redir = new URL(req.url).origin + '/mp/vuelta';
  const url = MP_AUTH + '?client_id=' + encodeURIComponent(env.MP_CLIENT_ID) + '&response_type=code&platform_id=mp&state=' + state + '&redirect_uri=' + encodeURIComponent(redir);
  return json(req, env, { url });
}
async function vuelta(req, env) {
  const u = new URL(req.url), state = u.searchParams.get('state') || '', code = u.searchParams.get('code') || '';
  const st = state && await env.MP.get('st:' + state, 'json');
  if (!st) return new Response('El link venció. Volvé a la app y tocá "Conectar Mercado Pago" de nuevo.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  await env.MP.delete('st:' + state);
  if (!code) return Response.redirect(con(st.vuelta, 'mp=no'), 302);
  try {
    const d = await mpToken(env, { grant_type: 'authorization_code', code, redirect_uri: u.origin + '/mp/vuelta', test_token: 'false' });
    let nick = '';
    try { const me = await fetch(MP_API + '/users/me', { headers: { Authorization: 'Bearer ' + d.access_token } }).then((r) => r.json()); nick = me.nickname || me.email || ''; } catch (e) {}
    await env.MP.put('tok:' + st.sid, JSON.stringify({ at: d.access_token, rt: d.refresh_token || '', exp: Date.now() + (d.expires_in || 15552000) * 1000, mpuid: d.user_id || '', nick, conn: Date.now(), por: st.uid }));
    return Response.redirect(con(st.vuelta, 'mp=ok'), 302);
  } catch (e) {
    return Response.redirect(con(st.vuelta, 'mp=error'), 302);
  }
}
async function estado(req, env) {
  const b = await req.json().catch(() => ({}));
  if (!await esAdmin(env, tokenDe(req), b.sid)) return err(req, env, 'Sin permiso.', 403);
  const t = await env.MP.get('tok:' + b.sid, 'json');
  return json(req, env, { on: !!t, nick: t ? t.nick : '', conn: t ? t.conn : 0, listo: !!(env.MP_CLIENT_ID && env.MP_CLIENT_SECRET) });
}
async function desconectar(req, env) {
  const b = await req.json().catch(() => ({}));
  if (!await esAdmin(env, tokenDe(req), b.sid)) return err(req, env, 'Sin permiso.', 403);
  await env.MP.delete('tok:' + b.sid);
  return json(req, env, { ok: true });
}
async function comision(req, env) {
  if (req.method === 'GET') { const c = await env.MP.get('cfg:fee', 'json'); return json(req, env, { pct: (c && c.pct) || 0 }); }
  const b = await req.json().catch(() => ({}));
  if (!await esDueno(env, tokenDe(req))) return err(req, env, 'Sin permiso.', 403);
  const pct = Math.max(0, Math.min(10, Math.round((+b.pct || 0) * 100) / 100));
  await env.MP.put('cfg:fee', JSON.stringify({ pct, at: Date.now() }));
  return json(req, env, { pct });
}
async function pagar(req, env) {
  const b = await req.json().catch(() => ({}));
  if (!sidOk(b.sid)) return err(req, env, 'Tienda inválida.');
  if (!urlPermitida(b.vuelta, env)) return err(req, env, 'Dirección de vuelta no permitida.');
  const inf = await fsGet(env, 'stores/' + b.sid + '/public/info', null, ['enabled', 'alm', 'name', 'mode', 'minCart', 'env', 'pagos', 'mon', 'susp']);
  const info = inf.data;
  if (!info || !info.enabled) return err(req, env, 'Este catálogo no está disponible.', 404);
  if (info.susp) return err(req, env, 'Este catálogo no está disponible por el momento.', 403);
  if (!(info.pagos && info.pagos.mpa && info.pagos.mpa.on) || info.mon === 'USD') return err(req, env, 'Este negocio no tiene activado el pago online.', 403);
  const t = await claveDe(env, b.sid); if (!t) return err(req, env, 'Este negocio todavía no conectó su Mercado Pago.', 403);
  // productos y promos, con los mismos datos que ve el catálogo
  let G;
  if (info.alm) {
    const L = await fsGet(env, 'stores/' + b.sid + '/public/lista', null, ['n']);
    const n = Math.min(50, (L.data && L.data.n) || 0);
    const partes = n ? (await fsVarios(env, Array.from({ length: n }, (_, i) => 'stores/' + b.sid + '/public/lista_d' + i))).map((d) => d && d.p) : [];
    G = gruposLista(partes);
  } else {
    // Catálogo resumido que publica la app (public/cat + cat_d*): pocas lecturas y sin datos privados.
    // El stock completo solo se lee si la tienda todavía no tiene resumen y no se cerró su lectura pública
    // (LEER_STOCK_PUBLICO = '0' lo apaga del todo al terminar la migración).
    const C = await fsGet(env, 'stores/' + b.sid + '/public/cat', null, ['n']);
    const nc = Math.min(64, (C.data && C.data.n) || 0);
    if (nc) {
      const partes = [];
      for (let i = 0; i < nc; i++) { const d = await fsGet(env, 'stores/' + b.sid + '/public/cat_d' + i); partes.push(d.data && d.data.p); }
      G = gruposResumen(partes);
    } else if (env.LEER_STOCK_PUBLICO !== '0') {
      G = gruposStock(await fsList(env, 'stores/' + b.sid + '/stock', ['n', 's', 'pm', 'pn', 'mm', 'oh', 'q', 'w', 'cat']));
    } else return err(req, env, 'El catálogo se está actualizando. Probá de nuevo en unos minutos.', 503);
  }
  const pr = await fsGet(env, 'stores/' + b.sid + '/public/promos');
  const san = Array.isArray(b.items) && b.items.some((l) => l && l.sw) ? limpiarCfg((await fsGet(env, 'stores/' + b.sid + '/public/sanguche')).data) : null;
  const c = calcularPedido({ items: b.items, G, info, promos: (pr.data && pr.data.list) || [], now: Date.now(), pago: 'mpa', entrega: b.entrega, san });
  if (!c.ok) return err(req, env, 'No pude armar el cobro: ' + c.error + '. Actualizá la página y probá de nuevo.', 409);
  if (!(c.total > 0)) return err(req, env, 'El total del pedido no es válido.', 409);
  if (Math.abs(c.total - Math.round(+b.total || 0)) > 1) return err(req, env, 'Los precios cambiaron. Actualizá la página para ver el total nuevo.', 409, { total: c.total });
  const fee = await env.MP.get('cfg:fee', 'json'), pct = (fee && fee.pct) || 0;
  const ref = String(b.ref || azar(6)).replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
  const desc = c.lineas.map((x) => x.q + ' × ' + x.n).join(', ').slice(0, 250);
  const pref = {
    items: [{ id: 'pedido', title: ('Pedido en ' + (info.name || 'la tienda')).slice(0, 250), description: desc, quantity: 1, unit_price: c.total, currency_id: 'ARS' }],
    external_reference: ref,
    back_urls: { success: con(b.vuelta, 'mp=pago'), pending: con(b.vuelta, 'mp=pago'), failure: con(b.vuelta, 'mp=pago') },
    auto_return: 'approved',
    metadata: { sid: b.sid, ref },
    notification_url: new URL(req.url).origin + '/mp/webhook?sid=' + encodeURIComponent(b.sid),
  };
  if (pct > 0) pref.marketplace_fee = Math.round(c.total * pct) / 100;
  const r = await fetch(MP_API + '/checkout/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + t.at, 'X-Idempotency-Key': b.sid + '-' + ref + '-' + c.total }, body: JSON.stringify(pref) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.init_point) return err(req, env, 'Mercado Pago no aceptó el cobro. Probá de nuevo o elegí otro medio de pago.', 502, { mp: d.message || '' });
  return json(req, env, { url: d.init_point, total: c.total });
}

// ---------- débito automático del abono (suscripciones) ----------
const emailOk = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length < 120;
async function susRuta(req, env, path) {
  if (!env.MP_ACCESS_TOKEN || !env.FB_SA) return err(req, env, 'Todavía no está activado el débito automático.', 503);
  const b = await req.json().catch(() => ({}));
  if (!await esAdmin(env, tokenDe(req), b.sid)) return err(req, env, 'Solo un administrador de la tienda puede hacer esto.', 403);
  try {
    if (path === '/sus/crear') {
      if (!emailOk(b.email)) return err(req, env, 'Revisá el email de Mercado Pago.');
      if (!urlPermitida(b.vuelta, env)) return err(req, env, 'Dirección de vuelta no permitida.');
      return json(req, env, await SUS.crear(env, { sid: b.sid, plan: String(b.plan || ''), email: b.email.trim().toLowerCase(), vuelta: b.vuelta }));
    }
    if (path === '/sus/sync') return json(req, env, await SUS.sincronizar(env, b.sid));
    if (path === '/sus/cancelar') return json(req, env, await SUS.cancelar(env, b.sid));
  } catch (e) {
    if (e.http) return err(req, env, e.message, e.http);
    console.error(e && e.stack || e, e && e.mp);
    return err(req, env, e.mp && /payer_email|email/i.test(JSON.stringify(e.mp)) ? 'Mercado Pago no aceptó ese email. Usá el mismo email con el que entrás a Mercado Pago.' : 'Mercado Pago no respondió bien. Probá de nuevo en un rato.', 502);
  }
  return err(req, env, 'No encontrado.', 404);
}
// ---------- notificaciones al celular ----------
async function pushRuta(req, env, path) {
  const b = await req.json().catch(() => ({}));
  if (path === '/push/clave') return json(req, env, { clave: (await PUSH.vapid(env)).pub });
  if (!env.FB_SA) return json(req, env, { ok: false });
  // Avisos que dispara el catálogo (sin sesión): el servidor verifica todo antes de mandar.
  if (path === '/push/comp') { if (sidOk(b.sid)) { try { await AV.comprobante(env, b.sid, String(b.id || '')); } catch (e) { console.error(e && e.message); } } return json(req, env, { ok: true }); }
  if (path === '/push/pedido') { if (sidOk(b.sid)) { try { await AV.pedidoNuevo(env, b.sid, String(b.id || '')); } catch (e) { console.error(e && e.message); } } return json(req, env, { ok: true }); }
  if (path === '/push/cadete') { if (!sidOk(b.sid)) return err(req, env, 'Link inválido.', 400); try { const r = await AV.cadete(env, b.sid, String(b.id || ''), String(b.k || ''), String(b.a || '')); return r.error ? err(req, env, r.error, 404) : json(req, env, r); } catch (e) { console.error(e && e.message); return err(req, env, 'No se pudo cargar el pedido. Probá de nuevo.', 502); } }
  if (path === '/push/ruta') { if (!sidOk(b.sid)) return err(req, env, 'Link inválido.', 400); try { const r = await AV.ruta(env, b.sid, String(b.c || ''), String(b.k || ''), String(b.a || ''), b); return r.error ? err(req, env, r.error, 404) : json(req, env, r); } catch (e) { console.error(e && e.message); return err(req, env, 'No se pudo cargar. Probá de nuevo.', 500); } }
  if (path === '/push/recibido') { if (!sidOk(b.sid)) return err(req, env, 'Link inválido.', 400); try { const r = await AV.recibido(env, b.sid, String(b.id || '')); return r.error ? err(req, env, r.error, 404) : json(req, env, r); } catch (e) { console.error(e && e.message); return err(req, env, 'No se pudo avisar. Probá de nuevo.', 500); } }
  if (path === '/push/cliente') { if (!sidOk(b.sid)) return err(req, env, 'Link inválido.', 400); const r = await AV.clienteAlta(env, b.sid, String(b.id || ''), b.sub); return r.error ? err(req, env, r.error, 400) : json(req, env, r); }
  if (path === '/push/estado') { if (sidOk(b.sid)) { try { await AV.clienteEstado(env, b.sid, String(b.id || '')); } catch (e) { console.error(e && e.message); } try { await MAIL.resenaMail(env, b.sid, String(b.id || ''), new URL(req.url).origin); } catch (e) { console.error(e && e.message); } } return json(req, env, { ok: true }); }
  if (path === '/push/llamar') { if (!sidOk(b.sid)) return err(req, env, 'Link inválido.', 400); try { const r = await AV.llamar(env, b.sid, b.mesa, String(b.q || ''), b.pago); return r.error ? err(req, env, r.error, 400) : json(req, env, r); } catch (e) { console.error(e && e.message); return err(req, env, 'No se pudo avisar. Probá de nuevo.', 502); } }
  if (path === '/push/listo') { if (sidOk(b.sid)) { try { await AV.pedidoListo(env, b.sid, String(b.id || '')); } catch (e) { console.error(e && e.message); } } return json(req, env, { ok: true }); }
  if (path === '/push/turno') { if (sidOk(b.sid)) { try { await AV.turnoNuevo(env, b.sid, String(b.id || '')); } catch (e) { console.error(e && e.message); } } return json(req, env, { ok: true }); }
  if (path === '/push/pago') { if (sidOk(b.sid)) { try { const t = await claveDe(env, b.sid); if (t) await AV.pagoCatalogo(env, b.sid, String(b.id || ''), t.at); } catch (e) { console.error(e && e.message); } } return json(req, env, { ok: true }); }
  const uid = await verificar(env, tokenDe(req)); if (!uid) return err(req, env, 'Iniciá sesión de nuevo.', 401);
  try {
    if (path === '/push/alta') return json(req, env, { ok: true, n: await PUSH.alta(env, uid, b.sub) });
    if (path === '/push/atender') { if (!sidOk(b.sid)) return err(req, env, 'Link inválido.', 400); const r = await AV.atender(env, b.sid, uid, String(b.k || '')); return r.error ? err(req, env, r.error, 403) : json(req, env, r); }
    if (path === '/push/baja') { await PUSH.baja(env, uid, String(b.endpoint || '')); return json(req, env, { ok: true }); }
    if (path === '/push/prueba') return json(req, env, { n: await PUSH.enviar(env, [uid], { t: '🔔 Avisos activados', b: 'Así te van a llegar los avisos de Pekeron a este dispositivo.', u: (env.APP_URL || 'https://pekeronapp.com') + '/app.html', tag: 'prueba' }) });
    // Soporte: el dueño de la plataforma entra como administrador a una tienda (si perdió el acceso o para ayudar a un cliente).
    if (path === '/admin/entrar') {
      if (!await esDueno(env, tokenDe(req))) return err(req, env, 'Sin permiso.', 403);
      // Se puede buscar por el link del catálogo (slug): pekeronapp.com/minombre
      let diag = {};
      if (b.slug) {
        const sl = String(b.slug).toLowerCase().replace(/^.*pekeronapp\.com\/?/, '').replace(/^.*[?&]s=/, '').replace(/[^a-z0-9-].*$/, '');
        const d = sl && await aGet(env, 'slugs/' + sl); if (!d || !d.sid) return err(req, env, 'No encontré ninguna tienda con el link "' + sl + '".', 404);
        b.sid = d.sid; diag.slug = sl;
      }
      if (!sidOk(b.sid)) return err(req, env, 'Tienda inválida.');
      let st = await aGet(env, 'stores/' + b.sid);
      if (!st) {
        // La ficha principal se borró: se rearma con lo que quedó guardado.
        const [pi, mem, acc] = await Promise.all([aGet(env, 'stores/' + b.sid + '/public/info').catch(() => null), aQuery(env, 'stores/' + b.sid, 'members', []).catch(() => []), aGet(env, 'stores/' + b.sid + '/billing/access').catch(() => null)]);
        const adm = mem.filter((x) => x.x.role === 'admin' && !x.x.sop), own = (adm.find((x) => x.id === uid) || adm[0] || mem[0] || { id: uid }).id;
        st = { name: String((pi && pi.name) || b.slug || 'Tienda').slice(0, 60), owner: own, created: (acc && acc.trialStartMs) || Date.now(), pais: 'AR', mon: 'ARS', restaurada: Date.now() };
        await aSet(env, 'stores/' + b.sid, st);
        for (const x of mem) await aSet(env, 'users/' + x.id + '/stores/' + b.sid, { name: st.name });
        diag.restaurada = true; diag.equipo = mem.length;
      }
      diag.main = st.main || ''; diag.sid = b.sid;
      const m = await aGet(env, 'stores/' + b.sid + '/members/' + uid);
      // Entra en modo soporte (sop): no ocupa lugar del plan, no figura en el equipo y la app no le muestra ventas ni ganancias.
      if (!m) await aSet(env, 'stores/' + b.sid + '/members/' + uid, { role: 'admin', sop: true, email: String(b.email || '').slice(0, 120), name: 'Soporte Pekeron', at: Date.now() });
      else if (m.role !== 'admin') await aSet(env, 'stores/' + b.sid + '/members/' + uid, { ...m, role: 'admin' });
      const o = { name: st.name || 'Tienda' }; if (st.main) o.main = st.main;
      await aSet(env, 'users/' + uid + '/stores/' + b.sid, o);
      return json(req, env, { ok: true, name: o.name, ...diag });
    }
    if (path === '/admin/huerfanas' || path === '/admin/restaurar') {
      if (!await esDueno(env, tokenDe(req))) return err(req, env, 'Sin permiso.', 403);
      if (path === '/admin/huerfanas') {
        const ids = await aFaltantes(env, 'stores'), l = [];
        for (const sid of ids.slice(0, 50)) {
          const [pi, mem, acc] = await Promise.all([aGet(env, 'stores/' + sid + '/public/info').catch(() => null), aQuery(env, 'stores/' + sid, 'members', []).catch(() => []), aGet(env, 'stores/' + sid + '/billing/access').catch(() => null)]);
          if (!mem.length && !pi) continue;
          l.push({ sid, name: (pi && pi.name) || '', admins: mem.filter((m) => m.x.role === 'admin').map((m) => m.x.email || m.x.name || m.id), n: mem.length, desde: (acc && (acc.trialStartMs || acc.updatedAt)) || null });
        }
        return json(req, env, { l });
      }
      if (!sidOk(b.sid)) return err(req, env, 'Tienda inválida.');
      if (await aGet(env, 'stores/' + b.sid)) return err(req, env, 'Esa tienda ya existe.', 409);
      const [pi, mem, acc, cfg] = await Promise.all([aGet(env, 'stores/' + b.sid + '/public/info').catch(() => null), aQuery(env, 'stores/' + b.sid, 'members', []), aGet(env, 'stores/' + b.sid + '/billing/access').catch(() => null), aGet(env, 'stores/' + b.sid + '/cfg/servicios').catch(() => null)]);
      if (!mem.length) return err(req, env, 'No encontré el equipo de esa tienda.', 404);
      const adm = mem.filter((m) => m.x.role === 'admin' && !m.x.sop), owner = (adm.find((m) => m.id === uid) || adm[0] || mem[0]).id;
      const name = String(b.name || (pi && pi.name) || 'Tienda').slice(0, 60);
      const st = { name, owner, created: (acc && acc.trialStartMs) || Date.now(), pais: 'AR', mon: 'ARS', restaurada: Date.now() };
      await aSet(env, 'stores/' + b.sid, st);
      for (const m of mem) await aSet(env, 'users/' + m.id + '/stores/' + b.sid, { name });
      return json(req, env, { ok: true, name, owner, equipo: mem.length, tipo: (cfg && cfg.tipo) || '' });
    }
    if (path === '/push/revisar') { if (!await esDueno(env, tokenDe(req))) return err(req, env, 'Sin permiso.', 403); return json(req, env, await AV.revisar(env)); }
    if (path === '/push/nueva') { if (sidOk(b.sid)) await AV.negocioNuevo(env, uid, b.sid); return json(req, env, { ok: true }); }
  } catch (e) { if (e.http) return err(req, env, e.message, e.http); throw e; }
  return err(req, env, 'No encontrado.', 404);
}
// Promo por email de un local a sus clientes registrados (worker/src/mail.js).
async function cliRuta(req, env, fn) {
  try { return json(req, env, await fn()); } catch (e) { if (e.http) return err(req, env, e.message, e.http); throw e; }
}
async function mailPromo(req, env) {
  const tk = tokenDe(req), uid = await verificar(env, tk); if (!uid) return err(req, env, 'Iniciá sesión de nuevo.', 401);
  const b = await req.json().catch(() => ({})); if (!sidOk(b.sid)) return err(req, env, 'Tienda inválida.');
  let email = ''; try { email = JSON.parse(atob(tk.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).email || ''; } catch (e) { /* */ }
  try { return json(req, env, await MAIL.promo(env, uid, email, b, new URL(req.url).origin)); } catch (e) { if (e.http) return err(req, env, e.message, e.http); throw e; }
}
// Foto de producto de la base pública (Open Food Facts) para la app, cuando el navegador no la deja bajar directo.
async function imagen(req, env) {
  const u = new URL(req.url).searchParams.get('u') || '';
  if (!/^https:\/\/images\.open(food|beauty)facts\.org\/[\w./-]+\.(jpg|jpeg|png|webp)$/i.test(u)
    && !/^https:\/\/images\.pexels\.com\/photos\/\d+\/[\w.-]+\.(jpg|jpeg|png|webp)(\?[\w=&.%-]*)?$/i.test(u)
    && !/^https:\/\/(pixabay\.com\/get|cdn\.pixabay\.com\/photo)\/[\w./-]+\.(jpg|jpeg|png|webp)$/i.test(u)) return err(req, env, 'Imagen no permitida.', 400);
  const r = await fetch(u, { cf: { cacheTtl: 86400, cacheEverything: true } });
  const len = +(r.headers.get('content-length') || 0);
  if (!r.ok || len > 3000000 || !/^image\//.test(r.headers.get('content-type') || '')) return err(req, env, 'No se pudo bajar la imagen.', 502);
  const h = new Headers({ 'Content-Type': r.headers.get('content-type'), 'Cache-Control': 'public, max-age=86400', 'Access-Control-Allow-Origin': '*' });
  return new Response(r.body, { status: 200, headers: h });
}
// ---------- Fotos publicitarias (Pixabay o Pexels) ----------
// Busca fotos profesionales gratuitas para usar como foto de un producto (fiambres, bebidas, panes…).
// Usa Pixabay (PIXABAY_KEY) y, si no hay, Pexels (PEXELS_KEY). La app muestra el banco y el autor de cada foto.
// La foto elegida se baja y se guarda en el producto (no se enlaza a la del banco), como pide Pixabay.
// Cada búsqueda se guarda 24 h y cada persona puede hacer hasta 60 por hora (el límite de Pexels es 200/hora).
async function fotosBuscar(req, env) {
  const uid = await verificar(env, tokenDe(req)); if (!uid) return err(req, env, 'Iniciá sesión de nuevo.', 401);
  if (!env.PIXABAY_KEY && !env.PEXELS_KEY) return err(req, env, 'El buscador de fotos todavía no está activado.', 503);
  const b = await req.json().catch(() => ({}));
  const q = String(b.q || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
  const pg = Math.max(1, Math.min(10, parseInt(b.p, 10) || 1));
  if (q.length < 2) return err(req, env, 'Escribí qué foto buscás.', 400);
  const ck = 'px:' + q + ':' + pg, guardado = await env.MP.get(ck, 'json');
  if (guardado) return json(req, env, guardado);
  const hk = 'pxu:' + uid + ':' + Math.floor(Date.now() / 3600000), n = parseInt((await env.MP.get(hk)) || '0', 10);
  if (n >= 60) return err(req, env, 'Hiciste muchas búsquedas seguidas. Probá de nuevo en un rato.', 429);
  await env.MP.put(hk, String(n + 1), { expirationTtl: 3700 });
  let out;
  if (env.PIXABAY_KEY) {
    const r = await fetch('https://pixabay.com/api/?key=' + encodeURIComponent(env.PIXABAY_KEY) + '&q=' + encodeURIComponent(q) + '&lang=es&image_type=photo&safesearch=true&per_page=24&page=' + pg);
    if (!r.ok) return err(req, env, r.status === 429 ? 'El banco de fotos está saturado: probá en un rato.' : 'No pude buscar fotos ahora.', 502);
    const d = await r.json().catch(() => ({}));
    out = { q, p: pg, total: d.totalHits || 0, fuente: { n: 'Pixabay', url: 'https://pixabay.com' }, fotos: (d.hits || []).map((x) => ({ id: x.id, w: x.imageWidth, h: x.imageHeight, alt: String(x.tags || '').slice(0, 120),
      ph: String(x.user || '').slice(0, 60), phu: x.user && x.user_id ? 'https://pixabay.com/users/' + x.user + '-' + x.user_id + '/' : '', url: x.pageURL || '', m: x.webformatURL || x.previewURL || '', l: x.largeImageURL || x.webformatURL || '' })).filter((x) => x.m && x.l) };
  } else {
    const r = await fetch('https://api.pexels.com/v1/search?query=' + encodeURIComponent(q) + '&per_page=24&page=' + pg + '&locale=es-ES', { headers: { Authorization: env.PEXELS_KEY } });
    if (!r.ok) return err(req, env, r.status === 429 ? 'El banco de fotos está saturado: probá en un rato.' : 'No pude buscar fotos ahora.', 502);
    const d = await r.json().catch(() => ({}));
    out = { q, p: pg, total: d.total_results || 0, fuente: { n: 'Pexels', url: 'https://www.pexels.com' }, fotos: (d.photos || []).map((x) => ({ id: x.id, w: x.width, h: x.height, alt: String(x.alt || '').slice(0, 120),
      ph: String(x.photographer || '').slice(0, 60), phu: x.photographer_url || '', url: x.url || '', m: (x.src && (x.src.medium || x.src.small)) || '', l: (x.src && (x.src.large || x.src.large2x || x.src.original)) || '' })).filter((x) => x.m && x.l) };
  }
  await env.MP.put(ck, JSON.stringify(out), { expirationTtl: 86400 });
  return json(req, env, out);
}
async function webhook(req, env) {
  const u = new URL(req.url); let b = {};
  try { b = await req.json(); } catch (e) {}
  const tipo = String(b.type || b.topic || u.searchParams.get('type') || u.searchParams.get('topic') || '');
  const id = String((b.data && b.data.id) || u.searchParams.get('data.id') || u.searchParams.get('id') || '');
  // Pago de un pedido del catálogo (cuenta de Mercado Pago de la tienda): aviso al negocio.
  const sidCat = u.searchParams.get('sid');
  if (sidCat) {
    if (/payment/.test(tipo) && sidOk(sidCat) && env.FB_SA) { try { const t = await claveDe(env, sidCat); if (t) await AV.pagoCatalogo(env, sidCat, id, t.at); } catch (e) { console.error('aviso pago', e && e.message); } }
    return new Response('ok');
  }
  if (env.MP_ACCESS_TOKEN && env.FB_SA && /^[A-Za-z0-9_-]{1,64}$/.test(id)) { try { await SUS.aviso(env, tipo, id); } catch (e) { console.error('aviso', tipo, id, e && e.message); return new Response('reintentar', { status: 500 }); } }
  return new Response('ok');
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req, env) });
    try {
      if (path === '/' ) return json(req, env, { ok: true, servicio: 'pagos pekeron', sus: !!(env.MP_ACCESS_TOKEN && env.FB_SA), mp: !!(env.MP_CLIENT_ID && env.MP_CLIENT_SECRET), ml: !!(env.ML_CLIENT_ID && env.ML_CLIENT_SECRET), media: !!env.MEDIA, fotos: !!(env.PIXABAY_KEY || env.PEXELS_KEY), mail: !!(env.BREVO_KEY && env.MAIL_FROM) });
      if (path === '/mp/vuelta' && req.method === 'GET') return await vuelta(req, env);
      if (path === '/mp/comision') return await comision(req, env);
      if (path === '/mp/webhook') return await webhook(req, env);
      if (path === '/push/clave') return await pushRuta(req, env, path);
      if (path === '/img' && req.method === 'GET') return await imagen(req, env);
      if (path === '/mail/baja' && req.method === 'GET') return await MAIL.baja(env, new URL(req.url));
      if (path === '/mail/qr' && req.method === 'GET') return await MAIL.qrImg(new URL(req.url));
      if (path === '/mail/logo' && req.method === 'GET') return await MAIL.logoImg(env, new URL(req.url));
      // Vista previa al compartir por WhatsApp: foto, nombre y precio del producto (o los modelos de un talle).
      if (path === '/v' && req.method === 'GET') return await VISTA.vista(env, new URL(req.url));
      if (path === '/v/img' && req.method === 'GET') return await VISTA.vistaImg(env, new URL(req.url));
      // El cliente suma su compra con el QR de la caja (sin cuenta: nombre y teléfono).
      if (path === '/cli/rq' && req.method === 'GET') return await cliRuta(req, env, () => CLI.ver(env, new URL(req.url), new URL(req.url).origin));
      if (path === '/cli/sorteo' && req.method === 'GET') return await cliRuta(req, env, () => CLI.sorteoInfo(env, new URL(req.url), new URL(req.url).origin));
      if (path === '/cli/nums' && req.method === 'POST') return await cliRuta(req, env, async () => CLI.misNumeros(env, await req.json().catch(() => ({}))));
      if (path === '/cli/gratis' && req.method === 'POST') return await cliRuta(req, env, async () => CLI.gratis(env, await req.json().catch(() => ({})), new URL(req.url).origin));
      if (path === '/cli/reclamar' && req.method === 'POST') return await cliRuta(req, env, async () => CLI.reclamar(env, await req.json().catch(() => ({})), new URL(req.url).origin));
      // MercadoLibre: conectar la cuenta del negocio y publicar productos (ml.js).
      // Videos de las historias (R2): subir, servir y borrar (media.js).
      if (path.startsWith('/media/')) return await MEDIA.ruta(req, env, path, { json, err, esAdmin, tokenDe, azar });
      if (path.startsWith('/ml/')) return await ML.ruta(req, env, path, { json, err, esAdmin, tokenDe, urlPermitida, azar, con });
      if (req.method !== 'POST') return err(req, env, 'Método no permitido.', 405);
      if (path === '/mp/conectar') return await conectar(req, env);
      if (path === '/mp/estado') return await estado(req, env);
      if (path === '/mp/desconectar') return await desconectar(req, env);
      if (path === '/pagar') return await pagar(req, env);
      if (path === '/fotos/buscar') return await fotosBuscar(req, env);
      if (path === '/mail/promo') return await mailPromo(req, env);
      if (path.startsWith('/sus/')) return await susRuta(req, env, path);
      if (path.startsWith('/push/') || path.startsWith('/admin/')) return await pushRuta(req, env, path);
      return err(req, env, 'No encontrado.', 404);
    } catch (e) {
      console.error(e && e.stack || e);
      return err(req, env, 'Ocurrió un error. Probá de nuevo.', 500);
    }
  },
  // Reloj del servidor (wrangler.toml → [triggers]): avisos de vencimiento y suspensión automática.
  async scheduled(ev, env, ctx) {
    ctx.waitUntil(MEDIA.limpiar(env).then((n) => { if (n) console.log('media borrados', n); }).catch((e) => console.error('media', e && e.message)));
    if (!env.FB_SA) return;
    ctx.waitUntil(AV.revisar(env).then((r) => console.log('revisar', JSON.stringify(r))).catch((e) => console.error('revisar', e && e.message)));
  },
};
