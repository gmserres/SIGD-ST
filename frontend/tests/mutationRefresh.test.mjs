import assert from 'node:assert/strict';
import test from 'node:test';

import {
  crearConsultasCompartidas,
  debePublicarEventoMutacion,
  respuestaDetalleVigente,
  suscribirRefrescoPorMutacion,
} from '../src/api/mutationRefresh.mjs';

test('economía y habilitación comparten la petición en curso sin mezclar revisiones', async () => {
  const compartir = crearConsultasCompartidas();
  const llamadas = [];
  let resolver;
  const anterior = compartir('economía:1', () => {
    llamadas.push(1);
    return new Promise((resolve) => { resolver = resolve; });
  });
  assert.equal(compartir('economía:1', () => assert.fail('GET duplicado')), anterior);
  const siguiente = compartir('economía:2', () => { llamadas.push(2); return 'vigente'; });
  assert.equal(await siguiente, 'vigente');
  resolver('anterior');
  assert.equal(await anterior, 'anterior');
  assert.deepEqual(llamadas, [1, 2]);
  assert.equal(await compartir('economía:1', () => 'lectura posterior'), 'lectura posterior');
});

test('un fallo compartido no impide reintentar la consulta', async () => {
  const compartir = crearConsultasCompartidas();
  await assert.rejects(compartir('habilitación:1', () => Promise.reject(new Error('sin conexión'))));
  assert.equal(await compartir('habilitación:1', () => 'recuperada'), 'recuperada');
});

test('generar o guardar un borrador no dispara la sincronización que desmonta su tarjeta', () => {
  const ruta = '/expedientes/EXP-000002/documentos/DOC-000015/disposicion/borrador';
  assert.equal(debePublicarEventoMutacion('POST', ruta), false);
  assert.equal(debePublicarEventoMutacion('PUT', ruta), false);
  assert.equal(debePublicarEventoMutacion('POST', `${ruta}?regenerar=true`), false);
  assert.equal(
    debePublicarEventoMutacion('POST', '/expedientes/EXP-000002/documentos/DOC-000015/disposicion'),
    true,
  );
  assert.equal(
    debePublicarEventoMutacion('POST', '/disposiciones/df634ab3/formalizacion'),
    true,
  );
});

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

test('formalizar desde workflow o Documentos refresca expediente, economía y timeline', () => {
  const target = targetDePrueba();
  const pendientes = [];
  const llamadas = [];
  suscribirRefrescoPorMutacion({
    target,
    obtenerExpedienteSeleccionado: () => 'EXP-000002',
    refrescarLista: () => llamadas.push('expediente y próxima acción'),
    refrescarDetalle: () => llamadas.push('economía, disposición e historial'),
    encolar: (callback) => pendientes.push(callback),
  });

  target.emitir({ expedienteId: null });
  pendientes.shift()();
  assert.deepEqual(llamadas, [
    'expediente y próxima acción',
    'economía, disposición e historial',
  ]);
});

test('agrupa mutaciones sin perder la segunda cuando afecta al detalle visible', () => {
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
  assert.deepEqual(llamadas, ['lista', 'detalle']);
  target.emitir({ expedienteId: 'EXP-1' });
  pendientes.shift()();
  assert.deepEqual(llamadas, ['lista', 'detalle', 'lista']);
});

test('las cinco operaciones de Documentos disparan un único refresco de su expediente', () => {
  const base = '/expedientes/EXP-1/documentos';
  for (const ruta of [
    `${base}/op`, `${base}/DOC-1/analisis-op`, '/documentos/DOC-1/invalidar',
    `${base}/DOC-1/disposicion`, '/disposiciones/DISP-1/formalizacion',
  ]) assert.equal(debePublicarEventoMutacion('POST', ruta), true);
});

test('descarta una respuesta de otro expediente o de una consulta reemplazada', () => {
  assert.equal(respuestaDetalleVigente('EXP-1', 2, 'EXP-2', 2), false);
  assert.equal(respuestaDetalleVigente('EXP-1', 2, 'EXP-1', 3), false);
  assert.equal(respuestaDetalleVigente('EXP-1', 3, 'EXP-1', 3), true);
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
