import test from 'node:test';
import assert from 'node:assert/strict';
import { cantidad, deEsteEquipo, ultimoDe, nombre } from './multicaja.js';

test('cantidad de cajas: 1 por defecto, entre 1 y 9', () => {
  assert.equal(cantidad(null), 1);
  assert.equal(cantidad({ ncj: 4 }), 4);
  assert.equal(cantidad({ ncj: 40 }), 1);
  assert.equal(cantidad({ ncj: 0 }), 1);
});

test('con una caja se usa la primera abierta, como antes', () => {
  const l = [{ id: 'b', ab: 2 }, { id: 'a', ab: 1 }];
  assert.equal(deEsteEquipo(l, 1, 1).id, 'a');
});

test('con varias cajas cada equipo ve la suya (las viejas sin número son la 1)', () => {
  const l = [{ id: 'a', ab: 1 }, { id: 'c3', ab: 2, nc: 3 }];
  assert.equal(deEsteEquipo(l, 4, 1).id, 'a');
  assert.equal(deEsteEquipo(l, 4, 3).id, 'c3');
  assert.equal(deEsteEquipo(l, 4, 2), null);
  assert.equal(deEsteEquipo(l, 4, 0), null);
});

test('al abrir se compara con el último cierre de la misma caja', () => {
  const l = [
    { st: 'closed', ci: 5, nc: 2, deja: 200 },
    { st: 'closed', ci: 9, nc: 1, deja: 900 },
    { st: 'closed', ci: 3, nc: 2, deja: 100 },
    { st: 'open', ci: 0, nc: 2 },
  ];
  assert.equal(ultimoDe(l, 4, 2).deja, 200);
  assert.equal(ultimoDe(l, 4, 1).deja, 900);
  assert.equal(ultimoDe(l, 1, 1).deja, 900);
  assert.equal(nombre({ nc: 2 }, 4), 'Caja 2');
  assert.equal(nombre({ nc: 2 }, 1), '');
});
