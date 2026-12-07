import assert from 'node:assert/strict';
import test from 'node:test';

import { validacionAdministrativaVigente } from '../src/api/validacionAdministrativa.mjs';

const validacion = (expedienteId, fechaInvalidacion = null) => ({
  expediente_id: expedienteId,
  resultado: 'VALIDADA',
  fecha_invalidacion: fechaInvalidacion,
});

for (const origen of [
  { nombre: 'manual', solicitud_intervencion_id: null },
  { nombre: 'Solicitud', solicitud_intervencion_id: 'SOL-1' },
]) {
  test(`habilita OP con validación vigente para expediente de origen ${origen.nombre}`, () => {
    assert.equal(validacionAdministrativaVigente({
      expedienteId: 'EXP-1',
      validacion: validacion('EXP-1'),
      timeline: [],
    }), true);
  });

  test(`bloquea OP sin validación vigente para expediente de origen ${origen.nombre}`, () => {
    assert.equal(validacionAdministrativaVigente({
      expedienteId: 'EXP-1',
      validacion: null,
      timeline: [{ tipo: 'VALIDACION_ADMINISTRATIVA', metadatos: { vigente: false } }],
    }), false);
  });
}

test('no habilita si la validación recibida corresponde a otro expediente', () => {
  assert.equal(validacionAdministrativaVigente({
    expedienteId: 'EXP-1',
    validacion: validacion('EXP-2'),
    timeline: [],
  }), false);
});

test('no habilita con validación invalidada aunque figure en la respuesta', () => {
  assert.equal(validacionAdministrativaVigente({
    expedienteId: 'EXP-1',
    validacion: validacion('EXP-1', '2026-12-02T17:00:00'),
    timeline: [],
  }), false);
});
