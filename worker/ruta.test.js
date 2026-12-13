import test from 'node:test';
import assert from 'node:assert/strict';
import { ruta, recibido } from './src/avisos.js';
import { _reset } from './src/admin.js';

// Firestore simulado (aGet, aQuery, aMerge van por fetch) y KV en memoria.
async function claveSA() {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', k.privateKey)).toString('base64');
  return JSON.stringify({ client_email: 'sa@p.iam', private_key: '-----BEGIN PRIVATE KEY-----\n' + der + '\n-----END PRIVATE KEY-----\n' });
}
const enc = (v) => Array.isArray(v) ? { arrayValue: { values: v.map(enc) } } : v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } }
  : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }) : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) };
const dec = (f) => 'integerValue' in f ? +f.integerValue : 'doubleValue' in f ? f.doubleValue : 'booleanValue' in f ? f.booleanValue : 'stringValue' in f ? f.stringValue
  : 'mapValue' in f ? Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, x]) => [k, dec(x)])) : 'arrayValue' in f ? (f.arrayValue.values || []).map(dec) : null;
async function entorno(docs) {
  _reset();
  const doc = (path, x) => ({ name: 'projects/p/databases/(default)/documents/' + path, fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enc(v)])) });
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (u.includes('oauth2.googleapis.com')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    if (u.endsWith(':runQuery')) {
      const q = JSON.parse(o.body).structuredQuery, f = q.where && q.where.fieldFilter, par = u.split('/documents/')[1].replace(':runQuery', '');
      const r = Object.entries(docs).filter(([p, x]) => p.startsWith(par + '/' + q.from[0].collectionId + '/') && p.split('/').length === par.split('/').length + 2 && (!f || String(x[f.field.fieldPath]) === String(Object.values(f.value)[0]))).map(([p, x]) => ({ document: doc(p, x) }));
      return new Response(JSON.stringify(r), { status: 200 });
    }
    const p = decodeURIComponent((u.split('/documents/')[1] || '').split('?')[0]);
    if (o && o.method === 'PATCH') { const b = JSON.parse(o.body); docs[p] = Object.assign(docs[p] || {}, Object.fromEntries(Object.entries(b.fields).map(([k, x]) => [k, dec(x)]))); return new Response(JSON.stringify(doc(p, docs[p])), { status: 200 }); }
    return docs[p] ? new Response(JSON.stringify(doc(p, docs[p])), { status: 200 }) : new Response('{}', { status: 404 });
  };
  const kv = new Map();
  return { FB_PROJECT: 'p', FB_SA: await claveSA(), MP: { get: async (k) => kv.get(k) || null, put: async (k, v) => { kv.set(k, v); } } };
}
const huella = async (k) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k)))).map((b) => b.toString(16).padStart(2, '0')).join('');
const K = 'ClaveDelCadeteJuan1234567890ab';
test('hoja de ruta: lista los envíos del cadete, guarda la ubicación y marca entregado', async () => {
  const kh = await huella(K), ahora = Date.now();
  const D = {
    'stores/s1/public/info': { name: 'Carnicería El Gaucho' },
    'stores/s1/pedidos/aaaaaaaaaaaa1': { cid: 'juan12345', kh, cad: 'Juan', st: 'camino', at: ahora - 60000, cl: 'Ana', dir: 'Laprida 820', tot: 30000, pago: 'Efectivo', it: [{ n: 'Asado', q: 1.2, w: 1 }], tipo: 'env' },
    'stores/s1/pedidos/bbbbbbbbbbbb2': { cid: 'juan12345', kh, cad: 'Juan', st: 'camino', at: ahora - 30000, cl: 'Beto', dir: 'Mendoza 100', tot: 12000, pag: 12000, it: [], tipo: 'env' },
    'stores/s1/pedidos/cccccccccccc3': { cid: 'juan12345', kh: 'otra', st: 'camino', at: ahora, cl: 'Intruso', it: [], tipo: 'env' },
    'stores/s1/pedidos/dddddddddddd4': { cid: 'pedro1234', kh, st: 'camino', at: ahora, cl: 'De otro cadete', it: [], tipo: 'env' }
  };
  const env = await entorno(D);
  const r = await ruta(env, 's1', 'juan12345', K, 'ver', {});
  assert.deepEqual(r.l.map((x) => x.cl), ['Ana', 'Beto']);
  assert.equal(r.tienda.n, 'Carnicería El Gaucho');
  assert.equal((await ruta(env, 's1', 'juan12345', 'ClaveIncorrecta1234567890', 'ver', {})).l.length, 0);
  await ruta(env, 's1', 'juan12345', K, 'pos', { la: -26.82, lo: -65.22 });
  assert.equal(D['stores/s1/pedidos/aaaaaaaaaaaa1'].cpos.la, -26.82);
  assert.equal(D['stores/s1/pedidos/cccccccccccc3'].cpos, undefined);
  const e = await ruta(env, 's1', 'juan12345', K, 'entregado', { id: 'aaaaaaaaaaaa1' });
  assert.equal(D['stores/s1/pedidos/aaaaaaaaaaaa1'].st, 'rendir');   // no estaba pago: el cadete tiene la plata
  assert.deepEqual(e.l.map((x) => x.cl), ['Beto']); assert.equal(e.hechos, 1); assert.equal(e.rendir, 30000);
  assert.ok((await ruta(env, 's1', 'juan12345', K, 'entregado', { id: 'cccccccccccc3' })).error);
});
test('el cliente avisa que ya lo recibió', async () => {
  const D = { 'stores/s1/pedidos/zzzzzzzzzzzzzzzzzzzz': { src: 'web', tipo: 'env', st: 'camino', tot: 20000, pag: 20000, cl: 'Ana' }, 'stores/s1/pedidos/retiro0000000000000': { src: 'web', tipo: 'ret', st: 'listo' } };
  const env = await entorno(D);
  assert.equal((await recibido(env, 's1', 'zzzzzzzzzzzzzzzzzzzz')).st, 'entregado');
  assert.ok(D['stores/s1/pedidos/zzzzzzzzzzzzzzzzzzzz'].rcb > 0);
  assert.ok((await recibido(env, 's1', 'retiro0000000000000')).error);
});
