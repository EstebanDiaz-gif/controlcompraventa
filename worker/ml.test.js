// Pruebas de MercadoLibre (MercadoLibre y Firestore simulados).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarItems, fichaDe, filasGuia, errores, ruta, claveML } from './src/ml.js';

function kv() {
  const m = new Map();
  return { m, async get(k, t) { const v = m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, async put(k, v) { m.set(k, v); }, async delete(k) { m.delete(k); } };
}
const h = {
  json: (req, env, d, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'Content-Type': 'application/json' } }),
  err: (req, env, msg, status = 400, extra) => new Response(JSON.stringify({ error: msg, ...(extra || {}) }), { status }),
  esAdmin: async (env, tok, sid) => (tok === 'ADM' && sid === 's1' ? 'u1' : ''),
  tokenDe: (req) => (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''),
  urlPermitida: (u) => String(u).startsWith('https://pekeronapp.com/'),
  azar: () => 'ST4TE', con: (u, p) => u + (u.includes('?') ? '&' : '?') + p,
};
const post = (path, body, tok = 'ADM') => new Request('https://w.dev' + path, { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: JSON.stringify(body) });
const base = { titulo: 'Zapatilla urbana negra', cat: 'MLA109027', precio: 45999.6, cond: 'new', tipo: 'gold_special', attrs: [{ id: 'BRAND', value_name: 'Nike' }, { id: 'GENDER', value_id: '339666' }, { id: 'COLOR', value_name: 'Negro' }, { id: 'MODEL', value_name: '' }], sku: 'ZAP-NEG', guia: '463005' };

test('con talles y vendedor clásico: una publicación con variantes', () => {
  const [it, ...resto] = armarItems({ ...base, talles: [{ z: '40', q: 2, fila: '463005:3' }, { z: '41', q: 0 }, { z: '42', q: 1, fila: '463005:5', color: 'Blanco' }] }, ['P1', 'P2'], false);
  assert.equal(resto.length, 0);
  assert.equal(it.title, 'Zapatilla urbana negra'); assert.ok(!('family_name' in it));
  assert.equal(it.price, 46000); assert.equal(it.currency_id, 'ARS'); assert.deepEqual(it.pictures, [{ id: 'P1' }, { id: 'P2' }]);
  assert.equal(it.variations.length, 2, 'el talle sin stock no va');
  assert.deepEqual(it.variations[0].attribute_combinations, [{ id: 'SIZE', value_name: '40' }]);
  assert.deepEqual(it.variations[0].attributes, [{ id: 'SIZE_GRID_ROW_ID', value_name: '463005:3' }, { id: 'SELLER_SKU', value_name: 'ZAP-NEG-40' }]);
  assert.deepEqual(it.variations[1].attribute_combinations, [{ id: 'SIZE', value_name: '42' }, { id: 'COLOR', value_name: 'Blanco' }]);
  assert.ok(it.attributes.some((a) => a.id === 'SIZE_GRID_ID' && a.value_name === '463005'));
  assert.ok(!it.attributes.some((a) => a.id === 'MODEL'), 'los vacíos no van');
  assert.ok(!it.attributes.some((a) => a.id === 'COLOR'), 'el color va en la variante cuando algún talle tiene color');
});

test('con talles y vendedor User Products: una publicación por talle con el mismo family_name', () => {
  const l = armarItems({ ...base, talles: [{ z: '40', q: 2, fila: '463005:3' }, { z: '42', q: 1 }] }, ['P1'], true);
  assert.equal(l.length, 2);
  l.forEach((x) => { assert.equal(x.family_name, 'Zapatilla urbana negra'); assert.ok(!('title' in x)); assert.ok(!x.variations); });
  assert.equal(l[0].available_quantity, 2);
  assert.ok(l[0].attributes.some((a) => a.id === 'SIZE' && a.value_name === '40'));
  assert.ok(l[0].attributes.some((a) => a.id === 'SIZE_GRID_ROW_ID' && a.value_name === '463005:3'));
  assert.ok(l[0].attributes.some((a) => a.id === 'COLOR' && a.value_name === 'Negro'));
  assert.ok(l[1].attributes.some((a) => a.id === 'SELLER_SKU' && a.value_name === 'ZAP-NEG-42'));
});

test('sin talles: una publicación con el stock', () => {
  const [it] = armarItems({ ...base, guia: '', stock: 7, titulo: 'x'.repeat(80) }, ['P1'], false);
  assert.equal(it.available_quantity, 7); assert.equal(it.title.length, 60); assert.ok(!it.variations);
});

test('ficha: pide lo obligatorio y deja afuera lo que maneja Pekeron', () => {
  const f = fichaDe([
    { id: 'BRAND', name: 'Marca', tags: { required: true }, value_type: 'string' },
    { id: 'GENDER', name: 'Género', tags: { required: true }, value_type: 'list', values: [{ id: 339666, name: 'Hombre' }] },
    { id: 'SIZE', name: 'Talle', tags: { required: true } }, { id: 'SIZE_GRID_ID', name: 'Guía', tags: { required: true } },
    { id: 'EMPTY_GTIN_REASON', values: [{ id: 1, name: 'Otra razón' }, { id: 17055160, name: 'El producto no tiene código registrado' }] },
    { id: 'SHOE_MATERIAL', name: 'Material', tags: { hidden: true, required: true } }, { id: 'STYLE', name: 'Estilo', tags: {} },
  ]);
  assert.deepEqual(f.campos.map((c) => c.id), ['BRAND', 'GENDER']);
  assert.deepEqual(f.campos[1].vals, [{ id: '339666', n: 'Hombre' }]);
  assert.equal(f.guia, true); assert.equal(f.talle, true); assert.equal(f.sinCodigo.id, 17055160);
});

test('guía de talles y errores en castellano', () => {
  assert.deepEqual(filasGuia({ rows: [{ id: '463005:1', attributes: [{ id: 'AR_SIZE', values: [{ name: '38 AR' }] }] }] }), [{ id: '463005:1', z: '38 AR' }]);
  assert.deepEqual(errores({ message: 'Validation error', cause: [{ type: 'warning', message: 'w' }, { type: 'error', message: 'Attribute [BRAND] is missing' }] }), ['Attribute [BRAND] is missing']);
  assert.deepEqual(errores({ message: 'invalid_token' }), ['invalid_token']);
});

test('conectar, volver con la clave, renovarla y publicar', async () => {
  const env = { MP: kv(), ML_CLIENT_ID: 'APP1', ML_CLIENT_SECRET: 'SEC' };
  const llamadas = [];
  globalThis.fetch = async (url, o = {}) => {
    url = String(url); llamadas.push([o.method || 'GET', url.replace('https://api.mercadolibre.com', ''), o.body]);
    if (url.endsWith('/oauth/token')) {
      const p = new URLSearchParams(o.body);
      assert.equal(p.get('client_secret'), 'SEC');
      if (p.get('grant_type') === 'authorization_code') { assert.equal(p.get('code'), 'C0DE'); assert.equal(p.get('redirect_uri'), 'https://w.dev/ml/vuelta'); return Response.json({ access_token: 'AT1', refresh_token: 'RT1', expires_in: 21600, user_id: 99 }); }
      assert.equal(p.get('refresh_token'), 'RT1'); return Response.json({ access_token: 'AT2', refresh_token: 'RT2', expires_in: 21600 });
    }
    if (url.endsWith('/users/me')) return Response.json({ nickname: 'ESTEBAN.TEST', tags: ['normal'] });
    if (url.includes('/pictures/items/upload')) { assert.ok(o.body instanceof FormData); return Response.json({ id: '963513-MLA49868862376_052022' }); }
    if (url.endsWith('/items/validate')) { const b = JSON.parse(o.body); return b.attributes.some((a) => a.id === 'BRAND') ? new Response(null, { status: 204 }) : Response.json({ message: 'Validation error', cause: [{ type: 'error', message: 'Falta la marca' }] }, { status: 400 }); }
    if (url.endsWith('/items')) return Response.json({ id: 'MLA123', permalink: 'https://articulo.mercadolibre.com.ar/MLA-123', status: 'active' }, { status: 201 });
    if (url.includes('/description')) return Response.json({ ok: true }, { status: 201 });
    return Response.json({}, { status: 404 });
  };
  // sin permiso
  assert.equal((await ruta(post('/ml/conectar', { sid: 's1', vuelta: 'https://pekeronapp.com/app.html' }, 'OTRO'), env, '/ml/conectar', h)).status, 403);
  const c = await (await ruta(post('/ml/conectar', { sid: 's1', vuelta: 'https://pekeronapp.com/app.html' }), env, '/ml/conectar', h)).json();
  assert.match(c.url, /^https:\/\/auth\.mercadolibre\.com\.ar\/authorization\?response_type=code&client_id=APP1&state=ST4TE&redirect_uri=https%3A%2F%2Fw\.dev%2Fml%2Fvuelta$/);
  const v = await ruta(new Request('https://w.dev/ml/vuelta?code=C0DE&state=ST4TE'), env, '/ml/vuelta', h);
  assert.equal(v.status, 302); assert.equal(v.headers.get('Location'), 'https://pekeronapp.com/app.html?ml=ok');
  const tok = await env.MP.get('ml:tok:s1', 'json'); assert.equal(tok.at, 'AT1'); assert.equal(tok.nick, 'ESTEBAN.TEST'); assert.equal(tok.up, false);
  // el link no se puede usar dos veces
  assert.equal((await ruta(new Request('https://w.dev/ml/vuelta?code=C0DE&state=ST4TE'), env, '/ml/vuelta', h)).status, 400);
  // la clave por vencer se renueva sola
  tok.exp = Date.now() + 60000; await env.MP.put('ml:tok:s1', JSON.stringify(tok));
  assert.equal((await claveML(env, 's1')).at, 'AT2'); assert.equal((await env.MP.get('ml:tok:s1', 'json')).rt, 'RT2');
  // falta un dato: no se publica nada
  const item = { titulo: 'Zapatilla urbana', cat: 'MLA109027', precio: 45000, fotos: ['data:image/jpeg;base64,/9j/AA=='], talles: [{ z: '40', q: 1 }], clave: 'zapatilla urbana' };
  const r1 = await (await ruta(post('/ml/publicar', { sid: 's1', item }), env, '/ml/publicar', h)).json();
  assert.equal(r1.ok, false); assert.deepEqual(r1.errores, ['Falta la marca']); assert.deepEqual(r1.fotos, ['963513-MLA49868862376_052022']);
  assert.ok(!llamadas.some((x) => x[1] === '/items'));
  // completo: se publica (reusa la foto ya subida) y queda anotado
  const n0 = llamadas.filter((x) => x[1].includes('/pictures')).length;
  const r2 = await (await ruta(post('/ml/publicar', { sid: 's1', item: { ...item, fotos: r1.fotos, desc: 'Cuero sintético', attrs: [{ id: 'BRAND', value_name: 'Genérica' }] } }), env, '/ml/publicar', h)).json();
  assert.equal(r2.ok, true); assert.equal(r2.hechas[0].id, 'MLA123');
  assert.equal(llamadas.filter((x) => x[1].includes('/pictures')).length, n0, 'no vuelve a subir la foto');
  assert.ok(llamadas.some((x) => x[1] === '/items/MLA123/description' && JSON.parse(x[2]).plain_text === 'Cuero sintético'));
  const est = await (await ruta(post('/ml/estado', { sid: 's1' }), env, '/ml/estado', h)).json();
  assert.equal(est.on, true); assert.equal(est.pubs['zapatilla urbana'].url, 'https://articulo.mercadolibre.com.ar/MLA-123');
  // desconectar
  await ruta(post('/ml/desconectar', { sid: 's1' }), env, '/ml/desconectar', h);
  const r3 = await ruta(post('/ml/categorias', { sid: 's1', q: 'zapatilla' }), env, '/ml/categorias', h);
  assert.equal(r3.status, 409);
});

test('sin la aplicación configurada avisa', async () => {
  const env = { MP: kv() };
  const est = await (await ruta(post('/ml/estado', { sid: 's1' }), env, '/ml/estado', h)).json();
  assert.equal(est.listo, false); assert.equal(est.on, false);
  assert.equal((await ruta(post('/ml/conectar', { sid: 's1', vuelta: 'https://pekeronapp.com/app.html' }), env, '/ml/conectar', h)).status, 503);
});
