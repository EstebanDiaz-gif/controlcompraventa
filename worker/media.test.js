// Videos de las historias (media.js) con un R2 y un Firestore simulados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import W from './src/index.js';
import { rango, claveOk, limpiar } from './src/media.js';

const jwt = (uid) => 'h.' + Buffer.from(JSON.stringify({ user_id: uid })).toString('base64url') + '.s';
function r2() {
  const m = new Map();
  return {
    m,
    async put(k, buf, o) { m.set(k, { buf: new Uint8Array(buf), meta: (o && o.customMetadata) || {}, type: o.httpMetadata.contentType }); },
    async head(k) { const x = m.get(k); return x ? { size: x.buf.length, httpMetadata: { contentType: x.type }, httpEtag: '"e"' } : null; },
    async get(k, o) { const x = m.get(k); if (!x) return null; let b = x.buf; if (o && o.range) b = b.slice(o.range.offset, o.range.offset + o.range.length); return { body: b }; },
    async delete(k) { (Array.isArray(k) ? k : [k]).forEach((z) => m.delete(z)); },
    async list(o) { return { objects: [...m.entries()].filter(([k]) => k.startsWith(o.prefix)).map(([key, x]) => ({ key, customMetadata: x.meta })), truncated: false }; },
  };
}
function entorno() {
  const env = { FB_PROJECT: 'p', FB_API_KEY: 'k', ORIGINS: 'https://pekeronapp.com', MEDIA: r2() };
  const roles = { u1: 'admin', u2: 'empleado' };
  globalThis.fetch = async (url, o = {}) => {
    const m = String(url).match(/documents\/stores\/s1\/members\/([^?]+)/);
    if (!m) return new Response('{}', { status: 404 });
    if (((o.headers || {}).Authorization || '') !== 'Bearer ' + jwt(m[1])) return new Response('{}', { status: 403 });
    if (!roles[m[1]]) return new Response('{}', { status: 404 });
    return Response.json({ fields: { role: { stringValue: roles[m[1]] } } });
  };
  return env;
}
const subir = (uid, tipo, bytes) => new Request('https://pagos.test/media/subir?sid=s1', { method: 'POST', headers: { 'Content-Type': tipo, Origin: 'https://pekeronapp.com', ...(uid ? { Authorization: 'Bearer ' + jwt(uid) } : {}) }, body: new Uint8Array(bytes) });

test('rango: pedazos del archivo como los pide el navegador', () => {
  assert.deepEqual(rango('bytes=0-9', 100), { offset: 0, length: 10 });
  assert.deepEqual(rango('bytes=90-', 100), { offset: 90, length: 10 });
  assert.deepEqual(rango('bytes=-20', 100), { offset: 80, length: 20 });
  assert.deepEqual(rango('bytes=50-500', 100), { offset: 50, length: 50 });
  assert.equal(rango('bytes=100-', 100), null);
  assert.equal(rango('cualquier cosa', 100), null);
  assert.equal(claveOk('h/s1/abc123.mp4'), true);
  assert.equal(claveOk('h/s1/../x.mp4'), false);
});

test('subir: solo administradores, formatos permitidos, y se sirve con Range', async () => {
  const env = entorno();
  let r = await W.fetch(subir('u2', 'video/mp4', [1, 2, 3]), env);
  assert.equal(r.status, 403);
  r = await W.fetch(subir('u1', 'video/quicktime', [1, 2, 3]), env);
  assert.equal(r.status, 415);
  r = await W.fetch(subir('u1', 'video/mp4', Array.from({ length: 100 }, (_, i) => i)), env);
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.match(d.key, /^h\/s1\/[a-z0-9]+\.mp4$/); assert.equal(d.url, 'https://pagos.test/media/' + d.key); assert.equal(d.bytes, 100);
  r = await W.fetch(new Request(d.url), env);
  assert.equal(r.status, 200); assert.equal(r.headers.get('Content-Type'), 'video/mp4'); assert.equal(r.headers.get('Accept-Ranges'), 'bytes');
  assert.equal((await r.arrayBuffer()).byteLength, 100);
  r = await W.fetch(new Request(d.url, { headers: { Range: 'bytes=10-19' } }), env);
  assert.equal(r.status, 206); assert.equal(r.headers.get('Content-Range'), 'bytes 10-19/100');
  assert.deepEqual([...new Uint8Array(await r.arrayBuffer())], [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]);
  r = await W.fetch(new Request('https://pagos.test/media/h/s1/noexiste1.mp4'), env);
  assert.equal(r.status, 404);
});

test('borrar: solo los archivos de su tienda', async () => {
  const env = entorno();
  const d = await (await W.fetch(subir('u1', 'image/jpeg', [1, 2]), env)).json();
  const borrar = (uid, body) => new Request('https://pagos.test/media/borrar', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://pekeronapp.com', Authorization: 'Bearer ' + jwt(uid) }, body: JSON.stringify(body) });
  let r = await W.fetch(borrar('u1', { sid: 's1', url: 'https://pagos.test/media/h/otra/abc123.mp4' }), env);
  assert.equal(r.status, 400);
  r = await W.fetch(borrar('u2', { sid: 's1', url: d.url }), env);
  assert.equal(r.status, 403);
  r = await W.fetch(borrar('u1', { sid: 's1', url: d.url }), env);
  assert.equal(r.status, 200); assert.equal(env.MEDIA.m.size, 0);
});

test('limpiar: borra lo que tiene más de 8 días', async () => {
  const env = entorno(), now = Date.now(), D = 86400000;
  await env.MEDIA.put('h/s1/viejo1.mp4', new Uint8Array(1), { httpMetadata: { contentType: 'video/mp4' }, customMetadata: { at: String(now - 9 * D) } });
  await env.MEDIA.put('h/s1/nuevo1.mp4', new Uint8Array(1), { httpMetadata: { contentType: 'video/mp4' }, customMetadata: { at: String(now - 2 * D) } });
  assert.equal(await limpiar(env, now), 1);
  assert.deepEqual([...env.MEDIA.m.keys()], ['h/s1/nuevo1.mp4']);
});

test('sin R2 configurado: avisa en vez de fallar', async () => {
  const env = entorno(); delete env.MEDIA;
  const r = await W.fetch(subir('u1', 'video/mp4', [1]), env);
  assert.equal(r.status, 503);
});
