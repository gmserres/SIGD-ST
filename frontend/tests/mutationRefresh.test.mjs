import assert from 'node:assert/strict';
import test from 'node:test';

import { suscribirRefrescoPorMutacion } from '../src/api/mutationRefresh.mjs';

function targetDePrueba() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      listeners.set(type, listener);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
    emitir(detail) {
      listeners.get('sigd-st:api-mutated')?.({ detail });
    },
  };
}

test('una mutación actualiza lista y detalle sin recargar la página', () => {
  const target = targetDePrueba();
  const pendientes = [];
  const llamadas = [];
  suscribirRefrescoPorMutacion({
    target,
    obtenerExpedienteSeleccionado: () => 'EXP-1',
    refrescarLista: () => llamadas.push('lista'),
    refrescarDetalle: () => llamadas.push('detalle'),
    encolar: (callback) => pendientes.push(callback),
  });

  target.emitir({ expedienteId: 'EXP-1' });
  assert.deepEqual(llamadas, []);
  pendientes.shift()();
  assert.deepEqual(llamadas, ['lista', 'detalle']);
});

test('coalesce mutaciones del mismo turno y no refresca un detalle ajeno', () => {
  const target = targetDePrueba();
  const pendientes = [];
  const llamadas = [];
  suscribirRefrescoPorMutacion({
    target,
    obtenerExpedienteSeleccionado: () => 'EXP-2',
    refrescarLista: () => llamadas.push('lista'),
    refrescarDetalle: () => llamadas.push('detalle'),
    encolar: (callback) => pendientes.push(callback),
  });

  target.emitir({ expedienteId: 'EXP-1' });
  target.emitir({ expedienteId: 'EXP-2' });
  assert.equal(pendientes.length, 1);
  pendientes.shift()();
  assert.deepEqual(llamadas, ['lista']);
});

test('cancelar la suscripción evita respuestas pendientes al desmontar', () => {
  const target = targetDePrueba();
  const pendientes = [];
  const llamadas = [];
  const cancelar = suscribirRefrescoPorMutacion({
    target,
    obtenerExpedienteSeleccionado: () => 'EXP-1',
    refrescarLista: () => llamadas.push('lista'),
    refrescarDetalle: () => llamadas.push('detalle'),
    encolar: (callback) => pendientes.push(callback),
  });
  target.emitir({ expedienteId: 'EXP-1' });
  cancelar();
  pendientes.shift()();
  assert.deepEqual(llamadas, []);
});
