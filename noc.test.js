import test from 'node:test';
import assert from 'node:assert/strict';
import { nocActivo, conRecargo } from './almacen-calc.js';

const h = (hh, mm) => new Date(2026, 11, 26, hh, mm);
const noc = { p: 15, auto: true, desde: '22:00', hasta: '06:00', man: '', red: 10 };
test('horario que cruza la medianoche', () => {
  assert.equal(nocActivo(noc, h(23, 30)), true); assert.equal(nocActivo(noc, h(3, 0)), true);
  assert.equal(nocActivo(noc, h(6, 0)), false); assert.equal(nocActivo(noc, h(21, 59)), false); assert.equal(nocActivo(noc, h(22, 0)), true);
});
test('horario dentro del mismo día', () => {
  const n = Object.assign({}, noc, { desde: '13:00', hasta: '17:00' });
  assert.equal(nocActivo(n, h(14, 0)), true); assert.equal(nocActivo(n, h(18, 0)), false);
});
test('botón manual manda sobre el horario', () => {
  assert.equal(nocActivo(Object.assign({}, noc, { man: 'on' }), h(12, 0)), true);
  assert.equal(nocActivo(Object.assign({}, noc, { man: 'off' }), h(23, 0)), false);
  assert.equal(nocActivo(Object.assign({}, noc, { auto: false }), h(23, 0)), false);
  assert.equal(nocActivo(Object.assign({}, noc, { p: 0, man: 'on' }), h(23, 0)), false);
});
test('redondeo hacia arriba', () => {
  assert.equal(conRecargo(1000, noc), 1150);
  assert.equal(conRecargo(1003, noc), 1160);
  assert.equal(conRecargo(974, Object.assign({}, noc, { red: 50 })), 1150);
  assert.equal(conRecargo(974, Object.assign({}, noc, { red: 100 })), 1200);
  assert.equal(conRecargo(1003, Object.assign({}, noc, { red: 0 })), 1153);
});
import { nocVence } from './almacen-calc.js';
test('el cambio a mano vence a la hora "hasta" y vuelve el horario', () => {
  const ap = Object.assign({}, noc, { man: 'off', mh: nocVence(noc, h(23, 0)) });
  assert.equal(nocActivo(ap, h(23, 30)), false);
  assert.equal(nocActivo(ap, new Date(2026, 11, 27, 23, 0)), true); // la noche siguiente vuelve solo
  const pr = Object.assign({}, noc, { man: 'on', mh: nocVence(noc, h(20, 0)) });
  assert.equal(nocActivo(pr, h(20, 30)), true); assert.equal(nocActivo(pr, new Date(2026, 11, 27, 7, 0)), false);
});
