// Pruebas de las promos por email (Brevo y Firestore simulados).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { promo, baja, armar, firmaBaja, qrImg, cuponOk, vence, venceTxt } from './src/mail.js';
import { _reset } from './src/admin.js';

const toFs = (v) => {
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(v) };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toFs(x)])) } };
};
async function claveSA() {
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', k.privateKey)).toString('base64');
  return JSON.stringify({ client_email: 'sa@p.iam', private_key: '-----BEGIN PRIVATE KEY-----\n' + der + '\n-----END PRIVATE KEY-----\n' });
}
async function entorno(docs) {
  _reset();
  const kv = new Map(), enviados = [], merges = [], commits = [];
  const env = { FB_PROJECT: 'p', FB_SA: await claveSA(), BREVO_KEY: 'bk', MAIL_FROM: 'promos@pekeronapp.com', MAIL_DIA: '3',
    MP: { get: async (k) => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kv.set(k, v); } } };
  globalThis.fetch = async (url, o = {}) => {
    url = String(url);
    if (url.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'AT', expires_in: 3600 });
    if (url.endsWith(':commit')) { commits.push(...JSON.parse(o.body).writes); return Response.json({}); }
    if (url.includes('api.brevo.com')) { enviados.push(JSON.parse(o.body)); return Response.json({ messageId: 'x' }, { status: 201 }); }
    if (url.endsWith(':runQuery')) {
      const b = JSON.parse(o.body), col = b.structuredQuery.from[0].collectionId, par = url.split('/documents/')[1].replace(':runQuery', '');
      const out = Object.keys(docs).filter((k) => k.startsWith(par + '/' + col + '/') && docs[k].mk === true).map((k) => ({ document: { name: 'projects/p/databases/(default)/documents/' + k, fields: toFs(docs[k]).mapValue.fields } }));
      return Response.json(out);
    }
    const m = url.match(/documents\/([^?]+)/);
    if (m) {
      const path = decodeURIComponent(m[1]);
      if (o.method === 'PATCH') { merges.push({ path, body: JSON.parse(o.body), url }); return Response.json({}); }
      if (!(path in docs)) return new Response('{}', { status: 404 });
      return Response.json({ fields: toFs(docs[path]).mapValue.fields });
    }
    return new Response('?', { status: 599 });
  };
  return { env, kv, enviados, merges, commits };
}
const DOCS = {
  'stores/s1/members/u1': { role: 'admin' }, 'stores/s1/members/u2': { role: 'empleado' },
  'stores/s1/public/info': { name: 'Burger Town', color: '#E11D48' },
  'stores/s1/cr/c1': { n: 'Ana', em: 'ana@mail.com', mk: true },
  'stores/s1/cr/c2': { n: 'Beto', em: 'beto@mail.com', mk: false },
  'stores/s1/cr/c3': { n: 'Caro', em: 'ANA@mail.com', mk: true },
  'stores/s1/cr/c4': { n: 'Dani', em: 'dani@mail.com', mk: true },
  'stores/s1/cr/c5': { n: 'Eli', em: 'eli@mail.com', mk: true },
  'stores/s1/cr/c6': { n: 'Fede', em: 'fede@mail.com', mk: true },
};
const B = { sid: 's1', as: 'Martes 2x1', tx: 'Llevá 2 y pagá 1.\n\nSolo hoy.', link: 'https://pekeronapp.com/burgertown' };

test('solo el administrador manda promos', async () => {
  const { env } = await entorno(DOCS);
  await assert.rejects(promo(env, 'u2', 'e@x.com', B, 'https://w'), /administrador/);
});
test('prueba: le llega solo al administrador', async () => {
  const { env, enviados } = await entorno(DOCS);
  const r = await promo(env, 'u1', 'dueno@x.com', Object.assign({ prueba: 1 }, B), 'https://w');
  assert.equal(r.a, 'dueno@x.com'); assert.equal(enviados.length, 1);
  assert.deepEqual(enviados[0].to, [{ email: 'dueno@x.com' }]); assert.match(enviados[0].subject, /^\[Prueba\]/);
  assert.equal(enviados[0].sender.name, 'Burger Town');
});
test('manda solo a los que aceptaron, sin repetir emails, con tope diario y una vez por día', async () => {
  const { env, enviados, kv } = await entorno(DOCS);
  const r = await promo(env, 'u1', 'dueno@x.com', B, 'https://w');
  assert.equal(r.n, 3); assert.match(r.falta, /quedaron 1/);
  const v = enviados[0].messageVersions; assert.equal(v.length, 3);
  const ems = v.map((x) => x.to[0].email); assert.ok(!ems.includes('beto@mail.com')); assert.equal(ems.filter((e) => /ana@/i.test(e)).length, 1);
  assert.match(v[0].htmlContent, /\/mail\/baja\?s=s1&amp;u=c\d&amp;k=[0-9a-f]{32}/);
  assert.equal(kv.get('mail:d:' + new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10)), '3');
  await assert.rejects(promo(env, 'u1', 'dueno@x.com', B, 'https://w'), /mañana/);
});
test('baja con link válido deja mk en false; con link falso no', async () => {
  const { env, merges } = await entorno(DOCS);
  const k = await firmaBaja(env, 's1:c1');
  const r = await baja(env, new URL('https://w/mail/baja?s=s1&u=c1&k=' + k));
  assert.match(await r.text(), /te dimos de baja/); assert.equal(merges.length, 1);
  assert.match(merges[0].path, /stores\/s1\/cr\/c1$/); assert.equal(merges[0].body.fields.mk.booleanValue, false);
  const r2 = await baja(env, new URL('https://w/mail/baja?s=s1&u=c1&k=' + 'f'.repeat(32)));
  assert.match(await r2.text(), /no es válido/); assert.equal(merges.length, 1);
});
test('el mail escapa lo que escribe el local', () => {
  const h = armar({ as: '<b>x</b>', tx: 'hola <script>', tienda: 'A&B', color: 'red' });
  assert.ok(!h.includes('<script>')); assert.ok(h.includes('A&amp;B')); assert.ok(h.includes('#1D4ED8'));
});

test('cupón con QR: uno por cliente, guardado antes de mandar, y el QR sale en PNG', async () => {
  const { env, enviados, commits, merges } = await entorno(DOCS);
  const r = await promo(env, 'u1', 'dueno@x.com', Object.assign({ cup: 1, dias: 15 }, B), 'https://w');
  assert.equal(r.n, 3); assert.equal(commits.length, 3);
  const cods = commits.map((w) => w.update.name.split('/').pop());
  cods.forEach((c) => assert.ok(cuponOk(c)));
  assert.equal(new Set(cods).size, 3);
  const f = commits[0].update.fields; assert.equal(f.t.stringValue, 'Martes 2x1'); assert.equal(+f.ex.integerValue, vence(15));
  assert.ok(merges.some((m) => /public\/info/.test(m.path) && m.body.fields.cup));
  const v = enviados[0].messageVersions;
  v.forEach((x, i) => { const c = cods[i]; assert.ok(x.htmlContent.includes('/mail/qr?s=s1&amp;c=' + c)); assert.ok(x.htmlContent.includes(c.slice(0, 3) + '-' + c.slice(3))); });
  assert.ok(v[0].htmlContent.includes('Válido hasta ' + venceTxt(vence(15))));
  const png = await qrImg(new URL('https://w/mail/qr?s=s1&c=' + cods[0]));
  assert.equal(png.headers.get('content-type'), 'image/png');
  assert.deepEqual([...new Uint8Array(await png.arrayBuffer()).slice(0, 4)], [137, 80, 78, 71]);
  assert.equal((await qrImg(new URL('https://w/mail/qr?s=s1&c=AAAA0O'))).status, 400);
});
test('prueba con cupón: crea un cupón de prueba que se puede canjear', async () => {
  const { env, enviados, commits } = await entorno(DOCS);
  const r = await promo(env, 'u1', 'dueno@x.com', Object.assign({ cup: 1, prueba: 1 }, B), 'https://w');
  assert.equal(commits.length, 1); assert.equal(commits[0].update.fields.pr.booleanValue, true);
  assert.match(r.c, /^[A-Z2-9]{3}-[A-Z2-9]{3}$/); assert.ok(enviados[0].htmlContent.includes(r.c));
});
test('sin cupón no se crea nada', async () => {
  const { env, enviados, commits } = await entorno(DOCS);
  await promo(env, 'u1', 'dueno@x.com', B, 'https://w');
  assert.equal(commits.length, 0); assert.ok(!enviados[0].messageVersions[0].htmlContent.includes('TU CUPÓN'));
});
test('vence a las 23:59 de Argentina', () => {
  const ahora = Date.UTC(2026, 10, 20, 13, 0, 0); // viernes 20/11 10:00 en Argentina
  assert.equal(new Date(vence(7, ahora)).toISOString(), '2026-11-28T02:59:59.000Z');
  assert.equal(venceTxt(vence(7, ahora)), 'el viernes 27/11');
});

import { resenaMail } from './src/mail.js';
test('reseña por mail: una vez por pedido, solo a quien aceptó mails y con link de Google', async () => {
  const now = Date.now();
  const docs = {
    'stores/s1/public/info': { name: 'Burger Town', grev: 'https://g.page/r/abc/review', color: '#E11D48' },
    'stores/s1/pedidos/AAAAAAAAAAAAAAAA': { st: 'entregado', uid: 'u1', upd: now },
    'stores/s1/pedidos/BBBBBBBBBBBBBBBB': { st: 'entregado', uid: 'u2', upd: now },
    'stores/s1/pedidos/CCCCCCCCCCCCCCCC': { st: 'ok', uid: 'u1', upd: now },
    'stores/s1/cr/u1': { em: 'ana@x.com', n: 'Ana Pérez', mk: true },
    'stores/s1/cr/u2': { em: 'beto@x.com', n: 'Beto', mk: false }
  };
  const E = await entorno(docs);
  assert.equal(await resenaMail(E.env, 's1', 'CCCCCCCCCCCCCCCC', 'https://w'), false);   // todavía no entregado
  assert.equal(await resenaMail(E.env, 's1', 'BBBBBBBBBBBBBBBB', 'https://w'), false);   // no aceptó mails
  assert.equal(await resenaMail(E.env, 's1', 'AAAAAAAAAAAAAAAA', 'https://w'), true);
  assert.equal(await resenaMail(E.env, 's1', 'AAAAAAAAAAAAAAAA', 'https://w'), false);   // ya se mandó
  assert.equal(E.enviados.length, 1);
  const m = E.enviados[0];
  assert.equal(m.to[0].email, 'ana@x.com'); assert.match(m.subject, /Burger Town/);
  assert.match(m.htmlContent, /g\.page\/r\/abc\/review/); assert.match(m.htmlContent, /Dejar mi reseña en Google/); assert.match(m.htmlContent, /mail\/baja/);
  docs['stores/s1/public/info'].rvm = false; docs['stores/s1/pedidos/DDDDDDDDDDDDDDDD'] = { st: 'entregado', uid: 'u3', upd: now }; docs['stores/s1/cr/u3'] = { em: 'c@x.com', mk: true };
  assert.equal(await resenaMail(E.env, 's1', 'DDDDDDDDDDDDDDDD', 'https://w'), false);   // el local lo apagó
});
