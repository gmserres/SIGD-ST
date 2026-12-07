export function validacionAdministrativaVigente({
  expedienteId,
  validacion,
  timeline,
}) {
  if (validacion?.expediente_id === expedienteId) {
    return (
      ['VALIDADA', 'VALIDADA_CON_OBSERVACIONES'].includes(validacion.resultado)
      && validacion.fecha_invalidacion == null
    );
  }

  return timeline.some((evento) => (
    evento.tipo === 'VALIDACION_ADMINISTRATIVA'
    && evento.metadatos?.vigente !== false
  ));
}
