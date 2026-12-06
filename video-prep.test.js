// Medidas y formato del video de las historias (video-prep.js).
import test from 'node:test'; import assert from 'node:assert/strict';
import { medidas, formato } from './video-prep.js';
test('medidas', () => {
  assert.deepEqual(medidas(1080, 1920), { w: 720, h: 1280 });
  assert.deepEqual(medidas(1920, 1080), { w: 1280, h: 720 });
  assert.deepEqual(medidas(480, 854), { w: 480, h: 854 });
  assert.deepEqual(medidas(2160, 3840), { w: 720, h: 1280 });
  assert.equal(formato((t) => t === 'video/webm'), 'video/webm');
  assert.equal(formato(() => false), '');
});
