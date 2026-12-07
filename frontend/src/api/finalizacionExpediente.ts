import { apiRequest } from './apiError';
import type { EconomiaExpediente } from './contrataciones';

export type OPPendienteCierre = {
  documento_op_id: string;
  nombre_archivo: string;
  causa: 'OP_SIN_IDENTIFICAR' | 'SIN_DISPOSICION' | 'DISPOSICION_SIN_FORMALIZAR';
};

export type ContratacionPendienteCierre = {
  contratacion_id: string;
  importe_vigente: string | number;
  importe_op_validas: string | number;
  saldo_pendiente: string | number;
  porcentaje_ejecucion: string | number;
};

export type HabilitacionCierre = {
  estado: 'HABILITADO' | 'YA_CERRADO' | 'YA_DESISTIDO' | 'ARCHIVADO' | 'ESTADO_NO_APTO' | 'SIN_OP' | 'OP_SIN_DISPOSICION' | 'DISPOSICION_SIN_FORMALIZAR' | 'ECONOMIA_INCONSISTENTE' | 'SALDO_CONTRACTUAL_PENDIENTE';
  habilitado: boolean;
  cantidad_op: number;
  disposiciones_emitidas: number;
  disposiciones_formalizadas: number;
  op_pendientes: OPPendienteCierre[];
  mensaje: string;
  proxima_accion: string;
  importe_contratado: string | number;
  importe_op_validas: string | number;
  importe_op_formalizadas: string | number;
  saldo_pendiente: string | number;
  contrataciones_pendientes: ContratacionPendienteCierre[];
  cierre_regular: boolean;
};

export type HabilitacionDesistimiento = {
  estado: 'HABILITADO' | 'YA_DESISTIDO' | 'YA_CERRADO' | 'ARCHIVADO' | 'ESTADO_NO_APTO' | 'TIENE_OP';
  habilitado: boolean;
  cantidad_op: number;
  mensaje: string;
  proxima_accion: string;
};

export const consultarHabilitacionCierre = (expedienteId: string) =>
  apiRequest<HabilitacionCierre>(`/expedientes/${expedienteId}/habilitacion-cierre`);

export const consultarHabilitacionDesistimiento = (expedienteId: string) =>
  apiRequest<HabilitacionDesistimiento>(`/expedientes/${expedienteId}/habilitacion-desistimiento`);

export const consultarEconomiaCierre = (expedienteId: string) =>
  apiRequest<EconomiaExpediente>(`/contrataciones/expedientes/${expedienteId}/economia`);

export const cerrarExpediente = <T>(expedienteId: string, fecha_cierre: string) =>
  apiRequest<T>(`/expedientes/${expedienteId}/cierre`, {
    method: 'POST',
    body: JSON.stringify({ fecha_cierre, confirmacion_completitud: true }),
  });

export const desistirExpediente = <T>(expedienteId: string, fecha_desistimiento: string, motivo_desistimiento: string) =>
  apiRequest<T>(`/expedientes/${expedienteId}/desistimiento`, {
    method: 'POST',
    body: JSON.stringify({ fecha_desistimiento, motivo_desistimiento }),
  });

export const archivarExpediente = <T>(expedienteId: string, fecha_archivo: string) =>
  apiRequest<T>(`/expedientes/${expedienteId}/archivo`, {
    method: 'POST',
    body: JSON.stringify({ fecha_archivo }),
  });

export const reabrirExpediente = <T>(expedienteId: string, motivo: string) =>
  apiRequest<T>(`/expedientes/${expedienteId}/reapertura`, {
    method: 'POST',
    body: JSON.stringify({ motivo, confirmacion_reapertura: true }),
  });
