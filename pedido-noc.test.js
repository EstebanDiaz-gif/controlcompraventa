// Recargo nocturno en el cobro con Mercado Pago (corrección independiente): el servidor tiene que cobrar lo mismo
// que muestra el catálogo cuando la tienda eligió mostrar el recargo también ahí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularPedido, minutoArgentina } from './pedido.js';
import { nocActivo, conRecargo } from './almacen-calc.js';

const G = [
  { k: 'r1', n: 'Remera', pn: 18000, pm: 15000, mm: 3, cat: 'Remeras' },
  { k: 'j1', n: 'Jean', pn: 42000, cat: 'Jeans' },
];
// 23:30 en Argentina = 02:30 UTC del día siguiente
const ar = (hh, mm) => Date.UTC(2027, 0, 10, hh + 3, mm);
const noc = { p: 10, auto: true, desde: '22:00', hasta: '06:00', man: '', red: 0, cat: true };

test('hora de Argentina para el servidor en UTC', () => {
  assert.equal(minutoArgentina(ar(23, 30)), 23 * 60 + 30);
  assert.equal(minutoArgentina(ar(0, 5)), 5);
  assert.equal(minutoArgentina(Date.UTC(2027, 0, 10, 2, 0)), 23 * 60);
});

test('con recargo en el catálogo y en horario, el cobro suma el % a cada precio', () => {
  const c = calcularPedido({ items: [{ k: 'j1', q: 1 }, { k: 'r1', z: 'M', q: 1 }], G, info: { noc }, promos: [], now: ar(23, 30) });
  assert.equal(c.total, 46200 + 19800); assert.equal(c.recargo, 10);
  assert.deepEqual(c.lineas.map((l) => l.u), [46200, 19800]);
});

test('fuera de horario no hay recargo', () => {
  const c = calcularPedido({ items: [{ k: 'j1', q: 1 }], G, info: { noc }, promos: [], now: ar(21, 59) });
  assert.equal(c.total, 42000); assert.equal(c.recargo, 0);
});

test('si la tienda no lo muestra en el catálogo, el cobro tampoco lo suma (como hasta ahora)', () => {
  const c = calcularPedido({ items: [{ k: 'j1', q: 1 }], G, info: { noc: { ...noc, cat: false } }, promos: [], now: ar(23, 30) });
  assert.equal(c.total, 42000);
});

test('precio mayorista con recargo y redondeo elegido por la tienda', () => {
  const n = { ...noc, red: 50 };
  const c = calcularPedido({ items: [{ k: 'r1', z: 'M', q: 3 }], G, info: { noc: n }, promos: [], now: ar(1, 0) });
  assert.equal(c.lineas[0].u, conRecargo(15000, n)); assert.equal(c.total, 3 * 16500);
});

test('prendido a mano manda sobre el horario', () => {
  const n = { ...noc, man: 'on' };
  assert.equal(calcularPedido({ items: [{ k: 'j1', q: 1 }], G, info: { noc: n }, promos: [], now: ar(12, 0) }).total, 46200);
  const off = { ...noc, man: 'off' };
  assert.equal(calcularPedido({ items: [{ k: 'j1', q: 1 }], G, info: { noc: off }, promos: [], now: ar(23, 0) }).total, 42000);
});

test('combos y envío no llevan recargo (igual que el catálogo)', () => {
  const promos = [{ id: 'p1', t: 'combo', titulo: '2 remeras', precio: 30000, items: [] }];
  const c = calcularPedido({ items: [{ k: 'promo:p1', promo: 'p1', q: 1 }, { k: 'j1', q: 1 }], G, info: { noc, env: { on: true, precio: 2000 } }, promos, now: ar(23, 0), entrega: 'env' });
  assert.equal(c.total, 30000 + 46200 + 2000);
});

test('igual que el catálogo: mismo % y mismo redondeo que la función que usa la página', () => {
  for (const red of [0, 10, 50, 100]) {
    const n = { ...noc, red };
    assert.equal(calcularPedido({ items: [{ k: 'j1', q: 1 }], G, info: { noc: n }, promos: [], now: ar(23, 0) }).total, conRecargo(42000, n));
  }
  assert.equal(nocActivo(noc, new Date(), 23 * 60), true);
});
