export function debePublicarEventoMutacion(method: string, pathname: string): boolean;

export function suscribirRefrescoPorMutacion(options: {
  target: EventTarget;
  obtenerExpedienteSeleccionado: () => string | null;
  refrescarLista: () => void | Promise<void>;
  refrescarDetalle: () => void | Promise<void>;
  encolar?: (callback: () => void) => void;
}): () => void;
