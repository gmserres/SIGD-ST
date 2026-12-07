type ValidacionAdministrativaEstado = {
  expediente_id: string;
  resultado: 'VALIDADA' | 'VALIDADA_CON_OBSERVACIONES';
  fecha_invalidacion: string | null;
};

type EventoValidacionAdministrativa = {
  tipo: string;
  metadatos: { vigente?: boolean | null };
};

export function validacionAdministrativaVigente(args: {
  expedienteId: string;
  validacion: ValidacionAdministrativaEstado | null;
  timeline: EventoValidacionAdministrativa[];
}): boolean;
