export const pestanasExpediente = [
  ['workflow', 'Resumen'],
  ['contrataciones', 'Contrataciones'],
  ['documentos', 'Documentos'],
  ['validacion', 'Validación'],
  ['disposicion', 'Disposiciones'],
  ['historial', 'Historial'],
] as const;

export type SeccionDisposicion = 'general' | 'texto' | 'formalizacion';

export type TabDetalle = typeof pestanasExpediente[number][0];

export function organizarPestanas<Contenido>(paneles: Record<TabDetalle, Contenido>, counts?: Partial<Record<TabDetalle, number>>) {
  return pestanasExpediente.map(([id, label]) => ({ id, label, content: paneles[id], count: counts?.[id] }));
}

export function destinoProximaAccion(codigo: string, documentoId?: string | null, circuitoLegacy = false): {
  tab: TabDetalle; bloque: string; seccionDisposicion?: SeccionDisposicion;
} {
  switch (codigo) {
    case 'COMPLETAR_PREPARACION':
      return { tab: 'validacion', bloque: 'expediente-preparacion' };
    case 'COMPLETAR_VALIDACION':
    case 'REVALIDAR_EXPEDIENTE':
      return { tab: 'validacion', bloque: 'expediente-validacion' };
    case 'SELECCIONAR_PROVEEDOR':
      return { tab: 'contrataciones', bloque: 'expediente-proveedor' };
    case 'CONTROLAR_PROVEEDOR':
    case 'REGULARIZAR_PROVEEDOR':
    case 'REVISAR_DOCUMENTACION_OP':
    case 'VINCULAR_OP_CONTRATACION':
    case 'INCORPORAR_OP':
      return { tab: 'documentos', bloque: documentoId ? `documento-${documentoId}` : 'expediente-documentos' };
    case 'PREPARAR_DISPOSICION':
    case 'REGISTRAR_FORMALIZACION':
      return {
        tab: 'disposicion',
        bloque: documentoId ? `disposicion-${documentoId}` : 'expediente-disposiciones',
        seccionDisposicion: codigo === 'REGISTRAR_FORMALIZACION' ? 'formalizacion' : 'texto',
      };
    case 'REGISTRAR_FIRMA_LEGACY':
      return { tab: 'disposicion', bloque: 'expediente-actuacion-legacy' };
    case 'ARCHIVAR_EXPEDIENTE':
      if (circuitoLegacy) return { tab: 'disposicion', bloque: 'expediente-actuacion-legacy' };
      return { tab: 'workflow', bloque: 'expediente-finalizacion' };
    case 'CERRAR_EXPEDIENTE':
      return { tab: 'workflow', bloque: 'expediente-finalizacion' };
    case 'CONSULTAR_HISTORIAL':
      return { tab: 'historial', bloque: 'expediente-historial' };
    default:
      return { tab: 'workflow', bloque: 'expediente-contenido-operativo' };
  }
}
