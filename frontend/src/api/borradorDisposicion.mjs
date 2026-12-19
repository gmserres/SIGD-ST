export function mismoTextoBorrador(a, b) {
  return !!a && !!b && a.visto === b.visto && a.considerando === b.considerando && a.dispone === b.dispone;
}

export function conciliarBorrador(visible, guardadoAnterior, guardadoActual) {
  if (hayCambiosBorrador(visible, guardadoAnterior)) return visible;
  return guardadoActual;
}

export function hayCambiosBorrador(visible, guardado) {
  return Boolean(visible && (
    !mismoTextoBorrador(visible, guardado) ||
    ['numero_disposicion', 'ejercicio', 'ejercicio_imputacion', 'fecha_disposicion']
      .some((campo) => (visible[campo] ?? '') !== (guardado?.[campo] ?? ''))
  ));
}

export function cambioVersionBorrador(base, remoto) {
  return Boolean(base && (!remoto || base.id_borrador !== remoto.id_borrador || base.version !== remoto.version));
}
