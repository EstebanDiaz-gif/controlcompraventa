import test from 'node:test';
import assert from 'node:assert/strict';
import { cfgEntrega, calcEntrega, corregirEntrega } from './caja-entrega.js';

test('por defecto la plata queda en la caja', () => {
  assert.deepEqual(cfgEntrega(null), { modo: 'queda', cambio: 0 });
  assert.deepEqual(calcEntrega(35000, 'queda', 5000), { deja: 35000, ent: 0 });
});

test('si se entrega, queda el cambio y el resto se entrega', () => {
  assert.deepEqual(cfgEntrega({ cjf: 'entrega', cjcb: '5000' }), { modo: 'entrega', cambio: 5000 });
  assert.deepEqual(calcEntrega(35000, 'entrega', 5000), { deja: 5000, ent: 30000 });
  assert.deepEqual(calcEntrega(35000, 'entrega', 0), { deja: 0, ent: 35000 });
  assert.deepEqual(calcEntrega(3000, 'entrega', 5000), { deja: 3000, ent: 0 });
});

test('al corregir lo contado se mantiene el cambio que quedó', () => {
  assert.deepEqual(corregirEntrega({ ent: 30000, deja: 5000 }, 34000), { deja: 5000, ent: 29000 });
  assert.deepEqual(corregirEntrega({ ent: 0, deja: 35000 }, 34000), { deja: 34000 });
});
