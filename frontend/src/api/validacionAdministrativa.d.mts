type ValidacionAdministrativaEstado = {
  expediente_id: string;
  resultado: 'VALIDADA' | 'VALIDADA_CON_OBSERVACIONES';
  fecha_invalidacion: string | null;
};

export type EstadoConsultaValidacion = 'CONSULTANDO' | 'PENDIENTE' | 'VIGENTE' | 'ERROR';

export function validacionAdministrativaVigente(args: {
  expedienteId: string;
  validacion: ValidacionAdministrativaEstado | null;
}): boolean;

export function resolverConsultaValidacion(args: {
  solicitud: number; actual: number; expedienteId: string; ok: boolean;
  validacion: ValidacionAdministrativaEstado | null;
}): EstadoConsultaValidacion | null;

export function accionesOP(args: {
  terminal: boolean; estadoOP: string | null | undefined; cuitIncompatible: boolean;
  habilitada: boolean; validacion: EstadoConsultaValidacion; emitida: boolean;
  formalizada: boolean; responsable: boolean;
}): Record<'consultar' | 'analizar' | 'invalidar' | 'controlar' | 'emitir' | 'formalizar', boolean>;
