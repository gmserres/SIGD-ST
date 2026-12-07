const METODOS_DE_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

export function debePublicarEventoMutacion(method, pathname) {
  const verbo = String(method || 'GET').toUpperCase();
  if (METODOS_DE_LECTURA.has(verbo)) return false;

  const ruta = new URL(pathname, 'http://localhost').pathname;
  if (ruta.startsWith('/auth/')) return false;
  // El guardado del modal sincroniza lista y detalle conservando la pestaña.
  if (verbo === 'PUT' && /^\/expedientes\/[^/]+\/datos-administrativos$/.test(ruta)) return false;

  // Los borradores viven en el estado de DisposicionService y no alteran
  // snapshots del expediente. Refrescar el detalle aquí desmonta su tarjeta.
  if (/\/expedientes\/[^/]+\/documentos\/[^/]+\/disposicion\/borrador(?:\/|$)/.test(ruta)) {
    return false;
  }

  return true;
}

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
