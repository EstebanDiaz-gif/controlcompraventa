// Comprueba en el código que todo lo que escribe el stock pasa por el listener que publica el catálogo resumido.
// (node --test catpub.cableado.test.js)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const app = readFileSync('app.html', 'utf8');
const js = readdirSync('.').filter((f) => f.endsWith('.js') && !f.includes('.test.'));

test('el listener del stock y el de public/info disparan la publicación', () => {
  assert.match(app, /un\.stock=onSnapshot\(collection\(db,'stores',SID,'stock'\),function\(sn\)\{[^]*?CATP\.cambio\(sn\.metadata\.hasPendingWrites\);redrawData\(\)\},sdErr\)/);
  assert.match(app, /un\.pub=onSnapshot\(doc\(db,'stores',SID,'public','info'\),function\(sn\)\{[^]*?CATP\.cambio\(sn\.metadata\.hasPendingWrites\)\}/);
  assert.match(app, /visibilitychange',function\(\)\{if\(document\.visibilityState==='hidden'\)CATP\.ya\(\)\}/);
  assert.match(app, /addEventListener\('online',function\(\)\{CATP\.cambio\(\)\}\)/);
});

test('todas las escrituras del stock son sobre la tienda abierta (la que escucha el listener)', () => {
  const malos = [];
  for (const f of ['app.html', ...js]) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/(?:doc|collection)\(db, *'stores', *([A-Za-z_.()]+), *'stock'/g)) {
      if (m[1] === 'SID' || m[1] === 'X.sid()') continue;
      if (m[1] === 'sid' && (f === 'traspasos.js' || f === 'almacen.js' || f === 'demo.js')) continue;   // sid = X.sid() / la tienda abierta
      malos.push(f + ': ' + m[0]);
    }
  }
  assert.deepEqual(malos, []);
  // en traspasos y almacén, sid siempre sale de X.sid() (la tienda abierta)
  for (const f of ['traspasos.js', 'almacen.js']) {
    const t = readFileSync(f, 'utf8');
    for (const m of t.matchAll(/const sid = ([^,;]+)/g)) assert.equal(m[1].trim(), 'X.sid()', f + ': ' + m[0]);
  }
  // demo.js recibe sid desde app.html, que le pasa SID
  assert.match(app, /cargar(?:Gas|Demo)?\(\{[^}]*db:db,sid:SID|sid:SID/);
});

test('ninguna otra página escribe el stock', () => {
  const html = readdirSync('.').filter((f) => f.endsWith('.html') && f !== 'app.html');
  for (const f of html) {
    const t = readFileSync(f, 'utf8');
    assert.ok(!/(setDoc|updateDoc|deleteDoc|\.set|\.update|\.delete)\([^)]*'stock'/.test(t), f);
  }
});
