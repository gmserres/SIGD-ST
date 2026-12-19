const METODOS_DE_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

export function crearConsultasCompartidas() {
  const pendientes = new Map();
  return (clave, consultar) => {
    if (pendientes.has(clave)) return pendientes.get(clave);
    const solicitud = Promise.resolve().then(consultar).finally(() => pendientes.delete(clave));
    pendientes.set(clave, solicitud);
    return solicitud;
  };
}

export function respuestaDetalleVigente(expedienteSolicitado, solicitud, expedienteActual, solicitudActual) {
  return expedienteSolicitado === expedienteActual && solicitud === solicitudActual;
}

export function debePublicarEventoMutacion(method, pathname) {
  const verbo = String(method || 'GET').toUpperCase();
  if (METODOS_DE_LECTURA.has(verbo)) return false;

  const ruta = new URL(pathname, 'http://localhost').pathname;
  if (ruta.startsWith('/auth/')) return false;
  // El editor recibe el borrador autoritativo en la propia respuesta.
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
  const expedientesMutados = new Set();

  const listener = (evento) => {
    if (!activo) return;
    expedientesMutados.add(evento?.detail?.expedienteId ?? null);
    if (encolado) return;
    encolado = true;
    encolar(() => {
      encolado = false;
      if (!activo) return;
      void refrescarLista();
      const seleccionado = obtenerExpedienteSeleccionado();
      const refrescar = seleccionado && (expedientesMutados.has(null) || expedientesMutados.has(seleccionado));
      expedientesMutados.clear();
      if (refrescar) {
        void refrescarDetalle();
      }
    });
  };

  target.addEventListener('sigd-st:api-mutated', listener);
  return () => {
    activo = false;
    expedientesMutados.clear();
    target.removeEventListener('sigd-st:api-mutated', listener);
  };
}
