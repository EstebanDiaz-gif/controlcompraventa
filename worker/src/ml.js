// MercadoLibre: cada negocio conecta su cuenta (OAuth) y publica sus productos desde Pekeron con un botón.
// La clave del negocio queda guardada acá (KV), nunca en la app ni en el catálogo.
//   KV (el mismo de Mercado Pago):  ml:tok:{sid} = {at, rt, exp, uid, nick, up, conn, por}
//                                   ml:st:{state} = {sid, uid, vuelta}     ml:pub:{sid} = {clave: {ids, url, at}}
// Secretos: ML_CLIENT_ID, ML_CLIENT_SECRET (aplicación de Pekeron en developers.mercadolibre.com.ar,
//   con permisos de lectura, escritura y offline_access, y la URL de redirección .../ml/vuelta).
// Publicación:
//   - El vendedor nuevo de MercadoLibre ("User Products", tag user_product_seller) publica una publicación por talle
//     con el mismo family_name (MercadoLibre las agrupa); el resto, una publicación con variantes por talle.
//   - Antes de crear se valida (POST /items/validate): si MercadoLibre pide algo, se devuelve sin publicar nada.

export const ML_API = 'https://api.mercadolibre.com';
export const ML_AUTH = 'https://auth.mercadolibre.com.ar/authorization';
const SITE = 'MLA';

// ---------- clave del negocio ----------
async function mlToken(env, body) {
  const f = new URLSearchParams({ client_id: env.ML_CLIENT_ID, client_secret: env.ML_CLIENT_SECRET, ...body });
  const r = await fetch(ML_API + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: f.toString() });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error('ml oauth ' + r.status + ' ' + (d.message || d.error || ''));
  return d;
}
// La clave dura 6 horas: se renueva sola si vence en menos de 30 minutos (el refresh_token sirve una sola vez).
export async function claveML(env, sid) {
  const t = await env.MP.get('ml:tok:' + sid, 'json'); if (!t) return null;
  if (t.exp && t.exp - Date.now() < 30 * 60000) {
    if (!t.rt) return null;
    try {
      const d = await mlToken(env, { grant_type: 'refresh_token', refresh_token: t.rt });
      Object.assign(t, { at: d.access_token, rt: d.refresh_token || t.rt, exp: Date.now() + (d.expires_in || 21600) * 1000 });
      await env.MP.put('ml:tok:' + sid, JSON.stringify(t));
    } catch (e) { if (t.exp < Date.now()) return null; }
  }
  return t;
}
async function api(t, path, opt) {
  const o = opt || {}, h = { Authorization: 'Bearer ' + t.at, Accept: 'application/json' };
  let body = o.body;
  if (body && !(body instanceof FormData)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
  const r = await fetch(ML_API + path, { method: o.method || (body ? 'POST' : 'GET'), headers: h, body });
  const txt = await r.text(); let d = null; try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = { message: txt }; }
  return { ok: r.ok, status: r.status, d };
}

// ---------- errores de MercadoLibre en castellano simple ----------
export function errores(d) {
  const out = [], causa = (d && (d.cause || d.causes)) || [];
  (Array.isArray(causa) ? causa : []).forEach((c) => {
    if (!c || (c.type && String(c.type).toLowerCase() === 'warning')) return;
    out.push(String(c.message || c.code || '').slice(0, 300));
  });
  if (!out.length && d && (d.message || d.error)) out.push(String(d.message || d.error).slice(0, 300));
  return out.filter(Boolean);
}
export function avisos(d) {
  const causa = (d && (d.cause || d.causes)) || [];
  return (Array.isArray(causa) ? causa : []).filter((c) => c && String(c.type || '').toLowerCase() === 'warning').map((c) => String(c.message || c.code || '').slice(0, 300));
}

// ---------- armado de la publicación (sin red: se prueba aparte) ----------
// b = { titulo, cat, precio, cond, tipo, desc, attrs:[{id, value_id?, value_name?}], talles:[{z, color, q, fila}], stock, sku, guia }
// fotos = [picture ids ya subidos]  ·  up = el vendedor usa User Products
export function armarItems(b, fotos, up) {
  const base = {
    category_id: b.cat, price: Math.round(+b.precio), currency_id: 'ARS', buying_mode: 'buy_it_now',
    condition: b.cond === 'used' ? 'used' : 'new', listing_type_id: ['free', 'gold_special', 'gold_pro'].includes(b.tipo) ? b.tipo : 'gold_special',
    pictures: fotos.map((id) => ({ id })),
  };
  const comunes = (b.attrs || []).filter((a) => a && a.id && (a.value_id || String(a.value_name || '').trim()))
    .map((a) => (a.value_id ? { id: a.id, value_id: String(a.value_id) } : { id: a.id, value_name: String(a.value_name).trim().slice(0, 255) }));
  const sinTalle = (l) => l.filter((a) => !['SIZE', 'SIZE_GRID_ROW_ID', 'SELLER_SKU'].includes(a.id) && !(a.id === 'COLOR' && (b.talles || []).some((t) => t.color)));
  const guia = b.guia ? [{ id: 'SIZE_GRID_ID', value_name: String(b.guia) }] : [];
  const talles = (b.talles || []).filter((t) => t && +t.q > 0);
  const nombre = String(b.titulo || '').trim().slice(0, 60);
  const sku = (t) => (b.sku ? [{ id: 'SELLER_SKU', value_name: String(b.sku + (t && t.z ? '-' + t.z : '')).slice(0, 255) }] : []);
  if (!talles.length) {
    const it = { ...base, available_quantity: Math.max(1, Math.round(+b.stock || 1)), attributes: [...comunes, ...guia, ...sku()] };
    if (up) it.family_name = nombre; else it.title = nombre;
    return [it];
  }
  const delTalle = (t) => [{ id: 'SIZE', value_name: String(t.z).slice(0, 255) }, ...(t.color ? [{ id: 'COLOR', value_name: String(t.color).slice(0, 255) }] : []), ...(t.fila ? [{ id: 'SIZE_GRID_ROW_ID', value_name: String(t.fila) }] : [])];
  if (up) return talles.map((t) => ({ ...base, family_name: nombre, available_quantity: Math.round(+t.q), attributes: [...sinTalle(comunes), ...guia, ...delTalle(t), ...sku(t)] }));
  return [{
    ...base, title: nombre, attributes: [...sinTalle(comunes), ...guia],
    variations: talles.map((t) => ({
      price: base.price, available_quantity: Math.round(+t.q), picture_ids: fotos.slice(),
      attribute_combinations: [{ id: 'SIZE', value_name: String(t.z).slice(0, 255) }, ...(t.color ? [{ id: 'COLOR', value_name: String(t.color).slice(0, 255) }] : [])],
      attributes: [...(t.fila ? [{ id: 'SIZE_GRID_ROW_ID', value_name: String(t.fila) }] : []), ...sku(t)],
    })),
  }];
}
// Lo que se muestra en el borrador: solo los datos que hay que completar (los que maneja Pekeron van aparte).
const PROPIOS = new Set(['SIZE', 'SIZE_GRID_ID', 'SIZE_GRID_ROW_ID', 'SELLER_SKU', 'ITEM_CONDITION', 'EMPTY_GTIN_REASON']);
export function fichaDe(attrs) {
  const l = (Array.isArray(attrs) ? attrs : []).filter((a) => a && a.id && !PROPIOS.has(a.id));
  const pedir = l.filter((a) => {
    const t = a.tags || {};
    if (t.hidden || t.read_only || t.fixed) return false;
    return t.required || t.catalog_required || t.conditional_required || ['BRAND', 'MODEL', 'GENDER', 'COLOR', 'GTIN'].includes(a.id);
  });
  const all = Array.isArray(attrs) ? attrs : [];
  const guia = all.some((a) => a && a.id === 'SIZE_GRID_ID');
  const gtinMotivo = all.find((a) => a && a.id === 'EMPTY_GTIN_REASON');
  return {
    campos: pedir.map((a) => ({
      id: a.id, n: a.name || a.id, tipo: a.value_type || 'string', oblig: !!((a.tags || {}).required || (a.tags || {}).catalog_required),
      vals: (a.values || []).slice(0, 400).map((v) => ({ id: String(v.id), n: v.name })), unidades: (a.allowed_units || []).map((u) => u.id || u.name),
      ayuda: String(a.hint || a.tooltip || '').slice(0, 200), max: a.value_max_length || 255,
    })),
    guia, talle: all.some((a) => a && a.id === 'SIZE'),
    sinCodigo: gtinMotivo ? ((gtinMotivo.values || []).find((v) => /no tiene c[oó]digo/i.test(v.name)) || (gtinMotivo.values || [])[0] || null) : null,
  };
}
// Guía de talles: filas con su id ("guia:fila") y el talle que muestra.
export function filasGuia(ch) {
  return ((ch && ch.rows) || []).map((r) => {
    const a = (r.attributes || []), talle = a.find((x) => /SIZE/.test(x.id) && !/GRID/.test(x.id)) || a[0] || {};
    const v = (talle.values || [])[0] || {};
    return { id: String(r.id), z: String(v.name || v.struct && v.struct.number || '') };
  }).filter((r) => r.id);
}

// ---------- rutas (h = utilidades del index: json, err, esAdmin, tokenDe, urlPermitida, azar, con) ----------
export async function ruta(req, env, path, h) {
  if (path === '/ml/vuelta' && req.method === 'GET') return vuelta(req, env, h);
  if (req.method !== 'POST') return h.err(req, env, 'Método no permitido.', 405);
  const b = await req.json().catch(() => ({}));
  const listo = !!(env.ML_CLIENT_ID && env.ML_CLIENT_SECRET);
  if (!listo && path !== '/ml/estado') return h.err(req, env, 'Todavía no está configurada la aplicación de MercadoLibre de Pekeron.', 503);
  const uid = await h.esAdmin(env, h.tokenDe(req), b.sid);
  if (!uid) return h.err(req, env, 'Solo un administrador de la tienda puede usar MercadoLibre.', 403);
  if (path === '/ml/conectar') {
    if (!h.urlPermitida(b.vuelta, env)) return h.err(req, env, 'Dirección de vuelta no permitida.');
    const state = h.azar(16);
    await env.MP.put('ml:st:' + state, JSON.stringify({ sid: b.sid, uid, vuelta: b.vuelta }), { expirationTtl: 900 });
    const redir = new URL(req.url).origin + '/ml/vuelta';
    return h.json(req, env, { url: ML_AUTH + '?response_type=code&client_id=' + encodeURIComponent(env.ML_CLIENT_ID) + '&state=' + state + '&redirect_uri=' + encodeURIComponent(redir) });
  }
  if (path === '/ml/estado') {
    const t = listo ? await env.MP.get('ml:tok:' + b.sid, 'json') : null;
    const pubs = t ? (await env.MP.get('ml:pub:' + b.sid, 'json')) || {} : {};
    return h.json(req, env, { listo, on: !!t, nick: t ? t.nick : '', up: !!(t && t.up), conn: t ? t.conn : 0, pubs });
  }
  if (path === '/ml/desconectar') { await env.MP.delete('ml:tok:' + b.sid); return h.json(req, env, { ok: true }); }
  const t = await claveML(env, b.sid);
  if (!t) return h.err(req, env, 'Tu cuenta de MercadoLibre se desconectó. Volvé a conectarla en Ajustes → Mi catálogo.', 409, { reconectar: true });
  if (path === '/ml/categorias') {
    const q = String(b.q || '').trim().slice(0, 120); if (!q) return h.json(req, env, { l: [] });
    const r = await api(t, '/sites/' + SITE + '/domain_discovery/search?limit=5&q=' + encodeURIComponent(q));
    const l = (Array.isArray(r.d) ? r.d : []).map((x) => ({ id: x.category_id, n: x.category_name, dom: x.domain_id, domn: x.domain_name }));
    return h.json(req, env, { l });
  }
  if (path === '/ml/ficha') {
    if (!/^MLA\d+$/.test(String(b.cat || ''))) return h.err(req, env, 'Categoría inválida.');
    const [a, c] = await Promise.all([api(t, '/categories/' + b.cat + '/attributes'), api(t, '/categories/' + b.cat)]);
    if (!a.ok) return h.err(req, env, 'No pude leer los datos de esa categoría en MercadoLibre.', 502);
    const f = fichaDe(a.d);
    const camino = ((c.d && c.d.path_from_root) || []).map((x) => x.name).join(' › ');
    return h.json(req, env, { ...f, ruta: camino, dom: (c.d && c.d.settings && c.d.settings.domain_id) || '' });
  }
  if (path === '/ml/guias') {
    const dom = String(b.dom || '').replace(/^MLA-/, '');
    if (!dom) return h.json(req, env, { l: [] });
    const at = [];
    if (b.genero) at.push({ id: 'GENDER', values: [b.generoId ? { id: String(b.generoId) } : { name: String(b.genero) }] });
    if (b.marca) at.push({ id: 'BRAND', values: [{ name: String(b.marca).slice(0, 80) }] });
    const r = await api(t, '/catalog/charts/search', { body: { domain_id: dom, site_id: SITE, seller_id: t.uid, attributes: at } });
    const l = ((r.d && r.d.charts) || []).slice(0, 20).map((ch) => ({ id: String(ch.id), n: (ch.names && (ch.names[SITE] || Object.values(ch.names)[0])) || ('Guía ' + ch.id), tipo: ch.type || '', filas: filasGuia(ch) }));
    return h.json(req, env, { l });
  }
  if (path === '/ml/publicar') return publicar(req, env, h, b, t);
  return h.err(req, env, 'No encontrado.', 404);
}

async function vuelta(req, env, h) {
  const u = new URL(req.url), state = u.searchParams.get('state') || '', code = u.searchParams.get('code') || '';
  const st = state && await env.MP.get('ml:st:' + state, 'json');
  if (!st) return new Response('El link venció. Volvé a la app y tocá "Conectar MercadoLibre" de nuevo.', { status: 400, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  await env.MP.delete('ml:st:' + state);
  if (!code) return Response.redirect(h.con(st.vuelta, 'ml=no'), 302);
  try {
    const d = await mlToken(env, { grant_type: 'authorization_code', code, redirect_uri: u.origin + '/ml/vuelta' });
    let nick = '', up = false;
    try { const me = await fetch(ML_API + '/users/me', { headers: { Authorization: 'Bearer ' + d.access_token } }).then((r) => r.json()); nick = me.nickname || ''; up = (me.tags || []).includes('user_product_seller'); } catch (e) { /* sigue */ }
    await env.MP.put('ml:tok:' + st.sid, JSON.stringify({ at: d.access_token, rt: d.refresh_token || '', exp: Date.now() + (d.expires_in || 21600) * 1000, uid: d.user_id || '', nick, up, conn: Date.now(), por: st.uid }));
    return Response.redirect(h.con(st.vuelta, 'ml=ok'), 302);
  } catch (e) {
    return Response.redirect(h.con(st.vuelta, 'ml=error'), 302);
  }
}

// Foto (data:image/...;base64 o https) → id de foto de MercadoLibre.
async function subirFoto(t, f) {
  let blob;
  if (/^data:image\/(jpeg|png|webp);base64,/.test(f)) {
    const [cab, b64] = f.split(','), bin = atob(b64), a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    blob = new Blob([a], { type: cab.slice(5, cab.indexOf(';')) });
  } else return null;
  const fd = new FormData(); fd.append('file', blob, 'foto.jpg');
  const r = await api(t, '/pictures/items/upload', { body: fd });
  return r.ok && r.d && r.d.id ? r.d.id : null;
}

async function publicar(req, env, h, b, t) {
  const it = b.item || {};
  if (!/^MLA\d+$/.test(String(it.cat || ''))) return h.err(req, env, 'Elegí la categoría de MercadoLibre.');
  if (!String(it.titulo || '').trim()) return h.err(req, env, 'Falta el título.');
  if (!(+it.precio > 0)) return h.err(req, env, 'Falta el precio.');
  const fotos = (Array.isArray(it.fotos) ? it.fotos : []).slice(0, 10);
  if (!fotos.length) return h.err(req, env, 'MercadoLibre pide al menos una foto del producto.');
  const ids = [];
  for (const f of fotos) {
    if (/^[0-9A-Za-z_-]{6,80}$/.test(f)) { ids.push(f); continue; } // ya subida antes
    const id = await subirFoto(t, f); if (id) ids.push(id);
  }
  if (!ids.length) return h.err(req, env, 'MercadoLibre no aceptó las fotos. Probá con otra foto del producto.', 400, { fotos: ids });
  const items = armarItems(it, ids, !!t.up);
  // 1) Validar todas: si alguna tiene problemas no se publica nada.
  const prob = [];
  for (const x of items) {
    const v = await api(t, '/items/validate', { body: x });
    if (!v.ok) errores(v.d).forEach((m) => { if (!prob.includes(m)) prob.push(m); });
  }
  if (prob.length) return h.json(req, env, { ok: false, errores: prob, fotos: ids });
  // 2) Publicar.
  const hechas = [], fallas = [];
  for (const x of items) {
    const r = await api(t, '/items', { body: x });
    if (!r.ok || !r.d || !r.d.id) { errores(r.d).forEach((m) => fallas.push(m)); continue; }
    hechas.push({ id: r.d.id, url: r.d.permalink || '', st: r.d.status || '' });
    if (String(it.desc || '').trim()) await api(t, '/items/' + r.d.id + '/description', { body: { plain_text: String(it.desc).trim().slice(0, 5000) } }).catch(() => null);
  }
  if (hechas.length && it.clave) {
    const pubs = (await env.MP.get('ml:pub:' + b.sid, 'json')) || {};
    pubs[String(it.clave).slice(0, 200)] = { ids: hechas.map((x) => x.id), url: hechas[0].url, at: Date.now() };
    await env.MP.put('ml:pub:' + b.sid, JSON.stringify(pubs));
  }
  return h.json(req, env, { ok: hechas.length > 0, hechas, errores: fallas, fotos: ids });
}
