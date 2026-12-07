export function validacionAdministrativaVigente({
  expedienteId,
  validacion,
}) {
  return validacion?.expediente_id === expedienteId
    && ['VALIDADA', 'VALIDADA_CON_OBSERVACIONES'].includes(validacion.resultado)
    && validacion.fecha_invalidacion === null;
}

export function resolverConsultaValidacion({ solicitud, actual, expedienteId, ok, validacion }) {
  if (solicitud !== actual) return null;
  if (!ok || (validacion !== null && validacion?.expediente_id !== expedienteId)) return 'ERROR';
  return validacionAdministrativaVigente({ expedienteId, validacion }) ? 'VIGENTE' : 'PENDIENTE';
}

export function accionesOP({ terminal, estadoOP, cuitIncompatible, habilitada, validacion, emitida, formalizada, responsable }) {
  const activa = !terminal && estadoOP !== 'INVALIDADA';
  const identificada = activa && estadoOP === 'VIGENTE' && !cuitIncompatible;
  return {
    consultar: true,
    analizar: activa && !cuitIncompatible && !emitida,
    invalidar: activa && responsable && !emitida,
    controlar: identificada && !emitida,
    emitir: identificada && responsable && habilitada && validacion === 'VIGENTE' && !emitida,
    formalizar: identificada && responsable && emitida && !formalizada,
  };
}
