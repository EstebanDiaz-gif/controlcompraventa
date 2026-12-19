import test from 'node:test';
import assert from 'node:assert/strict';
import { combosAuto } from './promos.js';

const fernet = { id: 'pf', t: 'combo', titulo: 'Fernet + Coca + Hielo', precio: 15000, items: [{ id: 'fer', n: 'Fernet', q: 1 }, { id: 'coc', n: 'Coca', q: 1 }, { id: 'hie', n: 'Hielo', q: 1 }] };
const L = (id, unidades, pu) => ({ id, unidades, pu });

test('arma el combo aunque los productos estén mezclados y en otro orden', () => {
  const r = combosAuto([fernet], 0, [L('coc', 1, 4000), L('arr', 2, 1500), L('fid', 1, 1200), L('fer', 1, 12000), L('hie', 1, 1500)]);
  assert.equal(r.aplicadas.length, 1); assert.equal(r.aplicadas[0].veces, 1); assert.equal(r.total, 2500);
  assert.deepEqual([r.desc[1], r.desc[2]], [0, 0]);
  assert.equal(r.desc.reduce((a, b) => a + b, 0), 2500);
});
test('si falta un producto no hay descuento', () => {
  const r = combosAuto([fernet], 0, [L('coc', 1, 4000), L('fer', 1, 12000)]);
  assert.equal(r.total, 0);
});
test('se arma tantas veces como alcancen las unidades', () => {
  const r = combosAuto([fernet], 0, [L('fer', 2, 12000), L('coc', 3, 4000), L('hie', 2, 1500), L('coc', 1, 4000)]);
  assert.equal(r.aplicadas[0].veces, 2); assert.equal(r.total, 5000);
});
test('cada unidad entra en un solo combo, primero el que más ahorra', () => {
  const chico = { id: 'pc', t: 'combo', titulo: 'Fernet + Coca', precio: 15500, items: [{ id: 'fer', q: 1 }, { id: 'coc', q: 1 }] };
  const r = combosAuto([chico, fernet], 0, [L('fer', 1, 12000), L('coc', 1, 4000), L('hie', 1, 1500)]);
  assert.equal(r.aplicadas.length, 1); assert.equal(r.aplicadas[0].p.id, 'pf');
});
test('no aplica combos vencidos, apagados ni más caros que lo normal', () => {
  const caro = Object.assign({}, fernet, { id: 'x', precio: 20000 });
  const off = Object.assign({}, fernet, { id: 'y', on: false }), venc = Object.assign({}, fernet, { id: 'z', hasta: 10 });
  assert.equal(combosAuto([caro, off, venc], 100, [L('fer', 1, 12000), L('coc', 1, 4000), L('hie', 1, 1500)]).total, 0);
});
test('combo de cantidad del mismo producto (2 cocas)', () => {
  const dos = { id: 'd', t: 'combo', titulo: '2 Cocas', precio: 7000, items: [{ id: 'coc', q: 2 }] };
  const r = combosAuto([dos], 0, [L('coc', 5, 4000)]);
  assert.equal(r.aplicadas[0].veces, 2); assert.equal(r.total, 2000);
});
