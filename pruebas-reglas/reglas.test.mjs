// Reglas de Firestore de Gestión en el emulador oficial (fase 4.1).
// Proyecto "demo-…": el emulador no se conecta con ningún proyecto real.
// REGLAS = archivo a probar (firestore.rules = paso A; el workflow genera el paso B). PASO = 'A' | 'B'.
import test, { before, after, beforeEach } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, deleteDoc, collection } from 'firebase/firestore';

const PASO = process.env.PASO || 'A';
const REGLAS = process.env.REGLAS || '../firestore.rules';
let env;
const S = 'tienda1', ALM = 'almacen1', APAGADA = 'tienda2';

const cab = (o = {}) => Object.assign({ v: 1, n: 1, ni: 1, hd: ['a'], hi: ['b'], count: 1, at: 1766000000000, q: false, on: true, ih: 'x1' }, o);
const datos = { v: 1, p: [{ k: 'remera', n: 'Remera', pn: 9000, z: ['M'] }] };
const fotos = { v: 1, f: [{ k: 'remera', f: 'data:image/webp;base64,AAAA' }] };

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-pekeron-reglas', firestore: { rules: readFileSync(REGLAS, 'utf8'), host: '127.0.0.1', port: 8080 } });
});
after(async () => { await env?.cleanup(); });
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const [sid, info] of [[S, { enabled: true, name: 'Tienda' }], [ALM, { enabled: true, alm: true }], [APAGADA, { enabled: false }]]) {
      await setDoc(doc(db, `stores/${sid}`), { owner: 'admin1' });
      await setDoc(doc(db, `stores/${sid}/public/info`), info);
      await setDoc(doc(db, `stores/${sid}/members/admin1`), { role: 'admin' });
      await setDoc(doc(db, `stores/${sid}/members/emp1`), { role: 'empleado' });
      await setDoc(doc(db, `stores/${sid}/stock/remera|M`), { n: 'Remera', z: 'M', q: 3, pn: 9000, c: 4000 });
      await setDoc(doc(db, `stores/${sid}/costos/remera|M`), { c: 4000 });
    }
    await setDoc(doc(db, `stores/${S}/public/cat`), cab());
    await setDoc(doc(db, `stores/${S}/public/cat_d0`), datos);
    await setDoc(doc(db, `stores/${S}/public/cat_d1`), datos);
  });
});
const anon = () => env.unauthenticatedContext().firestore();
const como = (uid) => env.authenticatedContext(uid).firestore();

// ---------- Catálogo resumido ----------
test('cualquiera lee el resumen', async () => {
  await assertSucceeds(getDoc(doc(anon(), `stores/${S}/public/cat`)));
  await assertSucceeds(getDoc(doc(anon(), `stores/${S}/public/cat_d0`)));
});
test('un empleado publica cabecera y bloques con los campos permitidos', async () => {
  const db = como('emp1');
  await assertSucceeds(setDoc(doc(db, `stores/${S}/public/cat_d0`), datos));
  await assertSucceeds(setDoc(doc(db, `stores/${S}/public/cat_i0`), fotos));
  await assertSucceeds(setDoc(doc(db, `stores/${S}/public/cat`), cab({ n: 2, hd: ['a', 'c'] })));
  await assertSucceeds(setDoc(doc(db, `stores/${S}/public/cat`), cab({ on: false, count: 0 })));
});
test('el administrador también publica', async () => {
  await assertSucceeds(setDoc(doc(como('admin1'), `stores/${S}/public/cat`), cab()));
});
test('no se puede agregar un campo extra (por ejemplo, costo) a la cabecera ni a los bloques', async () => {
  const db = como('emp1');
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), cab({ c: 4000 })));
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat_d0`), Object.assign({ costos: [4000] }, datos)));
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat_i0`), Object.assign({ extra: 1 }, fotos)));
});
test('la cabecera exige tipos y tamaños coherentes', async () => {
  const db = como('emp1');
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), cab({ n: 2 })));            // hd con 1 hash
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), cab({ n: 0, hd: [] })));
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), cab({ v: 2 })));
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), cab({ q: 'si' })));
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), cab({ ih: 'x'.repeat(40) })));
  const { on, ...sinOn } = cab();
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat`), sinOn));
});
test('solo nombres de documento del resumen (no cat_x, no info)', async () => {
  const db = como('emp1');
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat_x0`), datos));
  await assertFails(setDoc(doc(db, `stores/${S}/public/cat_d0000`), datos));
  await assertFails(setDoc(doc(db, `stores/${S}/public/info`), { enabled: false }));
  await assertFails(setDoc(doc(db, `stores/${S}/public/lista_d0`), datos));
});
test('el empleado borra bloques sobrantes pero no la cabecera', async () => {
  const db = como('emp1');
  await assertSucceeds(deleteDoc(doc(db, `stores/${S}/public/cat_d1`)));
  await assertFails(deleteDoc(doc(db, `stores/${S}/public/cat`)));
  await assertSucceeds(deleteDoc(doc(como('admin1'), `stores/${S}/public/cat`)));
});
test('sin cuenta, o con cuenta de otra tienda, no se puede publicar ni borrar', async () => {
  await assertFails(setDoc(doc(anon(), `stores/${S}/public/cat_d0`), datos));
  await assertFails(setDoc(doc(como('intruso'), `stores/${S}/public/cat`), cab()));
  await assertFails(deleteDoc(doc(como('intruso'), `stores/${S}/public/cat_d1`)));
  // empleado de otra tienda
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `stores/${APAGADA}/members/ajeno`), { role: 'admin' }));
  await assertFails(setDoc(doc(como('ajeno'), `stores/${S}/public/cat_d0`), datos));
});

// ---------- Stock y costos ----------
test('costos: nunca sin cuenta', async () => {
  await assertFails(getDoc(doc(anon(), `stores/${S}/costos/remera|M`)));
  await assertFails(getDocs(collection(anon(), `stores/${S}/costos`)));
  await assertSucceeds(getDoc(doc(como('emp1'), `stores/${S}/costos/remera|M`)));
});
test('stock: el equipo siempre lo lee; almacén y catálogo apagado nunca son públicos', async () => {
  await assertSucceeds(getDocs(collection(como('emp1'), `stores/${S}/stock`)));
  await assertFails(getDocs(collection(anon(), `stores/${ALM}/stock`)));
  await assertFails(getDocs(collection(anon(), `stores/${APAGADA}/stock`)));
});
if (PASO === 'A') {
  test('paso A: el stock de una tienda con catálogo sigue público (catálogos existentes)', async () => {
    await assertSucceeds(getDocs(collection(anon(), `stores/${S}/stock`)));
  });
} else {
  test('paso B: el stock ya no es público aunque el catálogo esté activado', async () => {
    await assertFails(getDocs(collection(anon(), `stores/${S}/stock`)));
    await assertFails(getDoc(doc(anon(), `stores/${S}/stock/remera|M`)));
    await assertFails(getDocs(collection(como('intruso'), `stores/${S}/stock`)));
    await assertSucceeds(getDoc(doc(anon(), `stores/${S}/public/cat_d0`)));
  });
}

// ---------- Fase 4.2: autorización de la cuenta del marketplace en feria/{sid} ----------
const feriaDoc = (o = {}) => Object.assign({ slug: 'tienda', prov: 'Tucumán', loc: 'Yerba Buena', cat: 'ropa', at: 1766000000000 }, o);
test('vínculo: solo un administrador guarda o borra la autorización (fu/fg/fa)', async () => {
  await assertSucceeds(setDoc(doc(como('admin1'), `feria/${S}`), feriaDoc()));
  await assertSucceeds(setDoc(doc(como('admin1'), `feria/${S}`), feriaDoc({ fu: 'uidMarketplace123', fg: 'ABCDEFGHJKLMNPQR', fa: 1766000000001 })));
  await assertFails(setDoc(doc(como('emp1'), `feria/${S}`), feriaDoc({ fu: 'uidIntruso', fg: 'X', fa: 1 })));
  await assertFails(setDoc(doc(como('intruso'), `feria/${S}`), feriaDoc({ fu: 'uidIntruso', fg: 'X', fa: 1 })));
  await assertFails(setDoc(doc(anon(), `feria/${S}`), feriaDoc({ fu: 'uidIntruso' })));
  await assertSucceeds(setDoc(doc(como('admin1'), `feria/${S}`), feriaDoc()));          // desconectar: sin fu/fg
});
test('vínculo: tipos y tamaños de la autorización', async () => {
  const db = como('admin1');
  await assertFails(setDoc(doc(db, `feria/${S}`), feriaDoc({ fu: '' })));
  await assertFails(setDoc(doc(db, `feria/${S}`), feriaDoc({ fu: 'x'.repeat(129) })));
  await assertFails(setDoc(doc(db, `feria/${S}`), feriaDoc({ fg: 'x'.repeat(41) })));
  await assertFails(setDoc(doc(db, `feria/${S}`), feriaDoc({ fa: 'hoy' })));
  await assertFails(setDoc(doc(db, `feria/${S}`), feriaDoc({ otro: 1 })));
});
test('vínculo: el servidor verifica el rol leyendo el miembro con el token del propio usuario', async () => {
  await assertSucceeds(getDoc(doc(como('admin1'), `stores/${S}/members/admin1`)));
  await assertSucceeds(getDoc(doc(como('emp1'), `stores/${S}/members/emp1`)));        // ve que es empleado: el servidor lo rechaza
  await assertFails(getDoc(doc(como('emp1'), `stores/${S}/members/admin1`)));
  await assertFails(getDoc(doc(como('intruso'), `stores/${S}/members/admin1`)));
  await assertFails(getDoc(doc(anon(), `stores/${S}/members/admin1`)));
  await assertSucceeds(getDoc(doc(anon(), `feria/${S}`)));                              // la autorización es pública (solo un uid)
});
test('fase 4.4: cualquier miembro marca el cambio de catálogo (ca) y nada más', async () => {
  await assertSucceeds(setDoc(doc(como('admin1'), `feria/${S}`), feriaDoc({ fu: 'uidMarketplace123', fg: 'ABCDEFGHJKLMNPQR', fa: 1, ca: 1 })));
  await assertSucceeds(setDoc(doc(como('emp1'), `feria/${S}`), { ca: Date.now() }, { merge: true }));   // el empleado que publicó
  await assertFails(setDoc(doc(como('emp1'), `feria/${S}`), { ca: Date.now(), fu: 'uidIntruso' }, { merge: true }));
  await assertFails(setDoc(doc(como('emp1'), `feria/${S}`), { ca: 'ahora' }, { merge: true }));
  await assertFails(setDoc(doc(como('emp1'), `feria/${S}`), { ca: Date.now(), loc: 'Otra' }, { merge: true }));
  await assertFails(setDoc(doc(como('intruso'), `feria/${S}`), { ca: Date.now() }, { merge: true }));
  await assertFails(setDoc(doc(anon(), `feria/${S}`), { ca: Date.now() }, { merge: true }));
  // si la tienda no está en el marketplace, marcar ca no la agrega
  await assertFails(setDoc(doc(como('emp1'), 'feria/otraTienda'), { ca: Date.now() }, { merge: true }));
  await assertFails(setDoc(doc(como('admin1'), `feria/${S}`), feriaDoc({ ca: 'x' })));
});

// ---------- Finanzas 360 (agregado opcional, fase 5) ----------
import { serverTimestamp, updateDoc } from 'firebase/firestore';
const finPrep = async (on = true) => env.withSecurityRulesDisabled(async (c) => {
  const db = c.firestore();
  if (on !== null) await setDoc(doc(db, `stores/${S}/billing/fin`), { on });
  await setDoc(doc(db, `stores/${S}/fincta/caja`), { id: 'caja', n: 'Caja', tipo: 'caja', act: true });
  await setDoc(doc(db, `stores/${S}/fincta/banco`), { id: 'banco', n: 'Banco', tipo: 'banco', act: true });
});
const mov = (o = {}) => Object.assign({ id: 'm1', t: 'egr', c: 150000, cta: 'caja', f: '2026-12-29', m: '2026-12', det: 'Luz', por: 'admin1', pn: 'Admin', at: serverTimestamp() }, o);
const ponerMov = (uid, m) => setDoc(doc(como(uid), `stores/${S}/finmov/${m.id}`), m);

test('finanzas: sin habilitar por Pekeron, el administrador no puede guardar nada', async () => {
  await finPrep(null);
  await assertFails(ponerMov('admin1', mov()));
  await assertFails(setDoc(doc(como('admin1'), `stores/${S}/fin/cfg`), { on: true }));
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), `stores/${S}/billing/fin`), { on: false }));
  await assertFails(ponerMov('admin1', mov()));
});
test('finanzas: el dueño de la tienda no puede habilitarse solo (billing/fin)', async () => {
  await assertFails(setDoc(doc(como('admin1'), `stores/${S}/billing/fin`), { on: true }));
  await assertFails(setDoc(doc(como('admin1'), `stores/${S}/billing/fin`), { on: true, paidPlan: null, paidUntilMs: null, unlimited: false, activeUntil: new Date(), chosenPlan: 'inicial' }));
});
test('finanzas: habilitado, el administrador guarda movimientos válidos y un empleado no', async () => {
  await finPrep();
  await assertSucceeds(ponerMov('admin1', mov()));
  await assertSucceeds(ponerMov('admin1', mov({ id: 'a1', t: 'aj', c: -5000 })));
  await assertSucceeds(ponerMov('admin1', mov({ id: 't1', t: 'trf', cta2: 'banco' })));
  await assertSucceeds(getDoc(doc(como('admin1'), `stores/${S}/finmov/m1`)));
  await assertFails(ponerMov('emp1', mov({ id: 'e1', por: 'emp1' })));
  await assertFails(getDoc(doc(como('emp1'), `stores/${S}/finmov/m1`)));
  await assertFails(getDoc(doc(como('emp1'), `stores/${S}/fincta/caja`)));
});
test('finanzas: movimientos mal formados se rechazan', async () => {
  await finPrep();
  for (const m of [mov({ c: 1500.5 }), mov({ c: -10 }), mov({ t: 'aj', c: 0 }), mov({ t: 'xx' }), mov({ cta: 'noexiste' }), mov({ por: 'otro' }), mov({ at: new Date(2020, 0, 1) }),
    mov({ m: '2026-11' }), mov({ f: '29/12/2026' }), mov({ t: 'trf', cta2: 'caja' }), mov({ t: 'trf' }), mov({ cta2: 'banco' }), mov({ extra: 1 })]) {
    await assertFails(ponerMov('admin1', m));
  }
  await assertFails(setDoc(doc(como('admin1'), `stores/${S}/finmov/m1`), mov({ id: 'otro' }))); // el id adentro no coincide con el documento
});
test('finanzas: los movimientos no se editan ni se borran; se anulan una sola vez', async () => {
  await finPrep();
  await assertSucceeds(ponerMov('admin1', mov()));
  const r = doc(como('admin1'), `stores/${S}/finmov/m1`);
  await assertFails(updateDoc(r, { c: 1 }));
  await assertFails(deleteDoc(r));
  await assertFails(ponerMov('admin1', mov())); // pisarlo con el mismo id
  await assertFails(ponerMov('admin1', mov({ id: 'rev-nada', t: 'rev', rev: 'nada' })));
  await assertFails(ponerMov('admin1', mov({ id: 'rev-x', t: 'rev', rev: 'm1' })));
  await assertSucceeds(ponerMov('admin1', mov({ id: 'rev-m1', t: 'rev', rev: 'm1' })));
  await assertFails(ponerMov('admin1', mov({ id: 'rev-m1', t: 'rev', rev: 'm1' })));
  await assertFails(ponerMov('admin1', mov({ id: 'rev-rev-m1', t: 'rev', rev: 'rev-m1' })));
});
test('finanzas: cuentas y configuración solo del administrador; las cuentas no se borran', async () => {
  await finPrep();
  const a = como('admin1');
  await assertSucceeds(setDoc(doc(a, `stores/${S}/fincta/mp`), { id: 'mp', n: 'Mercado Pago', tipo: 'mp', act: true, orden: 2, por: 'admin1', at: serverTimestamp() }));
  await assertSucceeds(updateDoc(doc(a, `stores/${S}/fincta/mp`), { act: false }));
  await assertFails(updateDoc(doc(a, `stores/${S}/fincta/mp`), { id: 'otro' }));
  await assertFails(deleteDoc(doc(a, `stores/${S}/fincta/mp`)));
  await assertFails(setDoc(doc(a, `stores/${S}/fincta/x`), { id: 'y', n: 'X' }));
  await assertFails(setDoc(doc(como('emp1'), `stores/${S}/fincta/z`), { id: 'z', n: 'Z' }));
  await assertSucceeds(setDoc(doc(a, `stores/${S}/fin/cfg`), { on: true, ini: '2026-12-29', map: { ef: 'caja' } }));
  await assertFails(getDoc(doc(como('emp1'), `stores/${S}/fin/cfg`)));
  await assertFails(setDoc(doc(como('emp1'), `stores/${S}/fin/cfg`), { on: false }));
});
test('finanzas: el propietario de Pekeron sigue pudiendo crear la prueba gratis del negocio (access)', async () => {
  await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'stores/nueva'), { owner: 'dueno9' }));
  await assertSucceeds(setDoc(doc(como('dueno9'), 'stores/nueva/billing/access'), { paidPlan: null, paidUntilMs: null, unlimited: false, activeUntil: new Date(Date.now() + 86400000), chosenPlan: 'inicial' }));
});
