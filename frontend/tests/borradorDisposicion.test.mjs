import assert from 'node:assert/strict';
import test from 'node:test';
import { conciliarBorrador, mismoTextoBorrador } from '../src/api/borradorDisposicion.mjs';

const guardado = { visto: 'V', considerando: 'C', dispone: 'D' };

test('refrescar la OP conserva el texto editado sin habilitar su emisión', () => {
  const visible = { ...guardado, considerando: 'Cambios todavía locales' };
  const servidor = { ...guardado, actualizado: '2026-12-07T12:00:00' };
  assert.equal(conciliarBorrador(visible, guardado, servidor), visible);
  assert.equal(mismoTextoBorrador(visible, servidor), false);
  assert.equal(mismoTextoBorrador(visible, { ...visible }), true);
});

test('un conflicto al emitir conserva los cambios locales y permite releer un borrador limpio', () => {
  const cambioExterno = { ...guardado, visto: 'Revisado en otra sesión' };
  const cambioLocal = { ...guardado, dispone: 'Edición local' };
  assert.equal(conciliarBorrador(cambioLocal, guardado, cambioExterno), cambioLocal);
  assert.equal(conciliarBorrador(guardado, guardado, cambioExterno), cambioExterno);
  assert.equal(conciliarBorrador(cambioLocal, guardado, null), cambioLocal);
  assert.equal(mismoTextoBorrador(cambioLocal, null), false);
});
