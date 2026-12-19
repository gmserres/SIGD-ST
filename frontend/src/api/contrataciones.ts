import { apiRequest, apiRequestCompartida } from './apiError';

export type ContratacionInput = {
  ejercicio?: number | null;
  proveedor_id: string;
  objeto: string;
  importe_contratado: string;
  fecha: string;
};

export type Contratacion = {
  ejercicio?: number | null;
  id: string;
  expediente_id: string;
  proveedor_id: string;
  proveedor_cuit: string;
  proveedor_razon_social: string;
  objeto: string;
  importe_original: string | number;
  importe_vigente: string | number;
  importe_op_validas: string | number;
  importe_op_formalizadas: string | number;
  saldo_pendiente: string | number;
  porcentaje_ejecucion: string | number;
  fecha: string;
  estado: 'VIGENTE' | 'ANULADA';
  usuario_responsable: string;
  creada_en: string;
};

export type EconomiaExpediente = {
  importe_contratado: string | number;
  importe_op_validas: string | number;
  importe_op_formalizadas: string | number;
  saldo_pendiente: string | number;
  tiene_contrataciones_registradas: boolean;
};

export type ModificacionContractual = {
  id: string;
  contratacion_id: string;
  importe_anterior: string | number;
  importe_nuevo: string | number;
  motivo: string;
  fecha_hora: string;
  usuario_id: string;
  usuario?: string | null;
};

const base = '/contrataciones';

export const listarContrataciones = (expedienteId: string) =>
  apiRequest<Contratacion[]>(`${base}/expedientes/${encodeURIComponent(expedienteId)}/contrataciones`);

export const obtenerEconomiaExpediente = (expedienteId: string, revision: number) =>
  apiRequestCompartida<EconomiaExpediente>(`${base}/expedientes/${encodeURIComponent(expedienteId)}/economia`, revision);

export const crearContratacion = (expedienteId: string, data: ContratacionInput) =>
  apiRequest<Contratacion>(`${base}/expedientes/${encodeURIComponent(expedienteId)}/contrataciones`, {
    method: 'POST', body: JSON.stringify(data),
  });

export const modificarContratacion = (contratacionId: string, importe_nuevo: string, motivo: string) =>
  apiRequest<Contratacion>(`${base}/${encodeURIComponent(contratacionId)}/modificaciones`, {
    method: 'POST', body: JSON.stringify({ importe_nuevo, motivo }),
  });

export const anularContratacion = (contratacionId: string, motivo: string) =>
  apiRequest<void>(`${base}/${encodeURIComponent(contratacionId)}/anulacion`, {
    method: 'POST', body: JSON.stringify({ motivo }),
  });

export const obtenerHistorialContractual = (contratacionId: string) =>
  apiRequest<ModificacionContractual[]>(`${base}/${encodeURIComponent(contratacionId)}/historial`);

export const invalidarOP = (documentoId: string, motivo: string) =>
  apiRequest<void>(`${base}/ordenes-pago/${encodeURIComponent(documentoId)}/invalidacion`, {
    method: 'POST', body: JSON.stringify({ motivo }),
  });

export const asociarOPHistorica = (expedienteId: string, documentoId: string, contratacion_id: string) =>
  apiRequest<{
    op_detectada: boolean;
    proveedor: string | null;
    cuit: string | null;
    liquidacion: string | null;
    importe_bruto: string | number | null;
    advertencias: string[];
  }>(`/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documentoId)}/asociacion-contractual`, {
    method: 'POST', body: JSON.stringify({ contratacion_id }),
  });

export const regularizarIdentificacionOP = (
  expedienteId: string,
  documentoId: string,
  data: { numero_op: string; motivo: string; verificado_documento_original: true },
) => apiRequest<{ id: string; expediente_id: string; numero_op: string; estado_op: 'VIGENTE' }>(
  `/expedientes/${encodeURIComponent(expedienteId)}/documentos/${encodeURIComponent(documentoId)}/identificacion-op`,
  { method: 'POST', body: JSON.stringify(data) },
);
