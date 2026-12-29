// node --test catpub.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { armar, planear, unir, bytes, crearPublicador, LIM_DATOS, LIM_FOTOS } from './catpub.js';

const foto = (n) => 'data:image/webp;base64,' + 'A'.repeat(n);
const stock = [
  { n: 'Zapatilla Run', s: 'ZR1', z: '38', q: 2, pn: 50000, pm: 42000, c: 30000, cat: 'Calzado', img: foto(100), pxn: 'Proveedor SA' },
  { n: 'Zapatilla Run', s: 'ZR1', z: '40', q: 0, pn: 50000, c: 30000 },
  { n: 'Zapatilla Run', s: 'ZR1', z: '39', q: 5, pn: 50000, c: 30000 },
  { n: 'Remera', z: 'M', q: 1, pn: 9000, c: 4000 },
  { n: 'Oculta', q: 3, pn: 1000, oh: true },
  { n: 'Sin precio', q: 3 },
  { n: 'Agotada', q: 0, pn: 100 },
  { n: 'Solo local', q: 4, pn: 700, nf: true },
  { n: 'Demo', q: 4, pn: 700, demo: 1 },
];

test('el resumen no lleva costo, proveedor ni cantidades exactas por defecto', () => {
  const r = armar(stock);
  const txt = JSON.stringify(r);
  assert.ok(!/"c":|30000|Proveedor|"q":|"zq"/.test(txt));
  const z = r.productos.find((p) => p.k === 'zr1');
  assert.deepEqual(z.z, ['38', '39']);          // el 40 no tiene stock
  assert.equal(z.u, undefined);                  // 7 unidades: no son "últimas"
  assert.equal(r.productos.find((p) => p.k === 'remera').u, 1);
  assert.deepEqual(r.productos.map((p) => p.k).sort(), ['demo', 'remera', 'solo local', 'zr1']);
  assert.equal(r.productos.find((p) => p.k === 'demo').dm, 1);
  assert.equal(r.productos.find((p) => p.k === 'solo local').nf, 1);
  assert.ok(r.fotos.zr1);
});

test('con cantidades activadas se publican el total y cada talle', () => {
  const z = armar(stock, { cantidades: true }).productos.find((p) => p.k === 'zr1');
  assert.equal(z.q, 7); assert.deepEqual(z.zq, [2, 5]); assert.equal(z.u, undefined);
});

test('solo se reescribe el bloque que cambió', () => {
  const base = Array.from({ length: 4000 }, (_, i) => ({ n: 'Producto ' + i, q: 3, pn: 1000 + i, d: 'x'.repeat(120) }));
  const p1 = planear(armar(base), null, 1);
  assert.ok(p1.cabecera.n > 1, 'con 4000 productos hay varios bloques');
  for (const [, d] of p1.escribir) assert.ok(bytes(d) <= LIM_DATOS + 1000);
  const base2 = base.map((x, i) => (i === 17 ? Object.assign({}, x, { pn: 1 }) : x));
  const p2 = planear(armar(base2), p1.cabecera, 2);
  assert.equal(p2.escribir.length, 1);
  assert.match(p2.escribir[0][0], /^cat_d\d+$/);
  const p3 = planear(armar(base), p1.cabecera, 3);
  assert.equal(p3.cambios, false);
});

test('una venta que no agota un talle no genera escrituras (cantidades ocultas)', () => {
  const a = planear(armar(stock), null, 1);
  const vendido = stock.map((x) => (x.z === '39' ? Object.assign({}, x, { q: 4 }) : x));
  assert.equal(planear(armar(vendido), a.cabecera, 2).cambios, false);
});

test('las fotos se reparten en bloques por debajo de 1 MiB', () => {
  const muchas = Array.from({ length: 60 }, (_, i) => ({ n: 'F' + i, q: 1, pn: 10, img: foto(100000) }));
  const p = planear(armar(muchas), null, 1);
  assert.ok(p.cabecera.ni >= 8);
  for (const [id, d] of p.escribir) if (id.startsWith('cat_i')) assert.ok(bytes(d) <= LIM_FOTOS + 1000, id);
  assert.equal(p.omitidas, 0);
  const lista = unir(p.cabecera, p.escribir.filter(([id]) => id.startsWith('cat_d')).map(([, d]) => d), p.escribir.filter(([id]) => id.startsWith('cat_i')).map(([, d]) => d));
  assert.equal(lista.length, 60);
  assert.ok(lista.every((x) => x.img));
});

test('si el catálogo se achica se borran los bloques que sobran', () => {
  const muchas = Array.from({ length: 60 }, (_, i) => ({ n: 'F' + i, q: 1, pn: 10, img: foto(100000) }));
  const a = planear(armar(muchas), null, 1);
  const b = planear(armar(muchas.slice(0, 2)), a.cabecera, 2);
  assert.ok(b.borrar.length > 0);
  assert.ok(b.borrar.every((id) => /^cat_i\d+$/.test(id)));
});

test('el publicador lee la cabecera solo si hay algo nuevo y escribe solo lo que cambió', async () => {
  const escritos = [], leidas = [];
  let st = stock.slice(), on = true, publicada = null;
  const P = crearPublicador({ espera: 5, listo: () => true, encendido: () => on, stock: () => st, info: () => ({ name: 'T', enabled: on }), opciones: () => ({}),
    leerCabecera: () => { leidas.push(1); return Promise.resolve(publicada); },
    escribir: (docs) => { escritos.push(docs.map((d) => d[0])); publicada = docs.at(-1)[1]; return Promise.resolve(); } });
  const espera = () => new Promise((r) => setTimeout(r, 25));
  P.cambio(); P.cambio(); await espera();
  assert.equal(leidas.length, 1); assert.equal(escritos.length, 1, 'junta los cambios seguidos');
  assert.equal(escritos[0].at(-1), 'cat', 'la cabecera va al final');
  assert.equal(publicada.on, true); assert.ok(publicada.ih);
  P.cambio(); await espera();
  assert.equal(leidas.length, 1, 'sin cambios no lee ni escribe'); assert.equal(escritos.length, 1);
  st = st.map((x) => (x.z === '39' ? Object.assign({}, x, { q: 4 }) : x)); P.cambio(); await espera();
  assert.equal(escritos.length, 1, 'una venta que no agota el talle no escribe nada');
  st = st.concat([{ n: 'Nuevo', q: 1, pn: 5 }]); P.cambio(); await espera();
  assert.equal(escritos.length, 2); assert.equal(leidas.length, 2);
  on = false; P.cambio(); await espera();
  assert.equal(escritos.length, 3, 'al apagar el catálogo publica la cabecera apagada');
  assert.equal(publicada.on, false); assert.equal(publicada.count, 0);
});

test('una tienda que nunca activó el catálogo no escribe nada', async () => {
  let escrituras = 0;
  const P = crearPublicador({ espera: 5, listo: () => true, encendido: () => false, stock: () => stock, info: () => ({}), opciones: () => ({}),
    leerCabecera: () => Promise.resolve(null), escribir: () => { escrituras++; return Promise.resolve(); } });
  P.cambio(); await new Promise((r) => setTimeout(r, 25));
  assert.equal(escrituras, 0);
});

test('el cobro con Mercado Pago calcula igual con el resumen que con el stock', async () => {
  const { gruposResumen, gruposStock, calcularPedido } = await import('./pedido.js');
  const r = armar(stock.map((x, i) => Object.assign({ id: 'id' + i }, x)));
  assert.equal(r.productos.find((p) => p.k === 'zr1').i, 'id0', 'lleva el id de la ficha con foto');
  const G1 = gruposResumen([r.productos]);
  const G0 = gruposStock(stock.map((x, i) => ({ id: 'id' + i, x })));
  const items = [{ k: 'zr1', z: '39', q: 2 }, { k: 'remera', z: 'M', q: 1 }];
  const a = calcularPedido({ items, G: G0, info: {}, promos: [], now: 1 });
  const b = calcularPedido({ items, G: G1, info: {}, promos: [], now: 1 });
  assert.equal(a.ok, true); assert.equal(b.total, a.total);
});

// ---------- Fase 4.5: primera revisión inmediata, publicar ahora y estado ----------
test('fase 4.5: la primera revisión después de abrir la tienda es inmediata (no 1-2 min) y las siguientes ajenas esperan', async () => {
  const llamadas = [];
  const P = crearPublicador({ listo: () => true, encendido: () => true, stock: () => [{ id: 'a', n: 'Remera', pn: 100, q: 2 }], info: () => ({ name: 'X' }),
    opciones: () => ({}), leerCabecera: async () => { llamadas.push('leer'); return null; }, escribir: async () => { llamadas.push('escribir'); },
    espera: 5, esperaAjena: () => 100000 });
  P.cambio(false);                       // primera: aunque no sea un cambio propio, revisa enseguida
  await new Promise((r) => setTimeout(r, 40));
  assert.deepEqual(llamadas, ['leer', 'escribir']);
  P.cambio(false);                       // siguientes ajenas: esperan (100 s en esta prueba)
  await new Promise((r) => setTimeout(r, 40));
  assert.equal(llamadas.length, 2);
  assert.equal(P.estado().pendiente, true);
  P.reiniciar();
  assert.equal(P.estado().pendiente, false);
});

test('fase 4.5: forzar() publica ahora, informa el estado y no hace nada si la app no está lista', async () => {
  let listo = false, escritos = 0;
  const P = crearPublicador({ listo: () => listo, encendido: () => true, stock: () => [{ id: 'a', n: 'Remera', pn: 100, q: 2 }], info: () => ({ name: 'X' }),
    opciones: () => ({}), leerCabecera: async () => null, escribir: async () => { escritos++; } });
  assert.equal(await P.forzar(), 'espera');
  assert.equal(escritos, 0);
  listo = true;
  assert.equal(await P.forzar(), true);
  assert.equal(escritos, 1);
  const e = P.estado();
  assert.equal(e.error, '');
  assert.ok(e.publicadoAt > 0);
  assert.equal(e.cabecera.count, 1);
});
