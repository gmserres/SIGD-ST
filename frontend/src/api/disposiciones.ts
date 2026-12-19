import { ApiError, apiRequest, apiRequestCompartida } from './apiError';

export type HabilitacionEmision = {
  habilitada: boolean;
  motivos: { codigo: string; descripcion: string }[];
  ejercicio_imputacion_documental: number | null;
};

export function consultarHabilitacionEmision(expedienteId: string, documentoId: string) {
  return apiRequest<HabilitacionEmision>(
    `/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documentoId)}/disposicion/habilitacion`,
  );
}

export type DisposicionBorrador = {
  ejercicio?: number | null;
  ejercicio_imputacion?: number | null;
  fecha_disposicion?: string | null;
  id_borrador: string;
  version: number;
  modificado_manualmente: boolean;
  actualizado_por_nombre: string | null;
  expediente_id: string;
  documento_op_id: string;
  control_proveedor_op_id: string;
  seleccion_proveedor_id: string;
  proveedor_definitivo_id: string;
  proveedor_definitivo_cuit: string;
  proveedor_definitivo_razon_social: string | null;
  estado_habilitacion_actual: string;
  obsoleto: boolean;
  numero_disposicion: string | null;
  estado: string;
  visto: string;
  considerando: string;
  dispone: string;
  observaciones_ia: string[];
  creado: string;
  actualizado: string;
};

export type DisposicionEmitida = {
  ejercicio?: number | null;
  ejercicio_imputacion?: number | null;
  fecha_disposicion?: string | null;
  contratacion_id?: string | null;
  id_disposicion: string;
  expediente_id: string;
  documento_op_id?: string | null;
  control_proveedor_op_id?: string | null;
  seleccion_proveedor_id?: string | null;
  proveedor_definitivo_id?: string | null;
  proveedor_definitivo_cuit?: string | null;
  proveedor_definitivo_razon_social?: string | null;
  configuracion_uc_id: string;
  numero_disposicion: string;
  fecha_emision: string;
  fondo_interviniente: string;
  numero_op: string;
  numero_liquidacion: string | null;
  proveedor: string;
  cuit: string;
  importe: string | number;
  objeto: string;
  establecimiento: string;
  valor_uc_aplicado: string | number;
  cantidad_uc: string | number;
  procedimiento_contratacion: string;
  norma_uc: string;
  texto_emitido: string;
  ruta_docx: string;
  estado_formalizacion?: 'PENDIENTE' | 'FORMALIZADA';
  fecha_formalizacion?: string | null;
  usuario_registro_formalizacion?: string | null;
  registrado_formalizacion_en?: string | null;
};

const ruta = (expedienteId: string, documentoOpId: string) => (
  `/expedientes/${expedienteId}/documentos/${documentoOpId}/disposicion`
);

export function listarDisposicionesEmitidas(expedienteId: string) {
  return apiRequest<DisposicionEmitida[]>(`/expedientes/${encodeURIComponent(expedienteId)}/disposiciones`);
}

type VistaPrevia = Pick<DisposicionBorrador, 'visto' | 'considerando' | 'dispone' | 'version'> & { texto: string };

export function consultarVistaPreviaWord(expedienteId: string, documentoOpId: string, numero: string, signal: AbortSignal) {
  return apiRequest<VistaPrevia>(
    `${ruta(expedienteId, documentoOpId)}/borrador/vista-previa?${new URLSearchParams({ numero })}`,
    { signal, cache: 'no-store' },
  );
}

export async function obtenerDisposicionOP(
  expedienteId: string,
  documentoOpId: string,
): Promise<DisposicionEmitida | null> {
  try {
    return await apiRequest(ruta(expedienteId, documentoOpId));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export async function obtenerBorradorDisposicionOP(
  expedienteId: string,
  documentoOpId: string,
  revision?: number,
): Promise<DisposicionBorrador | null> {
  try {
    const url = `${ruta(expedienteId, documentoOpId)}/borrador`;
    return await (revision === undefined ? apiRequest<DisposicionBorrador>(url) : apiRequestCompartida<DisposicionBorrador>(url, revision));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function generarBorradorDisposicionOP(
  expedienteId: string,
  documentoOpId: string,
  regenerar = false,
  version?: number,
  confirmarReemplazo = false,
): Promise<DisposicionBorrador> {
  const query = new URLSearchParams({ regenerar: String(regenerar) });
  if (version !== undefined) query.set('version', String(version));
  if (confirmarReemplazo) query.set('confirmar_reemplazo', 'true');
  return apiRequest(
    `${ruta(expedienteId, documentoOpId)}/borrador?${query}`,
    { method: 'POST' },
  );
}

export function guardarBorradorDisposicionOP(
  expedienteId: string,
  documentoOpId: string,
  { visto, considerando, dispone, version, numero_disposicion, ejercicio, ejercicio_imputacion, fecha_disposicion }: DisposicionBorrador,
): Promise<DisposicionBorrador> {
  return apiRequest(`${ruta(expedienteId, documentoOpId)}/borrador`, {
    method: 'PUT',
    body: JSON.stringify({ visto, considerando, dispone, version, numero_disposicion: numero_disposicion?.trim() || null,
      ejercicio: ejercicio ?? undefined, ejercicio_imputacion: ejercicio_imputacion ?? undefined,
      fecha_disposicion: fecha_disposicion || undefined }),
  });
}

export function emitirDisposicionOP(
  expedienteId: string,
  documentoOpId: string,
  numeroDisposicion: string,
  textoConfirmado: Pick<DisposicionBorrador, 'visto' | 'considerando' | 'dispone' | 'version'>,
): Promise<DisposicionEmitida> {
  return apiRequest(ruta(expedienteId, documentoOpId), {
    method: 'POST',
    body: JSON.stringify({
      numero_disposicion: numeroDisposicion,
      version_borrador: textoConfirmado.version,
      texto_confirmado: { visto: textoConfirmado.visto, considerando: textoConfirmado.considerando, dispone: textoConfirmado.dispone },
    }),
  });
}

export function formalizarDisposicion(
  idDisposicion: string,
  fechaFormalizacion: string,
): Promise<DisposicionEmitida> {
  return apiRequest(`/disposiciones/${idDisposicion}/formalizacion`, {
    method: 'POST',
    body: JSON.stringify({ fecha_formalizacion: fechaFormalizacion }),
  });
}
