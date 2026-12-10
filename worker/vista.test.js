import test from 'node:test';
import assert from 'node:assert/strict';
import { vista, vistaImg } from './src/vista.js';
import { _reset } from './src/admin.js';

// Firestore simulado: aGet y aQuery van por fetch.
async function claveSA() {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', k.privateKey)).toString('base64');
  return JSON.stringify({ client_email: 'sa@p.iam', private_key: '-----BEGIN PRIVATE KEY-----\n' + der + '\n-----END PRIVATE KEY-----\n' });
}
async function entorno(docs) {
  _reset();
  const enc = (v) => typeof v === 'number' ? { integerValue: String(v) } : typeof v === 'boolean' ? { booleanValue: v } : { stringValue: String(v) };
  const doc = (path, x) => ({ name: 'projects/p/databases/(default)/documents/' + path, fields: Object.fromEntries(Object.entries(x).map(([k, v]) => [k, enc(v)])) });
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (u.includes('oauth2.googleapis.com')) return new Response(JSON.stringify({ access_token: 't', expires_in: 3600 }), { status: 200 });
    if (u.endsWith(':runQuery')) {
      const q = JSON.parse(o.body).structuredQuery, f = q.where.fieldFilter, campo = f.field.fieldPath, val = Object.values(f.value)[0];
      const par = u.split('/documents/')[1].replace(':runQuery', '');
      const r = Object.entries(docs).filter(([p, x]) => p.startsWith(par + '/' + q.from[0].collectionId + '/') && String(x[campo]) === String(val)).map(([p, x]) => ({ document: doc(p, x) }));
      return new Response(JSON.stringify(r), { status: 200 });
    }
    const p = decodeURIComponent(u.split('/documents/')[1] || '');
    return docs[p] ? new Response(JSON.stringify(doc(p, docs[p])), { status: 200 }) : new Response('{}', { status: 404 });
  };
  return { FB_PROJECT: 'p', FB_SA: await claveSA() };
}
const IMG = 'data:image/jpeg;base64,' + Buffer.from('hola').toString('base64');
const D = {
  'stores/s1/public/info': { name: 'Dominio Alem', slug: 'dominio' },
  'stores/s1/stock/a1': { n: 'Nike Air Force', s: 'NAF1', z: '38', q: 2, pn: 85000, pa: 99000, img: IMG },
  'stores/s1/stock/a2': { n: 'Nike Air Force', s: 'NAF1', z: '40', q: 1, pn: 85000 },
  'stores/s1/stock/a3': { n: 'Topper Rival', s: 'TR', z: '38', q: 0, pn: 40000 },
  'stores/s1/stock/a4': { n: 'Vans Old Skool', s: 'VOS', z: '38', q: 3, pn: 70000, img: IMG }
};
test('vista previa: producto con foto, precio, talles y link al catálogo', async () => {
  const env = await entorno(D);
  const r = await vista(env, new URL('https://w.dev/v?s=s1&d=a1&p=naf1'));
  const h = await r.text();
  assert.match(h, /og:title" content="Nike Air Force"/);
  assert.match(h, /\$85\.000 \(antes \$99\.000\) · Talles 38, 40 · Dominio Alem/);
  assert.match(h, /og:image" content="https:\/\/w\.dev\/v\/img\?s=s1&amp;d=a1/);
  assert.match(h, /https:\/\/pekeronapp\.com\/dominio\?p=naf1/);
  const z = await (await vista(env, new URL('https://w.dev/v?s=s1&z=38&o=https://evil.com'))).text();
  assert.match(z, /Talle 38 · 2 modelos disponibles/);
  assert.match(z, /https:\/\/pekeronapp\.com\/dominio\?talle=38/);
  assert.doesNotMatch(z, /evil/);
  const im = await vistaImg(env, new URL('https://w.dev/v/img?s=s1&d=a1&p=naf1'));
  assert.equal(im.headers.get('Content-Type'), 'image/jpeg'); assert.equal(await im.text(), 'hola');
});
