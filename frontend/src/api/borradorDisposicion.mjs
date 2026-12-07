export function mismoTextoBorrador(a, b) {
  return !!a && !!b && a.visto === b.visto && a.considerando === b.considerando && a.dispone === b.dispone;
}

export function conciliarBorrador(visible, guardadoAnterior, guardadoActual) {
  if (visible && !mismoTextoBorrador(visible, guardadoAnterior)) return visible;
  return guardadoActual;
}
