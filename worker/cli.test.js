// Pruebas del QR para que el cliente sume su compra (Firestore simulado).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ver, reclamar, telKey, gratis, misNumeros } from './src/cli.js';
import { _reset } from './src/admin.js';

const toFs = (v) => {
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toFs(x)])) } };
};
const fromFs = (f) => {
  if ('stringValue' in f) return f.stringValue; if ('booleanValue' in f) return f.booleanValue; if ('integerValue' in f) return +f.integerValue; if ('doubleValue' in f) return f.doubleValue;
  if ('arrayValue' in f) return (f.arrayValue.values || []).map(fromFs);
  if ('mapValue' in f) return Object.fromEntries(Object.entries(f.mapValue.fields || {}).map(([k, x]) => [k, fromFs(x)]));
  return null;
};
async function claveSA() {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', k.privateKey)).toString('base64');
  return JSON.stringify({ client_email: 'sa@p.iam', private_key: '-----BEGIN PRIVATE KEY-----\n' + der + '\n-----END PRIVATE KEY-----\n' });
}
async function entorno(docs) {
  _reset();
  const env = { FB_PROJECT: 'p', FB_SA: await claveSA() };
  globalThis.fetch = async (url, o = {}) => {
    url = String(url);
    if (url.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'AT', expires_in: 3600 });
    if (url.endsWith(':commit')) {
      const res = [];
      for (const w of JSON.parse(o.body).writes) {
        const path = w.update.name.split('/documents/')[1], cur = docs[path] || {};
        Object.assign(cur, fromFs({ mapValue: { fields: w.update.fields || {} } }));
        const tr = (w.updateTransforms || []).map((t) => { cur[t.fieldPath] = (+cur[t.fieldPath] || 0) + +t.increment.integerValue; return { integerValue: String(cur[t.fieldPath]) }; });
        docs[path] = cur; res.push({ transformResults: tr });
      }
      return Response.json({ writeResults: res });
    }
    if (url.endsWith(':runQuery')) {
      const b = JSON.parse(o.body), col = b.structuredQuery.from[0].collectionId, par = url.split('/documents/')[1].replace(':runQuery', '');
      const w = b.structuredQuery.where, fs = w ? (w.compositeFilter ? w.compositeFilter.filters : [w]).map((f) => [f.fieldFilter.field.fieldPath, fromFs(f.fieldFilter.value)]) : [];
      const out = Object.keys(docs).filter((k) => k.startsWith(par + '/' + col + '/') && k.split('/').length === par.split('/').length + 2 && fs.every(([f, v]) => docs[k][f] === v))
        .map((k) => ({ document: { name: 'projects/p/databases/(default)/documents/' + k, fields: toFs(docs[k]).mapValue.fields } }));
      return Response.json(out);
    }
    const m = url.match(/documents\/([^?]+)/);
    if (m) {
      const path = decodeURIComponent(m[1]);
      if (o.method === 'PATCH') { const f = JSON.parse(o.body).fields; docs[path] = Object.assign(docs[path] || {}, fromFs({ mapValue: { fields: f } })); return Response.json({}); }
      if (!(path in docs)) return new Response('{}', { status: 404 });
      return Response.json({ fields: toFs(docs[path]).mapValue.fields });
    }
    return new Response('?', { status: 599 });
  };
  return env;
}
const base = () => ({ 'stores/s1/public/info': { name: 'Kiosco El Faro', color: '#E11D48' }, 'stores/s1/rq/abcDEF234567': { t: 7800, it: ['Gaseosa 2,25 L', 'Alfajor'], at: Date.now(), ex: Date.now() + 864e5, by: 'u1' } });

test('telKey igual que en la app', () => {
  assert.equal(telKey('+54 9 381 555-2190'), '3815552190');
  assert.equal(telKey('0381 155 552190').length, 10);
  assert.equal(telKey('123'), '');
});
test('ver: datos para mostrar', async () => {
  const env = await entorno(base());
  const r = await ver(env, new URL('https://w/cli/rq?s=s1&c=abcDEF234567'), 'https://w');
  assert.equal(r.tienda, 'Kiosco El Faro'); assert.equal(r.t, 7800); assert.equal(r.usado, false); assert.equal(r.color, '#E11D48');
});
test('reclamar: suma la compra a la ficha y no deja usarlo dos veces', async () => {
  const docs = base(); docs['stores/s1/cg/3815552190'] = { n: 'Ana', tel: '381 555 2190', v: 3, g: 10000, f: 1, it: { 'Alfajor': 2 } };
  const env = await entorno(docs);
  const r = await reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'Ana', ap: 'Pérez', tel: '381 555-2190', mk: true }, 'https://w');
  assert.equal(r.ok, true); assert.equal(r.v, 4); assert.equal(r.n, 'Ana');
  const cg = docs['stores/s1/cg/3815552190'];
  assert.equal(cg.v, 4); assert.equal(cg.g, 17800); assert.equal(cg.it['Alfajor'], 3); assert.equal(cg.it['Gaseosa 2,25 L'], 1); assert.equal(cg.n, 'Ana Pérez'); assert.equal(cg.mk, true);
  const m = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 7);
  assert.equal(cg.mv[m], 1); assert.equal(cg.mg[m], 7800);
  assert.ok(docs['stores/s1/rq/abcDEF234567'].us > 0);
  await assert.rejects(reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'Otro', tel: '3815550000' }, 'https://w'), (e) => e.http === 409);
});
test('reclamar: valida datos, código inexistente y vencido', async () => {
  const docs = base(); docs['stores/s1/rq/viejoVIEJO23'] = { t: 100, at: 1, ex: 2 };
  const env = await entorno(docs);
  await assert.rejects(reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'A', tel: '3815552190' }, 'w'), /nombre/);
  await assert.rejects(reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'Ana', tel: '12' }, 'w'), /teléfono/);
  await assert.rejects(reclamar(env, { s: 's1', c: 'noexisteXX22', n: 'Ana', tel: '3815552190' }, 'w'), (e) => e.http === 404);
  await assert.rejects(reclamar(env, { s: 's1', c: 'viejoVIEJO23', n: 'Ana', tel: '3815552190' }, 'w'), (e) => e.http === 410);
});

test('sorteo: la compra con QR da números consecutivos, el gratis es uno por sorteo', async () => {
  const docs = base(); docs['stores/s1/public/sorteo'] = { on: true, premio: 'Combo', dia: 6, hora: '20:00', regla: 'cada', monto: 3000, gratis: true };
  const env = await entorno(docs);
  const v = await ver(env, new URL('https://w/cli/rq?s=s1&c=abcDEF234567'), 'w');
  assert.equal(v.sorteo.on, true); assert.equal(v.sorteo.da, 2);
  const r = await reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'Ana', ap: 'Pérez', tel: '3815552190' }, 'w');
  assert.deepEqual(r.sorteo.nums, ['0001', '0002']);
  const g = await gratis(env, { s: 's1', n: 'Beto', tel: '3815550000' }, 'w');
  assert.deepEqual(g.sorteo.nums, ['0003']);
  await assert.rejects(gratis(env, { s: 's1', n: 'Beto', tel: '381 555 0000' }, 'w'), (e) => e.http === 409 && /0003/.test(e.message));
  const mn = await misNumeros(env, { s: 's1', t: '3815552190' });
  assert.deepEqual(mn.nums, ['0001', '0002']);
  const sem = r.sorteo.sem; assert.equal(docs['stores/s1/sorteo/' + sem].c, 3); assert.equal(docs['stores/s1/snum/' + sem + '-3'].src, 'gratis');
  // ya sorteado: los números nuevos van a la semana siguiente
  docs['stores/s1/sorteo/' + sem].gan = 2; docs['stores/s1/rq/otroCODIGO22'] = { t: 100, it: [], at: Date.now(), ex: Date.now() + 864e5 };
  docs['stores/s1/public/sorteo'].regla = 'compra';
  const r2 = await reclamar(env, { s: 's1', c: 'otroCODIGO22', n: 'Ana', tel: '3815552190' }, 'w');
  assert.notEqual(r2.sorteo.sem, sem); assert.deepEqual(r2.sorteo.nums, ['0001']);
});
test('sorteo de fin de mes y de una sola vez', async () => {
  const docs = base(); docs['stores/s1/public/sorteo'] = { on: true, premio: 'Bici', frec: 'mes', dm: 0, hora: '20:00', regla: 'compra' };
  const env = await entorno(docs);
  const r = await reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'Ana', tel: '3815552190' }, 'w');
  const [y, m, d] = r.sorteo.sem.split('-').map(Number);
  assert.equal(d, new Date(Date.UTC(y, m, 0)).getUTCDate()); assert.match(r.sorteo.cuando, / a las 20 h$/);
  // una sola vez, ya pasó la fecha: no da números
  docs['stores/s1/public/sorteo'] = { on: true, premio: 'TV', frec: 'una', fecha: '2020-01-01', regla: 'compra', gratis: true };
  docs['stores/s1/rq/otroCODIGO22'] = { t: 100, it: [], at: Date.now(), ex: Date.now() + 864e5 };
  const v = await ver(env, new URL('https://w/cli/rq?s=s1&c=otroCODIGO22'), 'w');
  assert.equal(v.sorteo.on, false); assert.equal(v.sorteo.da, 0);
  const r2 = await reclamar(env, { s: 's1', c: 'otroCODIGO22', n: 'Ana', tel: '3815552190' }, 'w');
  assert.equal(r2.sorteo, null);
  await assert.rejects(gratis(env, { s: 's1', n: 'Beto', tel: '3815550000' }, 'w'), (e) => e.http === 404);
});
test('sorteo apagado: la compra no da números', async () => {
  const env = await entorno(base());
  const r = await reclamar(env, { s: 's1', c: 'abcDEF234567', n: 'Ana', tel: '3815552190' }, 'w');
  assert.equal(r.sorteo, null);
  await assert.rejects(gratis(env, { s: 's1', n: 'Beto', tel: '3815550000' }, 'w'), (e) => e.http === 404);
});
