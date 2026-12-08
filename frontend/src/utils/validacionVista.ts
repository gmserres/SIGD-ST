import type { EstadoConsultaValidacion } from '../api/validacionAdministrativa.mjs';

export type ControlAdministrativo = { control: string; estado: string; observacion?: string | null };

export function progresoControles(controles: readonly ControlAdministrativo[]) {
  const aplicables = controles.filter(({ estado }) => estado !== 'NO_APLICA');
  const completos = aplicables.filter(({ estado }) => estado === 'OK').length;
  return { completos, total: aplicables.length, completo: aplicables.length > 0 && completos === aplicables.length };
}

export function estadoValidacionVista({ expediente, consulta, controles, historicoRegistrado, terminal }: {
  expediente: string; consulta: EstadoConsultaValidacion; controles?: readonly ControlAdministrativo[];
  historicoRegistrado: boolean; terminal: boolean;
}) {
  if (expediente === 'PENDIENTE_REVALIDACION') return 'REVALIDAR';
  if (consulta === 'VIGENTE') return 'VIGENTE';
  if (consulta === 'CONSULTANDO') return 'CONSULTANDO';
  if (consulta === 'ERROR') return 'ERROR';
  if (terminal && historicoRegistrado) return 'HISTORICA';
  if (!controles) return 'SIN_CONTROLES';
  return progresoControles(controles).completo ? 'COMPLETO_SIN_VALIDAR' : 'CONTROLES_PENDIENTES';
}

type ActuacionValidacion = {
  tipo: string; fecha_hora: string; entidad_origen: string; entidad_origen_id: string;
  usuario: string | null; descripcion: string | null;
};

export function evidenciaValidacion(eventos: readonly ActuacionValidacion[]) {
  const ultimo = (tipo: string) => eventos.filter((evento) => evento.tipo === tipo && evento.entidad_origen === 'VALIDACION_ADMINISTRATIVA')
    .reduce<ActuacionValidacion | undefined>((actual, evento) => !actual || evento.fecha_hora > actual.fecha_hora ? evento : actual, undefined);
  const registro = ultimo('VALIDACION_ADMINISTRATIVA');
  const invalidacion = ultimo('VALIDACION_ADMINISTRATIVA_INVALIDADA');
  return {
    registro,
    invalidacion: invalidacion && (!registro || registro.entidad_origen_id === invalidacion.entidad_origen_id)
      ? invalidacion : undefined,
  };
}
