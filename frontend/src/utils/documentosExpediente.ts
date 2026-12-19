export type DocumentoListado = {
  id: string; tipo: string; nombre_archivo: string; numero_op?: string | null;
  estado_op?: string | null; contratacion_id?: string | null; importe_bruto_op?: string | number | null;
};

export function estadoDocumento(documento: DocumentoListado) {
  if (documento.tipo !== 'OP') return 'INCORPORADO';
  if (documento.estado_op === 'INVALIDADA') return 'INVALIDADA';
  return documento.estado_op === 'VIGENTE' && documento.numero_op ? 'VIGENTE' : 'PENDIENTE_IDENTIFICACION';
}

export function filtrarDocumentos<T extends DocumentoListado>(documentos: readonly T[], busqueda: string, tipo: string, estado: string) {
  const normalizar = (valor: string) => valor.normalize('NFD').replace(/\p{Diacritic}/gu, '').trim().toLowerCase();
  const texto = normalizar(busqueda);
  return documentos.filter((doc) => (!tipo || doc.tipo === tipo) && (!estado || estadoDocumento(doc) === estado)
    && [doc.numero_op || '', doc.nombre_archivo, doc.id].some((valor) => normalizar(valor).includes(texto)));
}

export function importeOPComputable(documento: DocumentoListado) {
  return estadoDocumento(documento) === 'VIGENTE' && Boolean(documento.contratacion_id) && documento.importe_bruto_op != null;
}

export function ausenciaDatoOP(documento: DocumentoListado, expedienteTerminal: boolean) {
  if (documento.tipo !== 'OP') return 'No aplica';
  return expedienteTerminal || estadoDocumento(documento) === 'INVALIDADA' ? 'No registrado' : 'Pendiente de análisis';
}

export function recordarDocumentoVisitado(ids: string[], id: string) {
  return ids.includes(id) ? ids : [...ids, id];
}

export const destinoDocumento = (id: string) => `documento-${id}`;
export const destinoDisposicionOP = (id: string) => `disposicion-${id}`;

export function puedeIncorporarDocumentos(terminal: boolean, legacy: boolean, rol?: string) {
  return !terminal && !legacy && (rol === 'ADMINISTRADOR' || rol === 'SECRETARIO_TECNICO' || rol === 'OPERADOR');
}

export function seleccionarContratoOP(vigentes: readonly { id: string }[], seleccion: string) {
  if (vigentes.length === 1) return vigentes[0].id;
  return vigentes.some(({ id }) => id === seleccion) ? seleccion : '';
}

export function incorporacionOPHabilitada({ permiso, validacionVigente, enviando, tieneArchivo, vigentes, seleccion }: {
  permiso: boolean; validacionVigente: boolean; enviando: boolean; tieneArchivo: boolean;
  vigentes: readonly { id: string }[]; seleccion: string;
}) {
  return permiso && validacionVigente && !enviando && tieneArchivo && vigentes.some(({ id }) => id === seleccion);
}
