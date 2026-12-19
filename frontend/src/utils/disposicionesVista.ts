import { normalizarNumeroOP } from './identidadOP';

export type EstadoFilaDisposicion = 'PENDIENTE' | 'BORRADOR' | 'EMITIDA' | 'FORMALIZADA' | 'CONSULTANDO' | 'NO_DISPONIBLE';

export type FilaDisposicion = {
  id: string; numero?: string | null; op?: string | null; proveedor?: string | null;
  importe?: number | string | null; estado: EstadoFilaDisposicion; bloqueo?: string; word?: boolean;
};

export const etiquetasDisposicion: Record<EstadoFilaDisposicion, string> = {
  PENDIENTE: 'Liquidación sin disposición', BORRADOR: 'Borrador', EMITIDA: 'Emitida',
  FORMALIZADA: 'Formalizada', CONSULTANDO: 'Consultando…', NO_DISPONIBLE: 'Consulta no disponible',
};

export function estadoDisposicion(emitida: { estado_formalizacion?: string | null; fecha_formalizacion?: string | null }) {
  return emitida.estado_formalizacion === 'FORMALIZADA' || Boolean(emitida.fecha_formalizacion) ? 'FORMALIZADA' : 'EMITIDA';
}

export function filtrarDisposiciones(filas: FilaDisposicion[], busqueda: string, estado: string) {
  const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
  const buscar = normalizar(busqueda);
  return filas.filter((fila) => (!estado || (estado === 'BLOQUEADA' ? Boolean(fila.bloqueo) : fila.estado === estado))
    && ([fila.numero, fila.op, fila.proveedor].some((valor) => normalizar(valor || '').includes(buscar))
      || (fila.op && normalizarNumeroOP(fila.op) === normalizarNumeroOP(busqueda))));
}

export function esOPCandidata(doc: { estado_op?: string | null; numero_op?: string | null }) {
  return doc.estado_op === 'VIGENTE' && Boolean(doc.numero_op?.trim());
}
