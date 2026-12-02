/**
 * Coalesces successful API mutation notifications into one authoritative
 * list/detail refresh per microtask turn. The UI remains mounted and backend
 * reads replace local snapshots.
 */
export function suscribirRefrescoPorMutacion({
  target,
  obtenerExpedienteSeleccionado,
  refrescarLista,
  refrescarDetalle,
  encolar = queueMicrotask,
}) {
  let encolado = false;
  let activo = true;

  const listener = (evento) => {
    if (!activo || encolado) return;
    encolado = true;
    const expedienteMutado = evento?.detail?.expedienteId ?? null;
    encolar(() => {
      encolado = false;
      if (!activo) return;
      void refrescarLista();
      const seleccionado = obtenerExpedienteSeleccionado();
      if (seleccionado && (!expedienteMutado || expedienteMutado === seleccionado)) {
        void refrescarDetalle();
      }
    });
  };

  target.addEventListener('sigd-st:api-mutated', listener);
  return () => {
    activo = false;
    target.removeEventListener('sigd-st:api-mutated', listener);
  };
}
