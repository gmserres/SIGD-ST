import assert from 'node:assert/strict';
import test from 'node:test';
import { cambioVersionBorrador, conciliarBorrador, hayCambiosBorrador, mismoTextoBorrador } from '../src/api/borradorDisposicion.mjs';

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

test('editar sólo el número propuesto habilita guardado y sobrevive al refresco', () => {
  const base = { ...guardado, numero_disposicion: null };
  const local = { ...base, numero_disposicion: '148/2026' };
  assert.equal(hayCambiosBorrador(base, { ...base, numero_disposicion: '' }), false);
  assert.equal(hayCambiosBorrador(local, base), true);
  assert.equal(conciliarBorrador(local, base, { ...base, version: 2 }), local);
  assert.equal(hayCambiosBorrador(local, { ...local, version: 2 }), false);
});

test('un cambio de identidad o versión detecta un conflicto aun con texto idéntico', () => {
  const base = { ...guardado, id_borrador: 'borrador', version: 1 };
  assert.equal(cambioVersionBorrador(base, { ...base }), false);
  assert.equal(cambioVersionBorrador(base, { ...base, version: 2 }), true);
  assert.equal(cambioVersionBorrador(base, { ...base, id_borrador: 'reemplazo' }), true);
  assert.equal(cambioVersionBorrador(base, null), true);
  assert.equal(cambioVersionBorrador(null, base), false);
});
