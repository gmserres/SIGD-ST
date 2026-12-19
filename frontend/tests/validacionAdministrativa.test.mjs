import assert from 'node:assert/strict';
import test from 'node:test';

import { accionesOP, resolverConsultaValidacion, validacionAdministrativaVigente } from '../src/api/validacionAdministrativa.mjs';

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

test('el historial favorable no habilita una validación ausente', () => {
  assert.equal(validacionAdministrativaVigente({
    expedienteId: 'EXP-1', validacion: null,
    timeline: [{ tipo: 'VALIDACION_ADMINISTRATIVA', metadatos: { vigente: true } }],
  }), false);
});

test('consulta atrasada, error, invalidación y revalidación mantienen estados distintos', () => {
  const consulta = { solicitud: 3, actual: 3, expedienteId: 'EXP-1', ok: true, validacion: null };
  assert.equal(resolverConsultaValidacion({ ...consulta, solicitud: 2, validacion: validacion('EXP-1') }), null);
  assert.equal(resolverConsultaValidacion({ ...consulta, ok: false }), 'ERROR');
  assert.equal(resolverConsultaValidacion({ ...consulta, validacion: validacion('EXP-2') }), 'ERROR');
  assert.equal(resolverConsultaValidacion(consulta), 'PENDIENTE');
  assert.equal(resolverConsultaValidacion({ ...consulta, validacion: validacion('EXP-1') }), 'VIGENTE');
});

test('matriz de acciones conserva la consulta y la invalidación justificada', () => {
  const base = { terminal: false, estadoOP: 'VIGENTE', cuitIncompatible: false,
    habilitada: true, validacion: 'VIGENTE', emitida: false, formalizada: false, responsable: true };
  const disponibles = (cambios) => Object.entries(accionesOP({ ...base, ...cambios }))
    .filter(([, valor]) => valor).map(([accion]) => accion);
  assert.deepEqual(disponibles({}), ['consultar', 'analizar', 'invalidar', 'controlar', 'emitir']);
  assert.deepEqual(disponibles({ terminal: true }), ['consultar']);
  assert.deepEqual(disponibles({ estadoOP: 'INVALIDADA' }), ['consultar']);
  assert.deepEqual(disponibles({ estadoOP: 'PENDIENTE_IDENTIFICACION' }), ['consultar', 'analizar', 'invalidar']);
  assert.deepEqual(disponibles({ cuitIncompatible: true }), ['consultar', 'invalidar']);
  assert.deepEqual(disponibles({ emitida: true }), ['consultar', 'formalizar']);
  assert.deepEqual(disponibles({ emitida: true, formalizada: true }), ['consultar']);
  for (const estado of ['CONSULTANDO', 'PENDIENTE', 'ERROR']) {
    assert.equal(disponibles({ validacion: estado }).includes('emitir'), false);
  }
});
