export function debePublicarEventoMutacion(method: string, pathname: string): boolean;
export function crearConsultasCompartidas(): <T>(clave: string, consultar: () => Promise<T>) => Promise<T>;
export function respuestaDetalleVigente(
  expedienteSolicitado: string, solicitud: number,
  expedienteActual: string | null, solicitudActual: number,
): boolean;

export function suscribirRefrescoPorMutacion(options: {
  target: EventTarget;
  obtenerExpedienteSeleccionado: () => string | null;
  refrescarLista: () => void | Promise<void>;
  refrescarDetalle: () => void | Promise<void>;
  encolar?: (callback: () => void) => void;
}): () => void;
